import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "../content/perks";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TTile } from "./grid";
import type { TBlocker, TDoor, TLevel, TWindow } from "./level";
import type { TPlacedStation, TStation } from "./stations";
import type { TBox } from "./vec";

import { invariant, isDefined } from "@eoussama/core";

import { PERKS } from "../content/perks";
import { GUNS, MELEE } from "../content/weapons";
import { backingMiddle, MAX_BOARDS } from "./level";
import { standSpot } from "./stations";
import { withTerminals } from "./traps";



/**
 * A custom property on a Tiled object.
 */
interface TTiledProperty {
  readonly name: string;
  readonly value: unknown;
}

/**
 * The parts of a Tiled object the game reads.
 */
export interface TTiledObject {
  readonly id: number;
  /** For an object showing a tile, such as a prop: the tile's global id */
  readonly gid?: number;
  readonly name?: string;
  /** The object's class; older Tiled versions call it `type` */
  readonly class?: string;
  readonly type?: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly properties?: readonly TTiledProperty[];
}

/**
 * The parts of a Tiled layer the game reads.
 */
export interface TTiledLayer {
  readonly name: string;
  readonly type: string;
  /** Tile layers: one global tile id per tile, 0 for empty */
  readonly data?: readonly number[] | string;
  readonly objects?: readonly TTiledObject[];
}

/**
 * One tile of a tileset, with its custom properties.
 */
export interface TTiledTile {
  readonly id: number;
  readonly properties?: readonly TTiledProperty[];
}

/**
 * The parts of a tileset the game reads: where its tiles start in the map's global ids, and the
 * tiles with properties.
 */
export interface TTiledTileset {
  readonly firstgid: number;
  readonly tiles?: readonly TTiledTile[];
}

/**
 * A rectangle, in tiles.
 */
export interface TTileRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * The parts of a Tiled map, saved as JSON (`.tmj`), that the game reads.
 */
export interface TTiledMap {
  readonly width: number;
  readonly height: number;
  readonly tilewidth: number;
  readonly orientation?: string;
  readonly layers: readonly TTiledLayer[];
}

/**
 * The layer names and object classes a map is authored with.
 */
export const TILED = {
  /** Tile layer, optional: any tile is a wall, for walls no prop stands on */
  collision: "collision",
  /** Object layer: props from the props tileset; solid ones are walls where they stand */
  props: "props",
  /** Object layer: the player spawn, zombie spawns, stations, doors and windows */
  logic: "logic",
  classes: { player: "player", spawn: "spawn", station: "station", door: "door", window: "window", perk: "perk", box: "box", trap: "trap", terminal: "terminal", barrel: "barrel" },
} as const;

/**
 * Tiled keeps flip flags in a tile id's top bits; these bits are the id itself.
 */
const GID_MASK = 0x1FFFFFFF;

/**
 * How much of a tile, across and down, a prop's base must cover to make the tile solid.
 */
const SOLID_COVER = 0.3;

/**
 * How much of a tile, across and down, a prop's base must cover to fill it: a tile covered less is
 * solid for zombies and bullets, but the player walks into it up to the base's edge.
 */
const FULL_COVER = 0.5;

/**
 * Checks whether a prop's base is smaller than a tile both ways, such as a traffic cone's, so it
 * blocks with its own base instead of a whole tile.
 *
 * @param base The base, in tiles
 * @returns Whether it's small
 */
function isSmall(base: TTileRect): boolean {
  return base.right - base.left < 1 && base.bottom - base.top < 1;
}

/**
 * Lists the tiles a prop's base covers enough to be solid: those it covers at least
 * {@link SOLID_COVER} of the way across and down, or, for a prop smaller than that, the tile
 * under its middle.
 *
 * @param base The base, in tiles
 * @returns The tiles
 */
