import type { TNullable } from "@eoussama/core";
import type { Sprite, Vector } from "excalibur";
import type { TAdded, TAddedProp, TGround } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TPropSpec } from "../core/props";
import type { TBox } from "../core/vec";
import type { Stage } from "./stage";

import { isDefined } from "@eoussama/core";
import { Actor, Animation, AnimationStrategy, Canvas, vec } from "excalibur";
import { CELL_TILES } from "../core/grid";


import { standMiddle } from "../core/level";
import { ART_TILE_PIXELS, inWorld } from "../core/props";
import { boxMiddle } from "../core/vec";
import { Art } from "../resources";
import { CAR_PROPS } from "../world/cars";
import { PIECES, SOFT_PIECES } from "../world/pieces";
import { paintCanvas } from "./canvas";
import { depthAt, stand } from "./depth";
import { paintGrit } from "./grit";
import { growGrass } from "./overgrowth";
import { paintSea } from "./sea";
import { SPIN_FRAMES } from "./spin";
import { Afloat, SeaSurface } from "./water";



/**
 * The ground draws below everything, then prop shadows, then flat props such as blood; standing
 * props sort with the characters.
 */
const GROUND_DEPTH = -1;
const FLAT_DEPTH = -0.5;

/**
 * Where the shadow of whatever stands in the town draws, over the ground and under all else.
 */
export const SHADOW_DEPTH = -0.75;

/**
 * The seed each cell's ground wear is painted from, mixed with the cell, so the same cell always
 * wears the same way.
 */
const GRIT_SEED = 0x6F7A;

/**
 * How many pixels of its own edge each cell's ground repeats past its sides, under its neighbors',
 * so the camera's fractional zoom never opens a hairline seam between cells.
 */
const SKIRT = 1;

/**
 * What floats on the sea, and how far apart two of them are when they rise and fall in step again, in
 * world units.
 */
const FLOATING: ReadonlySet<string> = new Set(["buoy", "rowboat", "rowboat-sunk", "trawler", "trawler-sunk"]);
const BOAT_PHASE = 190;

/**
 * How many cells' painted ground is kept for later towns: enough for a town of a good size.
 */
const PAINTED_KEPT = 96;

/**
 * Cells' painted ground, by cell and piece, least recently used first.
 */
const PAINTED = new Map<string, Canvas>();

/**
 * Ground laid but not painted yet, in the order it was laid.
 */
const UNPAINTED: Canvas[] = [];

/**
 * Each street piece's pixels, by its index in the streets tileset, for those grass has grown on.
 */
const PIECE_PIXELS = new Map<number, Uint8ClampedArray>();

/**
 * Gets how large map art is drawn at the game's tile size.
 *
 * @param tileSize The game's tile size, in world units
 * @returns The scale
 */
export function artScale(tileSize: number): number {
  return tileSize / ART_TILE_PIXELS;
}

/**
 * Gets the sprite a baked prop is drawn with, such as for door barricades.
 *
 * @param name The prop's name, such as `barrier-striped-0`
 * @returns The sprite, its own
 */
export function propSprite(name: string): Sprite {
  return Art.sprite(name);
}

/**
 * Gets how a baked prop is drawn: its spec, its sprite and its shadow, such as to turn a prop the
 * player carries.
 *
 * @param name The prop's name, such as `barrier-plastic-1`
 * @returns Its spec and sprites, its own
 */
