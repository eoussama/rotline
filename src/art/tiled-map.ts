import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene, TileMap, Vector } from "excalibur";

import type { TTile } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TTiledObject, TTiledTileset } from "../core/tiled";
import type { TBox } from "../core/vec";

import { invariant, isDefined } from "@eoussama/core";
import { Actor, Animation, AnimationStrategy, Canvas, Sprite, vec } from "excalibur";

import { standMiddle } from "../core/level";
import { seededRandom } from "../core/random";
import { propBase, TILED, tileProperties } from "../core/tiled";
import { depthAt } from "./depth";
import { paintGrit } from "./grit";
import { SPIN_FRAMES } from "./spin";



/**
 * The ground draws below everything, then prop shadows, then flat props such as blood; standing
 * props sort with the characters.
 */
const GROUND_DEPTH = -1;
const SHADOW_DEPTH = -0.75;
const FLAT_DEPTH = -0.5;

/**
 * The seed the ground's wear is painted from, so every run looks the same.
 */
const GRIT_SEED = 0x6F7A;

/**
 * Each loaded map's tilesets, read once.
 */
const TILESETS = new WeakMap<TiledResource, readonly TTiledTileset[]>();

/**
 * Lists a loaded map's tilesets with their tiles' properties, as the map parser reads them.
 *
 * @param map The loaded map
 * @returns The tilesets
 */
export function tilesetsOf(map: TiledResource): readonly TTiledTileset[] {
  const cached = TILESETS.get(map);

  if (isDefined(cached)) {
    return cached;
  }

  const tilesets = map.tilesets.map(tileset => ({
    firstgid: tileset.firstGid,
    tiles: tileset.tiles.map(tile => ({ id: tile.id, properties: [...tile.properties].map(([name, value]) => ({ name, value })) })),
  }));

  TILESETS.set(map, tilesets);

  return tilesets;
}

/**
 * Each loaded map's props found so far by name, since pickups look theirs up as they're made.
 */
const PROP_GIDS = new WeakMap<TiledResource, Map<string, TNullable<number>>>();

/**
 * Finds the global id of a baked prop, or of a prop's shadow, by the prop's name.
 *
 * @param map The loaded map
 * @param property Which property names it: `prop` for the prop, `shadowof` for its shadow
 * @param name The prop's name
 * @returns The global id, or `null`
 */
function propGid(map: TiledResource, property: "prop" | "shadowof", name: string): TNullable<number> {
  const found = PROP_GIDS.get(map) ?? new Map<string, TNullable<number>>();
  const key = `${property}:${name}`;

  if (!found.has(key)) {
    found.set(key, gidWith(tilesetsOf(map), property, name));
    PROP_GIDS.set(map, found);
  }

  return found.get(key) ?? null;
}

/**
 * Gets the sprite for a tile in a map's tilesets.
 *
 * @param map The loaded map
 * @param gid The tile's global id
 * @returns The sprite
 */
function spriteFor(map: TiledResource, gid: number): Sprite {
  return map.getTilesetForTileGid(gid).getSpriteForGid(gid);
}

/**
 * Finds the global id of the first tile with a property set to a value.
 *
 * @param tilesets The map's tilesets
 * @param name The property
 * @param value Its value
 * @returns The global id, or `null`
 */
function gidWith(tilesets: readonly TTiledTileset[], name: string, value: unknown): number | null {
  // The Tiled plugin lowercases text property values as it loads, so text is matched in any case.
  const wanted = typeof value === "string" ? value.toLowerCase() : value;

  for (const tileset of tilesets) {
    const tile = tileset.tiles?.find(candidate => candidate.properties?.some(found => found.name.toLowerCase() === name && (typeof found.value === "string" ? found.value.toLowerCase() : found.value) === wanted));

    if (tile) {
      return tileset.firstgid + tile.id;
    }
  }

  return null;
}

/**
 * Draws a tile layer once into a single image and shows that in place of its tiles. Drawn tile by
 * tile at the camera's fractional zoom, neighboring tiles leave hairline gaps the background shows
 * through; one image has no seams, and costs one draw instead of hundreds.
 *
 * @param scene The scene
 * @param tilemap The layer's tiles, already placed and scaled
 * @param depth Where it draws among everything else
 * @param finish Paints over the tiles once they're drawn, such as wear on the ground
 */