export function footprintTiles(base: TTileRect): TTile[] {
  const tiles: TTile[] = [];

  for (let y = Math.floor(base.top); y < Math.ceil(base.bottom); y++) {
    for (let x = Math.floor(base.left); x < Math.ceil(base.right); x++) {
      const across = Math.min(base.right, x + 1) - Math.max(base.left, x);
      const down = Math.min(base.bottom, y + 1) - Math.max(base.top, y);

      if (across >= SOLID_COVER && down >= SOLID_COVER) {
        tiles.push({ x, y });
      }
    }
  }

  return tiles.length > 0 ? tiles : [{ x: Math.floor((base.left + base.right) / 2), y: Math.floor((base.top + base.bottom) / 2) }];
}

/**
 * Finds the tile a global tile id points at, and its properties.
 *
 * @param tilesets The map's tilesets
 * @param gid The global tile id
 * @returns The tile's properties by name, or an empty map
 */
export function tileProperties(tilesets: readonly TTiledTileset[], gid: number): ReadonlyMap<string, unknown> {
  const id = gid & GID_MASK;
  const tileset = [...tilesets].sort((a, b) => b.firstgid - a.firstgid).find(candidate => candidate.firstgid <= id);
  const tile = tileset?.tiles?.find(candidate => candidate.id === id - tileset.firstgid);

  return new Map((tile?.properties ?? []).map(found => [found.name.toLowerCase(), found.value]));
}

/**
 * Gets where a prop's base sits, from its object and the base recorded on its tile.
 *
 * @param object The prop's object, positioned by its bottom-left corner
 * @param properties Its tile's properties
 * @param tilePixels The map's pixels per tile
 * @returns The base, in tiles, or `null` for a tile without one
 */
export function propBase(object: TTiledObject, properties: ReadonlyMap<string, unknown>, tilePixels: number): TNullable<TTileRect> {
  const [x, y, width, height] = ["footx", "footy", "footw", "footh"].map(name => properties.get(name));

  if (![x, y, width, height].every(value => typeof value === "number")) {
    return null;
  }

  const objectWidth = object.width ?? 0;
  const objectHeight = object.height ?? 0;
  const left = object.x + (x as number) * objectWidth;
  const top = object.y - objectHeight + (y as number) * objectHeight;

  return {
    left: left / tilePixels,
    top: top / tilePixels,
    right: (left + (width as number) * objectWidth) / tilePixels,
    bottom: (top + (height as number) * objectHeight) / tilePixels,
  };
}

/**
 * Gets where a prop's image is drawn, in tiles.
 *
 * @param map The map
 * @param object The prop
 * @returns Its image's box
 */
function imageOf(map: TTiledMap, object: TTiledObject): TTileRect {
  const left = object.x / map.tilewidth;
  const bottom = object.y / map.tilewidth;

  return { left, top: bottom - (object.height ?? 0) / map.tilewidth, right: left + (object.width ?? 0) / map.tilewidth, bottom };
}

/**
 * Scales a box in tiles to world units.
 *
 * @param box The box, in tiles
 * @param tileSize The game's tile size
 * @returns The box, in world units
 */
function inWorld(box: TTileRect, tileSize: number): TBox {
  return { left: box.left * tileSize, top: box.top * tileSize, right: box.right * tileSize, bottom: box.bottom * tileSize };
}

/**
 * Reads a custom property.
 *
 * @param object The object
 * @param name The property
 * @returns Its value, or `undefined`
 */
function property(object: TTiledObject, name: string): unknown {
  return object.properties?.find(found => found.name === name)?.value;
}

/**
 * Gets an object's class, from either Tiled field.
 *
 * @param object The object
 * @returns The class, or an empty string
 */
function classOf(object: TTiledObject): string {
  return object.class ?? object.type ?? "";
}

/**
 * Reads a perk machine's perk from its `perk` property.
 *
 * @param object The machine's object
 * @returns The perk
 */
function readPerk(object: TTiledObject): TPerkId {
  const perk = String(property(object, "perk") ?? "");

  invariant(perk in PERKS, `Perk machine ${object.id} sells an unknown perk "${perk}"`);

  return perk as TPerkId;
}

