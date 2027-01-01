import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "../content/perks";
import type { TTrapKind } from "../content/traps";
import type { TRoadPaint } from "../world/road-paint";
import type { TCarWorks } from "./car-parts";
import type { TTile } from "./grid";
import type { TBarrelSpot, TBase, TBlocker, TBulk, TDoor, TLevel, TWindow } from "./level";
import type { TPropCatalog, TPropSpec, TTileRect } from "./props";
import type { TPlacedStation, TStation } from "./stations";
import type { TTrap } from "./traps";

import { invariant, isDefined } from "@eoussama/core";

import { CELL_TILES } from "./grid";
import { backingMiddle } from "./level";
import { baseParts, footprintTiles, inWorld, isSmall, propBase, SOLID_COVER, struckPart, tileCover } from "./props";
import { standSpot } from "./stations";
import { withTerminals } from "./traps";
import { boxAroundAll } from "./vec";



/**
 * How much of a tile, across and down, a prop's base must cover to stop shots all over it, and to
 * fill it: a tile covered less is solid for zombies, but the player walks into it up to the base's
 * edge, so nothing stops them where nothing stands. Shots are stopped sooner, since the gaps between
 * containers in a row are hidden by the ones before them.
 */
const SHOT_COVER = 0.5;
const FULL_COVER = 0.95;

/**
 * How something stands that's turned a little from the way its image shows it.
 */
export interface TAskew {
  /** How far it's turned over the ground, and its image on the screen for that, in radians */
  readonly turn: number;
  readonly shown: number;
  /** The ground it takes up so, as a stack of slices, and what it hides of the ground behind it, in tiles */
  readonly ground: readonly TTileRect[];
  readonly covers: readonly TTileRect[];
}

/**
 * A prop placed in a fragment: which one, the box its image is drawn over, in tiles, and how it stands if it isn't as
 * its image shows it.
 */
export interface TPropPlacement {
  readonly name: string;
  readonly image: TTileRect;
  readonly askew?: TAskew;
  /** For a car, the share of its health it still has, 0 for one that burned out long ago, or none for a whole one */
  readonly worn?: number;
  /** For a car, what it still has of all it takes to go, or none for one that has it all */
  readonly works?: TCarWorks;
}

/**
 * How overgrown a cell's pavement is at each corner, from 0, bare, to 1, all grass: top left, top
 * right, bottom left, bottom right.
 */
export type TOvergrowth = readonly [number, number, number, number];

/**
 * A cell's ground: the street piece laid on it, by its index in the streets tileset, how overgrown
 * its pavement is at each corner, and for the sea, the sides it laps against land.
 */
export interface TGround {
  readonly cell: TTile;
  readonly piece: number;
  readonly grass?: TOvergrowth;
  readonly shores?: readonly ("north" | "south" | "east" | "west")[];
}

/**
 * A boarded window to add: how many boards it holds, and the tiles it takes.
 */
export type TWindowPlace = Pick<TWindow, "boards" | "tiles">;

/**
 * A piece of the town to add to a level: its ground, its props and what the game reads from it,
 * all in the level's tiles. The start and every block the town grows by are fragments.
 */
export interface TFragment {
  /** The street piece laid on each cell, by its index in the streets tileset */
  readonly ground: readonly TGround[];
  /** Tiles that are walls with no prop standing on them */
  readonly walls: readonly TTile[];
  /** Tiles no one walks onto, though shots cross them, such as the sea or a wood */
  readonly shut?: readonly TTile[];
  readonly props: readonly TPropPlacement[];
  /** Where the player starts, given by the first fragment only */
  readonly player: TNullable<TTile>;
  readonly spawns: readonly TTile[];
  readonly stations: readonly { readonly tile: TTile; readonly station: TStation }[];
  /** Paid doors, each with the windows standing in its barricade's line */
  readonly doors: readonly { readonly name: string; readonly cost: number; readonly tiles: readonly TTile[]; readonly opens?: readonly TTile[]; readonly windows?: readonly TWindowPlace[] }[];
  /** Windows in walls */
  readonly windows: readonly TWindowPlace[];
  readonly perks: readonly { readonly tile: TTile; readonly perk: TPerkId }[];
  readonly boxes: readonly TTile[];
  readonly traps: readonly { readonly cost: number; readonly tiles: readonly TTile[]; readonly kind: TTrapKind }[];
  /** Where the traps' terminals stand, each paired with the closest trap */
  readonly terminals: readonly TTile[];
  readonly barrels: readonly TBarrelSpot[];
  readonly fires?: readonly TFire[];
  /** What's painted on its road for a race */
  readonly paint?: readonly TRoadPaint[];
}