function flattenTiles(scene: Scene, tilemap: TileMap, depth: number, finish: (context: CanvasRenderingContext2D, width: number, height: number) => void): void {
  const { tileWidth, tileHeight, columns, rows } = tilemap;
  // Just what the tiles draw, so the image keeps no hold on the tile map it replaces.
  const pieces = tilemap.tiles.flatMap(tile => tile.getGraphics()
    .filter(graphic => graphic instanceof Sprite)
    .map(({ image, sourceView }) => ({ image: image.image, view: sourceView, x: tile.x * tileWidth, y: tile.y * tileHeight })));
  const image = new Canvas({
    width: columns * tileWidth,
    height: rows * tileHeight,
    cache: true,
    draw: (context) => {
      for (const piece of pieces) {
        const { x, y, width, height } = piece.view;

        context.drawImage(piece.image, x, y, width, height, piece.x, piece.y, tileWidth, tileHeight);
      }

      finish(context, columns * tileWidth, rows * tileHeight);
    },
  });
  const flat = new Actor({ pos: tilemap.pos.clone(), anchor: vec(0, 0), z: depth });

  flat.scale = tilemap.scale.clone();
  // Painted now, while the level loads, rather than on the first frame it shows.
  image.rasterize();
  flat.graphics.use(image);
  scene.add(flat);
  scene.remove(tilemap);
}

/**
 * Shows a loaded Tiled map in a scene at the game's scale: ground tiles below everything, prop
 * shadows on the ground, and standing props sorted with the characters by the front edge of
 * their base. The collision and logic layers stay hidden: the game reads them as data.
 *
 * @param scene The scene
 * @param map The loaded map
 * @param tileSize The game's tile size, in world units
 * @returns The props that stand up off the ground, which can hide what's behind them, and every
 * prop drawn, with its shadow, by map object
 */
export function showTiledMap(scene: Scene, map: TiledResource, tileSize: number): TShownMap {
  // Maps are drawn at a higher resolution than the game's tiles, so they stay sharp zoomed in.
  const tilePixels = map.map.tilewidth;
  const scale = tileSize / tilePixels;
  const tilesets = tilesetsOf(map);

  const standing: Actor[] = [];
  const props = new Map<number, TShownProp>();

  map.addToScene(scene);

  for (const layer of map.getTileLayers()) {
    layer.tilemap.scale = vec(scale, scale);
    layer.tilemap.pos = layer.tilemap.pos.scale(scale);

    if (layer.name === TILED.collision) {
      scene.remove(layer.tilemap);
    }
    else {
      flattenTiles(scene, layer.tilemap, GROUND_DEPTH, (context, width, height) => paintGrit(context, width, height, tilePixels, seededRandom(GRIT_SEED)));
    }
  }

  for (const layer of map.getObjectLayers()) {
    for (const entity of layer.entities) {
      if (!(entity instanceof Actor)) {
        continue;
      }

      entity.pos = entity.pos.scale(scale);
      entity.scale = vec(scale, scale);

      const object = layer.getObjectByEntity(entity)?.tiledObject as TTiledObject | undefined;

      if (!isDefined(object?.gid)) {
        continue;
      }

      const shown = showProp(scene, map, tilesets, entity, object, tilePixels, tileSize);

      props.set(object.id, { body: entity, shadow: shown.shadow });

      if (shown.standing) {
        standing.push(entity);
      }
    }
  }

  return { standing, props };
}

/**
 * A map prop as drawn: its actor, and its shadow if it casts one.
 */
export interface TShownProp {
  readonly body: Actor;
  readonly shadow: TNullable<Actor>;
}

/**
 * What showing a map put in the scene.
 */
export interface TShownMap {
  /** The props that stand up off the ground, which can hide what's behind them */
  readonly standing: readonly Actor[];
  /** Every prop, by map object */
  readonly props: ReadonlyMap<number, TShownProp>;
}

/**
 * Sorts a prop by where it stands and lays its shadow on the ground, unless it lies flat.
 *
 * @param scene The scene
 * @param map The loaded map
 * @param tilesets The map's tilesets
 * @param actor The prop's actor
 * @param object The prop's map object
 * @param tilePixels The map's pixels per tile
 * @param tileSize The game's tile size
 * @returns Whether it stands up off the ground, rather than lying flat on it, and its shadow
 */