export function propLook(name: string): { readonly spec: TPropSpec; readonly sprite: Sprite; readonly shadow: TNullable<Sprite> } {
  return { spec: Art.spec(name), sprite: Art.sprite(name), shadow: Art.shadow(name) };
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
 * Gets a baked set piece: its sprite, and where its base stands, so it can be stood on the ground.
 *
 * @param name The piece's name, such as `window-across-3`
 * @returns The piece
 */
export function propPiece(name: string): TPropPiece {
  const spec = Art.spec(name);
  const { x = 0, y = 0, w = 0, h = 0 } = spec.foot ?? {};
  const sprite = Art.sprite(name);
  const shadow = Art.shadow(name);

  return {
    sprite,
    anchor: vec(x + w / 2, y + h),
    size: vec(sprite.width, sprite.height),
    width: w * sprite.width,
    depth: h * sprite.height,
    shadow: shadow ? { sprite: shadow, offset: vec(spec.shadowOffset?.x ?? 0, spec.shadowOffset?.y ?? 0) } : null,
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
 * shadow under it, and adds both to the town.
 *
 * @param stage The town's stage
 * @param body The actor, placed where the middle of the piece's base front edge goes
 * @param piece The piece
 * @param scale How large the piece is drawn
 * @returns The placed piece
 */
export function placePiece<T extends Actor>(stage: Stage, body: T, piece: TPropPiece, scale: number): TPlacedPiece<T> {
  const shadow = pieceShadow(piece, body.pos, scale);

  const base = pieceBase(piece, body.pos, scale);

  stand(body, base);
  standPiece(body, piece, scale);
  stage.add(body);

  if (isDefined(shadow)) {
    stage.add(shadow);
  }

  return { body, shadow, top: pieceTop(piece, body.pos, scale), base };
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
 * @param name The frames' shared name, before the frame number
 * @param scale How large map art is drawn
 * @param frameMs How long each frame shows, in milliseconds
 * @returns The animation
 */
export function spinAnimation(name: string, scale: number, frameMs: number): Animation {
  const animation = new Animation({
    frames: Array.from({ length: SPIN_FRAMES }, (_, frame) => ({ graphic: propSprite(`${name}-${frame}`), duration: frameMs })),
    strategy: AnimationStrategy.Loop,
  });

  animation.scale = vec(scale, scale);

  return animation;
}

/**
 * A map prop as drawn: its actor, and its shadow if it casts one.
 */
export interface TShownProp {
  readonly body: Actor;
  readonly shadow: TNullable<Actor>;
}

/**
 * What drawing a fragment put in the town.
 */
export interface TShownFragment {
  /** The props that stand up off the ground, which can hide what's behind them */
  readonly standing: readonly Actor[];
  /** Every prop, by its id in the level */
  readonly props: ReadonlyMap<number, TShownProp>;
}

/**
 * Draws what a fragment added to the level: its ground, a painted image per cell, below
 * everything; prop shadows on the ground; and props sorted with the characters by the front edge
 * of their base, or flat on the ground.
 *
 * @param stage The town's stage
 * @param added What the fragment added
 * @param tileSize The game's tile size, in world units
 * @returns What was drawn
 */
export function showFragment(stage: Stage, added: TAdded, tileSize: number): TShownFragment {
  const actors: Actor[] = added.ground.map(ground => groundCell(ground, tileSize));
  const standing: Actor[] = [];
  const props = new Map<number, TShownProp>();

  for (const prop of added.props) {
    const shown = showProp(prop, tileSize);

    actors.push(shown.body, ...(shown.shadow ? [shown.shadow] : []));
    props.set(prop.id, shown);

    if (!prop.spec.flat) {
      standing.push(shown.body);
    }
  }

  for (const actor of actors) {
    stage.add(actor);
  }

  return { standing, props };
}

/**
 * Paints one cell's ground: its street piece, worn with grit seeded by the cell and overgrown as far
 * as the town has it, or the sea.
 *
 * @param ground The cell's ground
 * @param tileSize The game's tile size, in world units
 * @returns Its actor
 */
function groundCell(ground: TGround, tileSize: number): Actor {
  const { cell } = ground;
  const { tile } = Art.streets;
  const scale = tileSize / tile;
  const corner = vec(cell.x * CELL_TILES * tileSize - SKIRT * scale, cell.y * CELL_TILES * tileSize - SKIRT * scale);
  const actor = new Actor({ pos: corner, anchor: vec(0, 0), z: GROUND_DEPTH, scale: vec(scale, scale) });

  const painted = paintedGround(ground);

  actor.graphics.use(ground.piece === PIECES.sea ? new SeaSurface(painted, { ...cell, size: CELL_TILES * tile, tile }, SKIRT, ground.shores ?? []) : painted);

  return actor;
}

/**
 * Paints the ground of one more cell, of those laid but not painted yet. Any still waiting when it comes
 * into view is painted then.
 *
 * @returns Whether there was one to paint
 */
export function paintNextGround(): boolean {
  const ground = UNPAINTED.shift();

  if (ground?.dirty) {
    ground.rasterize();
  }

  return isDefined(ground);
}

/**
 * Finds where a street piece lies in the streets tileset.
 *
 * @param piece The street piece, by its index
 * @returns Its corner and how large it is, in pixels
 */
function pieceBox(piece: number): { readonly x: number; readonly y: number; readonly size: number } {
  const { tile, columns } = Art.streets;
  const size = CELL_TILES * tile;
  const perRow = columns / CELL_TILES;

  return { x: (piece % perRow) * size, y: Math.floor(piece / perRow) * size, size };
}

/**
 * Gets a street piece's pixels, read once and kept: reading them back off each cell's canvas would make
 * the game wait for the graphics card.
 *
 * @param piece The street piece, by its index in the streets tileset
 * @returns Its pixels
 */
function piecePixels(piece: number): Uint8ClampedArray {
  let pixels = PIECE_PIXELS.get(piece);

  if (!pixels) {
    const { x, y, size } = pieceBox(piece);
    const canvas = paintCanvas(size, size, context => context.drawImage(Art.streets.image, x, y, size, size, 0, 0, size, size), true);

    pixels = canvas.getContext("2d")?.getImageData(0, 0, size, size).data ?? new Uint8ClampedArray(size * size * 4);
    PIECE_PIXELS.set(piece, pixels);
  }

  return pixels;
}

/**
 * Paints a cell's ground, or reuses it from an earlier town: the same ground on the same cell
 * always looks the same, so a new run's town repaints only what's new.
 *
 * @param laid The cell's ground
 * @param laid.cell The cell
 * @param laid.piece The street piece, by its index in the streets tileset
 * @param laid.grass How overgrown its pavement is, at each corner
 * @param laid.shores The sides the sea on it laps against land
 * @returns The painted ground
 */
function paintedGround({ cell, piece, grass, shores }: TGround): Canvas {
  const key = `${cell.x},${cell.y},${piece},${grass?.map(level => level.toFixed(2)).join(" ") ?? ""},${shores?.join(" ") ?? ""}`;
  const kept = PAINTED.get(key);

  if (kept) {
    // Most recently used last, so the oldest goes first.
    PAINTED.delete(key);
    PAINTED.set(key, kept);

    return kept;
  }

  const { image, tile } = Art.streets;
  const { x: sourceX, y: sourceY, size } = pieceBox(piece);
  const ground = new Canvas({
    width: size + SKIRT * 2,
    height: size + SKIRT * 2,
    cache: true,
    draw: (context) => {
      // The piece drawn a pixel off every way first, then over it in place: its edge pixels repeat
      // out into the skirt.
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 0]] as const) {
        context.drawImage(image, sourceX, sourceY, size, size, SKIRT + dx * SKIRT, SKIRT + dy * SKIRT, size, size);
      }

      if (grass) {
        growGrass(context, { x: cell.x, y: cell.y, size, tile, piece, grass }, piecePixels(piece), SKIRT, SKIRT);
      }

      context.save();
      context.translate(SKIRT, SKIRT);

      if (piece === PIECES.sea) {
        paintSea(context, { x: cell.x, y: cell.y, size, tile }, GRIT_SEED, shores ?? []);
      }
      else {
        paintGrit(context, { x: cell.x, y: cell.y, size, tile }, GRIT_SEED, !SOFT_PIECES.has(piece));
      }

      context.restore();

      // What was painted over the piece repeats out into the skirt too.
      if (grass || piece === PIECES.sea) {
        const { canvas } = context;
        const far = SKIRT + size;

        context.drawImage(canvas, SKIRT, SKIRT, size, 1, SKIRT, 0, size, SKIRT);
        context.drawImage(canvas, SKIRT, far - 1, size, 1, SKIRT, far, size, SKIRT);
        context.drawImage(canvas, SKIRT, 0, 1, far + SKIRT, 0, 0, SKIRT, far + SKIRT);
        context.drawImage(canvas, far - 1, 0, 1, far + SKIRT, far, 0, SKIRT, far + SKIRT);
      }
    },
  });

  UNPAINTED.push(ground);
  PAINTED.set(key, ground);

  for (const oldest of PAINTED.keys()) {
    if (PAINTED.size <= PAINTED_KEPT) {
      break;
    }

    PAINTED.delete(oldest);
  }

  return ground;
}

/**
 * Draws a prop: its image over the box the level placed it at, sorted by where its base stands (or
 * flat on the ground), with its baked shadow.
 *
 * @param prop The prop
 * @param tileSize The game's tile size, in world units
 * @returns Its actor and shadow
 */
function showProp(prop: TAddedProp, tileSize: number): TShownProp {
  const { spec, image, base, ground, askew } = prop;
  // Drawn over its box, which is the baked image at map scale unless a map stretched it.
  const stretch = ((image.right - image.left) * ART_TILE_PIXELS) / spec.width;
  const scale = artScale(tileSize) * stretch;
  const body = new Actor({ pos: vec(image.left * tileSize, image.bottom * tileSize), anchor: vec(0, 1), scale: vec(scale, scale) });

  const sprite = Art.sprite(spec.name);

  // Whatever floats rides the water, each out of step with the last.
  body.graphics.use(FLOATING.has(spec.name) ? new Afloat(sprite, (body.pos.x + body.pos.y) / BOAT_PHASE) : sprite);

  if (spec.flat) {
    body.z = FLAT_DEPTH;

    return { body, shadow: null };
  }

  // A building with a stepped front is sorted by the part farthest back: whoever stands before any of
  // it is drawn over it, and no one stands anywhere else between its front and back.
  const fronts = ground.map(({ bottom }) => bottom);

  body.z = depthAt(fronts.length > 0 ? (askew ? Math.max(...fronts) : Math.min(...fronts)) * tileSize : body.pos.y);

  // A car's own depth changes as it's driven off, and it stands slanting itself.
  if (base && ground.length === 1 && !CAR_PROPS.has(spec.name)) {
    stand(body, inWorld(base, tileSize));
  }

  const shadow = Art.shadow(spec.name);

  if (!shadow || !spec.shadowOffset) {
    return { body, shadow: null };
  }

  // Offsets are in the prop image's own pixels.
  const topLeft = vec(image.left * tileSize + spec.shadowOffset.x * scale, image.top * tileSize + spec.shadowOffset.y * scale);
  const shown = { body, shadow: shadowActor(shadow, topLeft, scale) };

  if (askew && base) {
    const { x, y } = boxMiddle(inWorld(base, tileSize));

    for (const actor of [shown.body, shown.shadow]) {
      actor.pos = actor.pos.rotate(askew.shown, vec(x, y));
      actor.rotation = askew.shown;
    }
  }

  return shown;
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