/**
 * Something burning: where, in tiles, how high over the ground its flames start, in tiles, as on a
 * car's hood, and which way its smoke hangs from it, in tiles.
 */
export interface TFire extends TTile {
  readonly up: number;
  readonly smoke: TTile;
}

/**
 * A prop as added to a level: its id, what it is, where its image is drawn and where its base
 * stands, both in tiles, before it's turned any other way, and the ground it takes up as it stands.
 */
export interface TAddedProp extends Pick<TPropPlacement, "image" | "askew" | "works" | "worn"> {
  readonly id: number;
  readonly spec: TPropSpec;
  readonly base: TNullable<TTileRect>;
  readonly ground: readonly TTileRect[];
}

/**
 * What adding a fragment put into a level, for drawing it and for the systems that show it.
 */
export interface TAdded {
  readonly ground: TFragment["ground"];
  readonly props: readonly TAddedProp[];
  readonly stations: readonly TPlacedStation[];
  readonly doors: readonly TDoor[];
  readonly windows: readonly TWindow[];
  readonly perks: TLevel["perks"];
  readonly boxes: readonly TTile[];
  readonly traps: readonly TTrap[];
  /** The new barrels' indices in the level's list */
  readonly barrels: readonly number[];
  readonly fires: readonly TFire[];
}

/**
 * A level that grows: the level itself, which every system reads, and what adding to it keeps.
 */
export interface TGrowingLevel {
  readonly level: TLevel;
  /** Whether every tile started open, as in a sketch, with no ground to lay */
  readonly open: boolean;
  /** The cells ground has been laid on, by index */
  readonly laid: Set<number>;
  /** Tiles bigger props' bases fill, those they cover most of, and those they only partly cover, by index */
  readonly filled: Set<number>;
  readonly mostly: Set<number>;
  readonly partly: Set<number>;
  /** The next id to hand out to a door, window or prop */
  nextId: number;
  /** Stations waiting for their wall, or the ground in front of them, to be added */
  pending: { readonly tile: TTile; readonly station: TStation }[];
}

/**
 * The level's fields, writable, for growing it in place: systems keep the level and read its
 * lists, which only ever get longer.
 */
type TDraft = { -readonly [K in keyof TLevel]: TLevel[K] } & {
  readonly grid: { readonly width: number; readonly height: number; readonly tileSize: number; readonly solid: boolean[] };
  readonly wallFront: number[];
  readonly low: Set<number>;
  readonly shared: Set<number>;
  readonly margins: Set<number>;
  readonly edges: Set<number>;
  readonly blockers: TBlocker[];
  readonly bases: TBase[];
  readonly bulks: TBulk[];
  readonly stations: TPlacedStation[];
  readonly doors: TDoor[];
  readonly windows: TWindow[];
  readonly perks: { readonly tile: TTile; readonly perk: TPerkId }[];
  readonly boxes: TTile[];
  readonly traps: TTrap[];
  readonly barrels: TBarrelSpot[];
  readonly enemySpawns: TTile[];
};

/**
 * Starts an empty level: every tile solid until a fragment lays ground on it.
 *
 * @param width How many tiles across
 * @param height How many tiles down
 * @param tileSize The game's tile size, in world units
 * @param open Whether tiles start open rather than solid, such as for a sketch whose walls are drawn
 * @returns The growing level
 */
export function createLevel(width: number, height: number, tileSize: number, open = false): TGrowingLevel {
  const solid = Array.from<boolean>({ length: width * height }).fill(!open);
  const level: TDraft = {
    grid: { width, height, tileSize, solid },
    wallFront: Array.from<number>({ length: width * height }).fill(0),
    low: new Set(),
    blockers: [],
    bases: [],
    bulks: [],
    shared: new Set(),
    margins: new Set(),
    edges: new Set(),
    playerSpawn: { x: 0, y: 0 },
    enemySpawns: [],
    stations: [],
    doors: [],
    windows: [],
    perks: [],
    boxes: [],
    traps: [],
    barrels: [],
    bounds: open ? { left: 0, top: 0, right: width, bottom: height } : { left: width, top: height, right: 0, bottom: 0 },
  };

  return { level, open, laid: new Set(), filled: new Set(), mostly: new Set(), partly: new Set(), nextId: 1, pending: [] };
}

/**
 * Adds a fragment to a level: opens the ground it lays, walls off what its props stand on, and
 * adds its doors, windows, stations and the rest. Stands and machines are placed against the
 * level's walls as they stand once the fragment's props are in, so they can lean on walls from
 * earlier fragments.
 *
 * @param growing The level
 * @param fragment The fragment
 * @param catalog Every baked prop, by name
 * @returns What was added
 */