function showProp(scene: Scene, map: TiledResource, tilesets: readonly TTiledTileset[], actor: Actor, object: TTiledObject, tilePixels: number, tileSize: number): { readonly standing: boolean; readonly shadow: TNullable<Actor> } {
  const gid = object.gid ?? 0;
  const properties = tileProperties(tilesets, gid);
  const base = propBase(object, properties, tilePixels);

  if (properties.get("flat") === true) {
    actor.z = FLAT_DEPTH;

    return { standing: false, shadow: null };
  }

  actor.z = depthAt(base ? base.bottom * tileSize : actor.pos.y);

  const shadowGid = gidWith(tilesets, "shadowof", properties.get("prop"));
  const shadowX = properties.get("shadowx");
  const shadowY = properties.get("shadowy");

  if (!isDefined(shadowGid) || typeof shadowX !== "number" || typeof shadowY !== "number") {
    return { standing: true, shadow: null };
  }

  // Offsets are in the prop image's own pixels; the object may be drawn larger or smaller.
  const propSprite = spriteFor(map, gid);
  const stretch = (object.width ?? propSprite.width) / propSprite.width;
  const scale = tileSize / tilePixels;

  const shadow = shadowActor(spriteFor(map, shadowGid), vec((object.x + shadowX * stretch) * scale, (object.y - (object.height ?? 0) + shadowY * stretch) * scale), scale * stretch);

  scene.add(shadow);

  return { standing: true, shadow };
}

/**
 * Lays a baked shadow on the ground.
 *
 * @param sprite The shadow
 * @param topLeft Where its top-left corner goes
 * @param scale How large it's drawn
 * @returns Its actor
 */
function shadowActor(sprite: Sprite, topLeft: Vector, scale: number): Actor {
  const shadow = new Actor({ pos: topLeft, anchor: vec(0, 0), scale: vec(scale, scale), z: SHADOW_DEPTH });

  shadow.graphics.use(sprite);

  return shadow;
}

/**
 * Gets the sprite a prop in a map's props tileset is drawn with, such as for door barricades.
 *
 * @param map The loaded map
 * @param name The prop's name, such as `barrier-striped-0`
 * @returns The sprite
 */
export function propSprite(map: TiledResource, name: string): Sprite {
  const gid = propGid(map, "prop", name);

  invariant(isDefined(gid), `The map's tilesets have no prop "${name}"`);

  return spriteFor(map, gid).clone();
}

/**
 * A baked set piece the game places itself, such as a window or a weapon stand.
 */
export interface TPropPiece {
  readonly sprite: Sprite;
  /** Where the middle of its base's front edge sits in its image, as fractions of its size */
  readonly anchor: Vector;
  /** Its image's size, in the image's own pixels */
  readonly size: Vector;
  /** How wide its base is, in the image's own pixels */
  readonly width: number;
  /** How deep its base is, front to back, in the image's own pixels */
  readonly depth: number;
  /** Its baked shadow, and where the shadow's top-left sits from the image's, in the image's pixels */
  readonly shadow: TNullable<{ readonly sprite: Sprite; readonly offset: Vector }>;
}

/**
 * Gets a baked set piece from a map's props tileset: its sprite, and where its base stands, so it
 * can be stood on the ground.
 *
 * @param map The loaded map
 * @param name The piece's name, such as `window-across-3`
 * @returns The piece
 */
export function propPiece(map: TiledResource, name: string): TPropPiece {
  const gid = propGid(map, "prop", name);

  invariant(isDefined(gid), `The map's tilesets have no prop "${name}"`);

  const properties = tileProperties(tilesetsOf(map), gid);
  const [x = 0, y = 0, width = 0, height = 0] = ["footx", "footy", "footw", "footh"].map(key => Number(properties.get(key) ?? 0));
  const sprite = spriteFor(map, gid).clone();
  const shadowGid = propGid(map, "shadowof", name);
  const offset = vec(Number(properties.get("shadowx") ?? 0), Number(properties.get("shadowy") ?? 0));

  return {
    sprite,
    anchor: vec(x + width / 2, y + height),
    size: vec(sprite.width, sprite.height),
    width: width * sprite.width,
    depth: height * sprite.height,
    shadow: isDefined(shadowGid) ? { sprite: spriteFor(map, shadowGid), offset } : null,
  };
}

/**
 * Gets where a piece's base front edge goes so its back edge rests against a wall's front.
 *
 * @param piece The piece
 * @param back Where the wall's front is, down the screen
 * @param scale How large the piece is drawn
 * @returns Where its base front goes, down the screen
 */
export function frontAgainst(piece: TPropPiece, back: number, scale: number): number {
  return back + piece.depth * scale;
}

/**
 * Finds where a piece stands on a tile so it rests against whatever is behind it: centered on the
 * wall behind, or on its own tile, its base's back against that wall's front (or the tile's top
 * edge, with none).
 *
 * @param level The level
 * @param tile The tile it stands on
 * @param piece The piece
 * @param scale How large the piece is drawn
 * @param centered Whether it centers on the wall behind
 * @returns Where the middle of its base's front edge goes
 */
export function againstWall(level: TLevel, tile: TTile, piece: TPropPiece, scale: number, centered = true): Vector {
  const { tileSize, width } = level.grid;
  const behind = level.wallFront[(tile.y - 1) * width + tile.x] ?? 0;

  return vec(standMiddle(level, tile, centered) * tileSize, frontAgainst(piece, (behind > 0 ? behind : tile.y) * tileSize, scale));
}

