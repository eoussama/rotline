import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene, Sprite } from "excalibur";
import type { TTiledObject, TTiledTileset } from "../core/tiled";

import { invariant, isDefined } from "@eoussama/core";
import { Actor, vec } from "excalibur";

import { propBase, TILED, tileProperties } from "../core/tiled";
import { depthAt } from "./depth";



/**
 * The ground draws below everything, then prop shadows, then flat props such as blood; standing
 * props sort with the characters.
 */
const GROUND_DEPTH = -1;
const SHADOW_DEPTH = -0.75;
const FLAT_DEPTH = -0.5;

/**
 * Lists a loaded map's tilesets with their tiles' properties, as the map parser reads them.
 *
 * @param map The loaded map
 * @returns The tilesets
 */
export function tilesetsOf(map: TiledResource): TTiledTileset[] {
  return map.tilesets.map(tileset => ({
    firstgid: tileset.firstGid,
    tiles: tileset.tiles.map(tile => ({ id: tile.id, properties: [...tile.properties].map(([name, value]) => ({ name, value })) })),
  }));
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
  for (const tileset of tilesets) {
    const tile = tileset.tiles?.find(candidate => candidate.properties?.some(found => found.name.toLowerCase() === name && found.value === value));

    if (tile) {
      return tileset.firstgid + tile.id;
    }
  }

  return null;
}

/**
 * Shows a loaded Tiled map in a scene at the game's scale: ground tiles below everything, prop
 * shadows on the ground, and standing props sorted with the characters by the front edge of
 * their base. The collision and logic layers stay hidden: the game reads them as data.
 *
 * @param scene The scene
 * @param map The loaded map
 * @param tileSize The game's tile size, in world units
 */
export function showTiledMap(scene: Scene, map: TiledResource, tileSize: number): void {
  // Maps are drawn at a higher resolution than the game's tiles, so they stay sharp zoomed in.
  const tilePixels = map.map.tilewidth;
  const scale = tileSize / tilePixels;
  const tilesets = tilesetsOf(map);

  map.addToScene(scene);

  for (const layer of map.getTileLayers()) {
    layer.tilemap.scale = vec(scale, scale);
    layer.tilemap.pos = layer.tilemap.pos.scale(scale);
    layer.tilemap.z = GROUND_DEPTH;

    if (layer.name === TILED.collision) {
      scene.remove(layer.tilemap);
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

      if (isDefined(object?.gid)) {
        showProp(scene, map, tilesets, entity, object, tilePixels, tileSize);
      }
    }
  }
}

/**
 * Sorts a prop by where it stands and lays its shadow on the ground.
 *
 * @param scene The scene
 * @param map The loaded map
 * @param tilesets The map's tilesets
 * @param actor The prop's actor
 * @param object The prop's map object
 * @param tilePixels The map's pixels per tile
 * @param tileSize The game's tile size
 */
function showProp(scene: Scene, map: TiledResource, tilesets: readonly TTiledTileset[], actor: Actor, object: TTiledObject, tilePixels: number, tileSize: number): void {
  const gid = object.gid ?? 0;
  const properties = tileProperties(tilesets, gid);
  const base = propBase(object, properties, tilePixels);

  if (properties.get("flat") === true) {
    actor.z = FLAT_DEPTH;

    return;
  }

  actor.z = depthAt(base ? base.bottom * tileSize : actor.pos.y);

  const shadowGid = gidWith(tilesets, "shadowof", properties.get("prop"));
  const shadowX = properties.get("shadowx");
  const shadowY = properties.get("shadowy");

  if (!isDefined(shadowGid) || typeof shadowX !== "number" || typeof shadowY !== "number") {
    return;
  }

  // Offsets are in the prop image's own pixels; the object may be drawn larger or smaller.
  const propSprite = spriteFor(map, gid);
  const stretch = (object.width ?? propSprite.width) / propSprite.width;
  const scale = tileSize / tilePixels;
  const shadow = new Actor({
    pos: vec((object.x + shadowX * stretch) * scale, (object.y - (object.height ?? 0) + shadowY * stretch) * scale),
    anchor: vec(0, 0),
    scale: vec(scale * stretch, scale * stretch),
    z: SHADOW_DEPTH,
  });

  shadow.graphics.use(spriteFor(map, shadowGid));
  scene.add(shadow);
}

/**
 * Gets the sprite a prop in a map's props tileset is drawn with, such as for door barricades.
 *
 * @param map The loaded map
 * @param name The prop's name, such as `barrier-striped-0`
 * @returns The sprite
 */
export function propSprite(map: TiledResource, name: string): Sprite {
  const gid = gidWith(tilesetsOf(map), "prop", name);

  invariant(isDefined(gid), `The map's tilesets have no prop "${name}"`);

  return spriteFor(map, gid).clone();
}