export function addFragment(growing: TGrowingLevel, fragment: TFragment, catalog: TPropCatalog): TAdded {
  const level = growing.level as TDraft;
  const { grid, wallFront, low } = level;
  const { width, height, tileSize, solid } = grid;
  const inside = (tile: TTile): boolean => tile.x >= 0 && tile.y >= 0 && tile.x < width && tile.y < height;
  const touched = new Set<number>();
  const nextId = (): number => growing.nextId++;
  // Takes note of something about to stand on a tile.
  const stands = (index: number): void => {
    if (isBuiltOn(growing, index)) {
      level.shared.add(index);
    }

    touched.add(index);
  };

  // Ground opens its cells, and the level's bounds grow over them.
  for (const { cell } of fragment.ground) {
    growing.laid.add(cellIndex(growing, { x: cell.x * CELL_TILES, y: cell.y * CELL_TILES }));

    for (let y = cell.y * CELL_TILES; y < (cell.y + 1) * CELL_TILES; y++) {
      for (let x = cell.x * CELL_TILES; x < (cell.x + 1) * CELL_TILES; x++) {
        const index = y * width + x;

        // Unless a prop from an earlier fragment already stands over it.
        if (inside({ x, y }) && !isBuiltOn(growing, index)) {
          solid[index] = false;
        }
      }
    }

    level.bounds = {
      left: Math.min(level.bounds.left, cell.x * CELL_TILES),
      top: Math.min(level.bounds.top, cell.y * CELL_TILES),
      right: Math.max(level.bounds.right, (cell.x + 1) * CELL_TILES),
      bottom: Math.max(level.bounds.bottom, (cell.y + 1) * CELL_TILES),
    };
  }

  for (const wall of fragment.walls.filter(inside)) {
    const index = wall.y * width + wall.x;

    solid[index] = true;
    wallFront[index] = wall.y + 1;
    stands(index);
    growing.filled.add(index);
  }

  for (const tile of (fragment.shut ?? []).filter(inside)) {
    const index = tile.y * width + tile.x;

    solid[index] = true;
    low.add(index);
    stands(index);
    growing.filled.add(index);
  }

  // Solid props are walls wherever their base stands; small ones block just their base.
  const props: TAddedProp[] = fragment.props.map((placement) => {
    const { image, askew, worn, works } = placement;
    const spec = catalog.get(placement.name);

    invariant(spec, `There is no prop named "${placement.name}"`);

    const id = nextId();
    const base = spec.solid ? propBase(spec, image) : null;

    if (base && isSmall(base)) {
      level.blockers.push({ id, prop: spec.name, box: inWorld(base, tileSize), body: inWorld(struckPart(base, image.top), tileSize), low: spec.low });

      return { id, spec, image, base, ground: [base] };
    }

    const parts = askew?.ground ?? (base ? baseParts(spec, base) : []);
    const ground = new Set<number>();
    const stopping = new Set<number>();

    if (base) {
      const boxes = parts.map(part => inWorld(part, tileSize));
      // What stands askew is one thing, however many boxes its ground is made of.
      const whole = askew ? boxAroundAll(boxes) : null;

      const bases = boxes.map(box => ({ box, whole: whole ?? box }));

      level.bases.push(...bases);

      if (!spec.low) {
        const covers = askew?.covers ?? [{ ...image, bottom: base.top }];

        level.bulks.push({ id, boxes, bases, covers: covers.map(cover => inWorld(cover, tileSize)), ground, tiles: stopping });
      }
    }

    for (const tile of base ? footprintTiles(askew ? boxAroundAll(askew.ground) : base).filter(inside) : []) {
      const index = tile.y * width + tile.x;
      const cover = tileCover(parts, tile);

      // The ground before a part of a building that stands back is open, as it is by the corners of what stands askew.
      if (parts.length > 1 && cover < SOLID_COVER) {
        continue;
      }

      stands(index);
      (cover >= FULL_COVER ? growing.filled : cover >= SHOT_COVER ? growing.mostly : growing.partly).add(index);
      ground.add(index);

      if (cover >= SHOT_COVER) {
        stopping.add(index);
      }

      if (!spec.low) {
        low.delete(index);
      }
      else if (solid[index] !== true) {
        low.add(index);
      }

      solid[index] = true;
      wallFront[index] = Math.max(wallFront[index] ?? 0, ...parts.filter(part => part.left < tile.x + 1 && part.right > tile.x).map(part => part.bottom));
    }

    return { id, spec, image, base, ground: parts, askew, worn, works };
  });

  for (const index of touched) {
    level.margins.delete(index);
    level.edges.delete(index);

    if (!growing.filled.has(index)) {
      (growing.mostly.has(index) ? level.edges : level.margins).add(index);
    }
  }

  if (fragment.player) {
    level.playerSpawn = fragment.player;
  }

  level.enemySpawns.push(...fragment.spawns);

  // Stands, perk machines, box spots and trap terminals take no tiles of their own: their bases sit
  // within the row of the wall they lean on, so the ground in front of them stays open.
  // A stand is placed against its wall, by the ground in front of it: it waits until both are in,
  // whichever fragment brings the last of them.
  growing.pending.push(...fragment.stations);

  const ready = growing.pending.filter(({ tile }) => standsReady(growing, tile));
  const stations: TPlacedStation[] = ready.map(({ tile, station }) => {
    const back = (wallFront[tile.y * width + tile.x] || tile.y + 1) * tileSize;

    return { tile, station, stand: standSpot(grid, tile, back, backingMiddle(level, tile) * tileSize) };
  });

  growing.pending = growing.pending.filter(waiting => !ready.includes(waiting));
  const doors: TDoor[] = fragment.doors.map(door => ({ id: nextId(), name: door.name, cost: door.cost, tiles: door.tiles, opens: door.opens ?? [] }));
  const windows: TWindow[] = [
    ...fragment.windows.map(({ boards, tiles }) => ({ id: nextId(), boards, tiles })),
    ...doors.flatMap((door, index) => (fragment.doors[index]?.windows ?? []).map(({ boards, tiles }) => ({ id: nextId(), boards, tiles, door: door.id }))),
  ];
  const traps = withTerminals(fragment.traps.map(trap => ({ id: nextId(), cost: trap.cost, tiles: trap.tiles, kind: trap.kind })), fragment.terminals);
  const barrels = fragment.barrels.map((_, index) => level.barrels.length + index);

  level.stations.push(...stations);
  level.doors.push(...doors);
  level.windows.push(...windows);
  level.perks.push(...fragment.perks);
  level.boxes.push(...fragment.boxes);
  level.traps.push(...traps);
  level.barrels.push(...fragment.barrels);

  return { ground: fragment.ground, props, stations, doors, windows, perks: fragment.perks, boxes: fragment.boxes, traps, barrels, fires: fragment.fires ?? [] };
}