/**
 * Reads a station from its object's properties: `kind` (gun, melee or bench) and `item`.
 *
 * @param object The station object
 * @returns The station
 */
function readStation(object: TTiledObject): TStation {
  const kind = property(object, "kind");
  const item = String(property(object, "item") ?? "");

  switch (kind) {
    case "gun":
      invariant(item in GUNS, `Station ${object.id} sells an unknown gun "${item}"`);

      return { kind: "gun", gun: item as TGunId };

    case "melee":
      invariant(item in MELEE, `Station ${object.id} sells an unknown melee weapon "${item}"`);

      return { kind: "melee", melee: item as TMeleeId };

    case "bench":
      return { kind: "bench" };

    default:
      throw new Error(`Station ${object.id} has an unknown kind "${String(kind)}"`);
  }
}

/**
 * Parses a Tiled map into a level. Tiled positions are in its own pixels; they're scaled to the
 * game's tiles, so a map can be drawn at a higher resolution than the game's grid.
 *
 * @param map The map JSON
 * @param tileSize The game's tile size, in world units
 * @param tilesets The map's tilesets, whose props say which are solid and where they stand
 * @returns The level
 */
export function parseTiledMap(map: TTiledMap, tileSize: number, tilesets: readonly TTiledTileset[] = []): TLevel {
  invariant((map.orientation ?? "orthogonal") === "orthogonal", "Maps must be orthogonal");

  const layer = (name: string): TTiledLayer => {
    const found = map.layers.find(candidate => candidate.name === name);

    invariant(found, `The map has no "${name}" layer`);

    return found;
  };
  const collision = map.layers.find(candidate => candidate.name === TILED.collision)?.data ?? [];

  invariant(Array.isArray(collision), `The "${TILED.collision}" layer must be saved as plain CSV, not compressed`);
  invariant(collision.length === 0 || collision.length === map.width * map.height, `The "${TILED.collision}" layer doesn't cover the whole map`);

  const solid: boolean[] = Array.from({ length: map.width * map.height }, (_, index) => (collision[index] ?? 0) !== 0);
  const wallFront: number[] = solid.map((wall, index) => (wall ? Math.floor(index / map.width) + 1 : 0));
  // Tiles walled only by low props, such as traffic cones, which bullets fly over.
  const low = new Set<number>();
  // The ground tall props hide behind them, and props smaller than a tile, which block with their own base.
  const covers: TBox[] = [];
  const blockers: TBlocker[] = [];
  // Bigger props' bases, and the tiles they fill or only partly cover.
  const bases: TBox[] = [];
  const filled = new Set(solid.flatMap((wall, index) => (wall ? [index] : [])));
  const partly = new Set<number>();

  // Solid props are walls wherever their base stands; small ones block just their base.
  for (const object of map.layers.find(candidate => candidate.name === TILED.props)?.objects ?? []) {
    const properties = isDefined(object.gid) ? tileProperties(tilesets, object.gid) : new Map<string, unknown>();
    const base = properties.get("solid") === true ? propBase(object, properties, map.tilewidth) : null;

    if (base && isSmall(base)) {
      // Struck where it's drawn, over the base's width.
      const body = { ...base, top: imageOf(map, object).top };

      blockers.push({ id: object.id, prop: String(properties.get("prop") ?? ""), box: inWorld(base, tileSize), body: inWorld(body, tileSize), low: properties.get("low") === true });

      continue;
    }

    if (base && properties.get("low") !== true) {
      covers.push(inWorld({ ...imageOf(map, object), bottom: base.top }, tileSize));
    }

    if (base) {
      bases.push(inWorld(base, tileSize));
    }

    for (const tile of base ? footprintTiles(base) : []) {
      if (tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height && base) {
        const index = tile.y * map.width + tile.x;
        const across = Math.min(base.right, tile.x + 1) - Math.max(base.left, tile.x);
        const down = Math.min(base.bottom, tile.y + 1) - Math.max(base.top, tile.y);

        (across >= FULL_COVER && down >= FULL_COVER ? filled : partly).add(index);

        if (properties.get("low") !== true) {
          low.delete(index);
        }
        else if (solid[index] !== true) {
          low.add(index);
        }

        solid[index] = true;
        wallFront[index] = Math.max(wallFront[index] ?? 0, base.bottom);
      }
    }
  }

  const toTile = (x: number, y: number): TTile => ({ x: Math.floor(x / map.tilewidth), y: Math.floor(y / map.tilewidth) });
  // The tiles whose centers lie inside an object's rectangle.
  const covered = (object: TTiledObject): TTile[] => {
    const tiles: TTile[] = [];
    const left = Math.round(object.x / map.tilewidth);
    const top = Math.round(object.y / map.tilewidth);
    const right = Math.round((object.x + (object.width ?? 0)) / map.tilewidth);
    const bottom = Math.round((object.y + (object.height ?? 0)) / map.tilewidth);

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        tiles.push({ x, y });
      }
    }

    invariant(tiles.length > 0, `Object ${object.id} covers no whole tile; snap it to the grid`);

    return tiles;
  };
  const objects = layer(TILED.logic).objects ?? [];
  const ofClass = (name: string): TTiledObject[] => objects.filter(object => classOf(object) === name);
  const players = ofClass(TILED.classes.player);
  const playerSpawn: TNullable<TTile> = players.length === 1 && isDefined(players[0]) ? toTile(players[0].x, players[0].y) : null;

  invariant(playerSpawn, `The map needs exactly one "${TILED.classes.player}" point`);

  const enemySpawns = ofClass(TILED.classes.spawn).map(object => toTile(object.x, object.y));

  invariant(enemySpawns.length > 0, `The map has no "${TILED.classes.spawn}" points`);

  // Stands, perk machines, box spots and trap terminals take no tiles of their own: their bases sit
  // within the row of the wall they lean on, so the ground in front of them stays open.
  const walls = { grid: { width: map.width, height: map.height, tileSize, solid }, low };
  const stations: TPlacedStation[] = ofClass(TILED.classes.station).map((object) => {
    const tile = toTile(object.x, object.y);
    const back = (wallFront[tile.y * map.width + tile.x] || tile.y + 1) * tileSize;

    return { tile, station: readStation(object), stand: standSpot(walls.grid, tile, back, backingMiddle(walls, tile) * tileSize) };
  });

  const doors: TDoor[] = ofClass(TILED.classes.door).map(object => ({
    id: object.id,
    name: object.name ?? "",
    cost: Number(property(object, "cost") ?? 0),
    tiles: covered(object),
  }));
  const windows: TWindow[] = ofClass(TILED.classes.window).map(object => ({
    id: object.id,
    boards: Number(property(object, "boards") ?? MAX_BOARDS),
    tiles: covered(object),
  }));

  return {
    grid: { width: map.width, height: map.height, tileSize, solid },
    wallFront,
    low,
    covers,
    blockers,
    bases,
    margins: new Set([...partly].filter(index => !filled.has(index))),
    playerSpawn,
    enemySpawns,
    stations,
    doors,
    windows,
    perks: ofClass(TILED.classes.perk).map(object => ({ tile: toTile(object.x, object.y), perk: readPerk(object) })),
    boxes: ofClass(TILED.classes.box).map(object => toTile(object.x, object.y)),
    traps: withTerminals(
      ofClass(TILED.classes.trap).map(object => ({ id: object.id, cost: Number(property(object, "cost") ?? 0), tiles: covered(object) })),
      ofClass(TILED.classes.terminal).map(object => toTile(object.x, object.y)),
    ),
    barrels: ofClass(TILED.classes.barrel).map(object => toTile(object.x, object.y)),
  };
}
