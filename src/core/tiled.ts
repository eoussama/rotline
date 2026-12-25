import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TFragment, TPropPlacement } from "./fragment";
import type { TTile } from "./grid";
import type { TLevel } from "./level";
import type { TPropCatalog, TPropSpec } from "./props";
import type { TStation } from "./stations";

import { invariant, isDefined } from "@eoussama/core";

import { DEFENSES } from "../content/defenses";
import { PERKS } from "../content/perks";
import { GUNS, MELEE } from "../content/weapons";
import { levelOf } from "./fragment";
import { MAX_BOARDS } from "./level";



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
 * The layer names and object classes a Tiled map is authored with. The town is built in code now;
 * Tiled maps remain for sketching levels in tests.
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
 * Reads a station from its object's properties: `kind` (gun, melee, bench, chest, garage or defense) and `item`.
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

    case "chest":

    case "garage":
      return { kind };

    case "defense":
      invariant(item in DEFENSES, `Station ${object.id} sells an unknown defense "${item}"`);

      return { kind: "defense", defense: item as TDefenseId };

    default:
      throw new Error(`Station ${object.id} has an unknown kind "${String(kind)}"`);
  }
}

/**
 * Reads a prop's tile into a catalog entry: what the props tileset says about it, at the size its
 * object is drawn.
 *
 * @param name The prop's name
 * @param properties Its tile's properties
 * @param object Its object, whose size is its image's
 * @returns The entry
 */
function specOf(name: string, properties: ReadonlyMap<string, unknown>, object: TTiledObject): TPropSpec {
  const [x, y, w, h] = ["footx", "footy", "footw", "footh"].map(key => properties.get(key));

  return {
    name,
    image: "",
    width: object.width ?? 0,
    height: object.height ?? 0,
    solid: properties.get("solid") === true,
    low: properties.get("low") === true,
    flat: properties.get("flat") === true,
    foot: [x, y, w, h].every(value => typeof value === "number") ? { x: x as number, y: y as number, w: w as number, h: h as number } : null,
    steps: [],
    shadowOffset: null,
    shadow: null,
  };
}

/**
 * Reads a Tiled map as a fragment covering the whole map, with a catalog of the props it uses.
 * Tiled positions are in its own pixels; they're scaled to the game's tiles.
 *
 * @param map The map JSON
 * @param tilesets The map's tilesets, whose props say which are solid and where they stand
 * @returns The fragment and its props
 */
export function tiledFragment(map: TTiledMap, tilesets: readonly TTiledTileset[] = []): { readonly fragment: TFragment; readonly catalog: TPropCatalog } {
  invariant((map.orientation ?? "orthogonal") === "orthogonal", "Maps must be orthogonal");

  const tile = map.tilewidth;
  const collision = map.layers.find(candidate => candidate.name === TILED.collision)?.data ?? [];

  invariant(Array.isArray(collision), `The "${TILED.collision}" layer must be saved as plain CSV, not compressed`);
  invariant(collision.length === 0 || collision.length === map.width * map.height, `The "${TILED.collision}" layer doesn't cover the whole map`);

  const logic = map.layers.find(candidate => candidate.name === TILED.logic);

  invariant(logic, `The map has no "${TILED.logic}" layer`);

  const catalog = new Map<string, TPropSpec>();
  const props: TPropPlacement[] = (map.layers.find(candidate => candidate.name === TILED.props)?.objects ?? []).filter(object => isDefined(object.gid)).map((object) => {
    const properties = tileProperties(tilesets, object.gid ?? 0);
    const name = String(properties.get("prop") ?? `gid-${object.gid}`);

    if (!catalog.has(name)) {
      catalog.set(name, specOf(name, properties, object));
    }

    return {
      name,
      image: { left: object.x / tile, top: (object.y - (object.height ?? 0)) / tile, right: (object.x + (object.width ?? 0)) / tile, bottom: object.y / tile },
    };
  });

  const toTile = (object: TTiledObject): TTile => ({ x: Math.floor(object.x / tile), y: Math.floor(object.y / tile) });
  // The tiles whose centers lie inside an object's rectangle.
  const covered = (object: TTiledObject): TTile[] => {
    const tiles: TTile[] = [];
    const left = Math.round(object.x / tile);
    const top = Math.round(object.y / tile);
    const right = Math.round((object.x + (object.width ?? 0)) / tile);
    const bottom = Math.round((object.y + (object.height ?? 0)) / tile);

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        tiles.push({ x, y });
      }
    }

    invariant(tiles.length > 0, `Object ${object.id} covers no whole tile; snap it to the grid`);

    return tiles;
  };
  const ofClass = (name: string): TTiledObject[] => (logic.objects ?? []).filter(object => classOf(object) === name);
  const players = ofClass(TILED.classes.player);
  const player: TNullable<TTile> = players.length === 1 && isDefined(players[0]) ? toTile(players[0]) : null;

  invariant(player, `The map needs exactly one "${TILED.classes.player}" point`);

  return {
    catalog,
    fragment: {
      ground: [],
      walls: collision.flatMap((gid, index) => (gid !== 0 ? [{ x: index % map.width, y: Math.floor(index / map.width) }] : [])),
      props,
      player,
      spawns: ofClass(TILED.classes.spawn).map(toTile),
      stations: ofClass(TILED.classes.station).map(object => ({ tile: toTile(object), station: readStation(object) })),
      doors: ofClass(TILED.classes.door).map(object => ({ name: object.name ?? "", cost: Number(property(object, "cost") ?? 0), tiles: covered(object) })),
      windows: ofClass(TILED.classes.window).map(object => ({ boards: Number(property(object, "boards") ?? MAX_BOARDS), tiles: covered(object) })),
      perks: ofClass(TILED.classes.perk).map(object => ({ tile: toTile(object), perk: readPerk(object) })),
      boxes: ofClass(TILED.classes.box).map(toTile),
      traps: ofClass(TILED.classes.trap).map(object => ({ cost: Number(property(object, "cost") ?? 0), tiles: covered(object), kind: "wires" as const })),
      terminals: ofClass(TILED.classes.terminal).map(toTile),
      barrels: ofClass(TILED.classes.barrel).map(object => ({ ...toTile(object), kind: "explosive" as const })),
    },
  };
}

/**
 * Parses a Tiled map into a level, such as a test's sketch.
 *
 * @param map The map JSON
 * @param tileSize The game's tile size, in world units
 * @param tilesets The map's tilesets, whose props say which are solid and where they stand
 * @returns The level
 */
export function parseTiledMap(map: TTiledMap, tileSize: number, tilesets: readonly TTiledTileset[] = []): TLevel {
  const { fragment, catalog } = tiledFragment(map, tilesets);

  return levelOf(map.width, map.height, tileSize, [fragment], catalog, true);
}