/**
 * Checks whether a station can be placed: its wall stands, and the ground in front of it is laid.
 * In a sketch, whose tiles start open, it's placed as soon as it's added.
 *
 * @param growing The level
 * @param tile The station's wall tile
 * @returns Whether it's ready
 */
function standsReady(growing: TGrowingLevel, tile: TTile): boolean {
  const index = tile.y * growing.level.grid.width + tile.x;

  return growing.open || (isBuiltOn(growing, index) && growing.laid.has(cellIndex(growing, { x: tile.x, y: tile.y + 1 })));
}

/**
 * Checks whether something stands on a tile: a wall, or a prop's base, over all of it or part.
 *
 * @param growing The level
 * @param index The tile's index
 * @returns Whether something does
 */
function isBuiltOn(growing: TGrowingLevel, index: number): boolean {
  return growing.filled.has(index) || growing.mostly.has(index) || growing.partly.has(index);
}

/**
 * Gets the index of the cell a tile is in.
 *
 * @param growing The level
 * @param tile The tile
 * @returns The cell's index
 */
function cellIndex(growing: TGrowingLevel, tile: TTile): number {
  const columns = Math.ceil(growing.level.grid.width / CELL_TILES);

  return Math.floor(tile.y / CELL_TILES) * columns + Math.floor(tile.x / CELL_TILES);
}

/**
 * Builds a level from fragments, at once: what a test sketch or a fixed map needs.
 *
 * @param width How many tiles across
 * @param height How many tiles down
 * @param tileSize The game's tile size, in world units
 * @param fragments The fragments, in order
 * @param catalog Every baked prop, by name
 * @param open Whether tiles start open, rather than waiting for ground
 * @returns The level
 */
export function levelOf(width: number, height: number, tileSize: number, fragments: readonly TFragment[], catalog: TPropCatalog, open = false): TLevel {
  const growing = createLevel(width, height, tileSize, open);

  for (const fragment of fragments) {
    addFragment(growing, fragment, catalog);
  }

  invariant(isDefined(fragments.find(fragment => fragment.player)), "The level needs a player spawn");
  invariant(growing.level.enemySpawns.length > 0, "The level has no zombie spawns");
  invariant(growing.pending.length === 0, `${growing.pending.length} stands are left waiting for their wall or the ground in front of them`);

  return growing.level;
}