/**
 * Gets how far down the screen a piece's top is, for a piece stood with its base front at a point.
 *
 * @param piece The piece
 * @param front Where the middle of its base's front edge stands
 * @param scale How large the piece is drawn
 * @returns Its top, down the screen
 */
export function pieceTop(piece: TPropPiece, front: Vector, scale: number): number {
  return front.y - piece.anchor.y * piece.size.y * scale;
}

/**
 * Gets the ground a piece's base covers, for a piece stood with its base front at a point.
 *
 * @param piece The piece
 * @param front Where the middle of its base's front edge stands
 * @param scale How large the piece is drawn
 * @returns Its base, in world units
 */
export function pieceBase(piece: TPropPiece, front: Vector, scale: number): TBox {
  const half = (piece.width * scale) / 2;

  return { left: front.x - half, top: front.y - piece.depth * scale, right: front.x + half, bottom: front.y };
}

/**
 * A piece stood on the ground: its actor, its shadow, where its top is, and the ground its base
 * covers, which nothing walks through.
 */
export interface TPlacedPiece<T extends Actor = Actor> {
  readonly body: T;
  readonly shadow: TNullable<Actor>;
  /** How far down the screen its top is */
  readonly top: number;
  readonly base: TBox;
}

/**
 * Stands a piece on an actor at the actor's position, sorted by where it stands, with its baked
 * shadow under it, and adds both to the scene.
 *
 * @param scene The scene
 * @param body The actor, placed where the middle of the piece's base front edge goes
 * @param piece The piece
 * @param scale How large the piece is drawn
 * @returns The placed piece
 */
export function placePiece<T extends Actor>(scene: Scene, body: T, piece: TPropPiece, scale: number): TPlacedPiece<T> {
  const shadow = pieceShadow(piece, body.pos, scale);

  body.z = depthAt(body.pos.y);
  standPiece(body, piece, scale);
  scene.add(body);

  if (isDefined(shadow)) {
    scene.add(shadow);
  }

  return { body, shadow, top: pieceTop(piece, body.pos, scale), base: pieceBase(piece, body.pos, scale) };
}

/**
 * Shows or hides a placed piece with its shadow.
 *
 * @param placed The placed piece
 * @param visible Whether it shows
 * @param shadowed Whether its shadow shows, such as not while it's off the ground
 */
export function showPiece(placed: TPlacedPiece, visible: boolean, shadowed = visible): void {
  placed.body.graphics.isVisible = visible;

  if (isDefined(placed.shadow)) {
    placed.shadow.graphics.isVisible = shadowed;
  }
}

/**
 * Lays a piece's baked shadow on the ground under it, for a piece stood with its base front at a
 * point.
 *
 * @param piece The piece
 * @param front Where the middle of its base's front edge stands
 * @param scale How large the piece is drawn
 * @returns The shadow's actor, to add to the scene, or `null` when the piece has none
 */
export function pieceShadow(piece: TPropPiece, front: Vector, scale: number): TNullable<Actor> {
  if (!isDefined(piece.shadow)) {
    return null;
  }

  const topLeft = vec(front.x - piece.anchor.x * piece.size.x * scale, pieceTop(piece, front, scale));

  return shadowActor(piece.shadow.sprite, topLeft.add(piece.shadow.offset.scale(scale)), scale);
}

/**
 * Stands a set piece on an actor: the actor's position is where the middle of the piece's base
 * front edge goes.
 *
 * @param actor The actor
 * @param piece The piece
 * @param scale How large map art is drawn
 */
export function standPiece(actor: Actor, piece: TPropPiece, scale: number): void {
  piece.sprite.scale = vec(scale, scale);
  actor.anchor = piece.anchor;
  actor.graphics.use(piece.sprite);
}

/**
 * Builds a looping animation from a pickup's baked spin, such as a coin's frames named `coin-0`
 * to `coin-7`. Each actor needs its own, since an animation keeps its place.
 *
 * @param map The loaded map
 * @param name The frames' shared name, before the frame number
 * @param scale How large map art is drawn
 * @param frameMs How long each frame shows, in milliseconds
 * @returns The animation
 */
export function spinAnimation(map: TiledResource, name: string, scale: number, frameMs: number): Animation {
  const animation = new Animation({
    frames: Array.from({ length: SPIN_FRAMES }, (_, frame) => ({ graphic: propSprite(map, `${name}-${frame}`), duration: frameMs })),
    strategy: AnimationStrategy.Loop,
  });

  animation.scale = vec(scale, scale);

  return animation;
}
