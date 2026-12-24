import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TBox } from "../core/vec";
import type { TWall } from "./builder";
import type { TDistrict, TDistrictStyle } from "./districts";
import type { TLandmark } from "./landmarks";
import type { TBlock } from "./lattice";
import type { TOpenGround } from "./streets";

import { isDefined } from "@eoussama/core";

import { hasBox } from "../core/box";
import { CELL_TILES } from "../core/grid";
import { pickOne, shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { t } from "../core/words";
import { FragmentBuilder } from "./builder";
import { byWeight, DISTRICTS } from "./districts";
import { dressLot, INSIDE_GROUND } from "./insides";
import { placeLandmark } from "./landmarks";
import { keyOf, ringOf } from "./lattice";
import { hangStand } from "./stands";



/**
 * A gap in a lot's wall, along a row: a door or a window.
 */
export interface TOpening {
  readonly row: number;
  readonly from: number;
  readonly to: number;
}

/**
 * A straight stretch of wall: down a column pair from one row to another, or along a row from one
 * column to another.
 */
export interface TWallRun {
  /** Its left column, down; its row, along */
  readonly line: number;
  readonly from: number;
  readonly to: number;
}

/**
 * A lot's walls round its outline: two tiles thick down its sides, one tile thick along its top
 * and bottom.
 */
export interface TWalls {
  readonly down: readonly TWallRun[];
  readonly along: readonly TWallRun[];
}

/**
 * A stretch of a lot's wall facing open ground, and the open ground it faces.
 */
interface TStretch extends TOpening, TOpenGround {}

/**
 * How a lot is laid out, in the world's tiles: a walled yard between the roads, with its ways in
 * where it faces open ground, doors or open gaps, and windows zombies climb out of.
 */
export interface TLotLayout {
  readonly kind: "lot";
  readonly block: TBlock;
  readonly district: TDistrict;
  readonly name: string;
  readonly cost: number;
  /** The cells its ground covers: its block's two, and the streets it took */
  readonly cells: readonly TTile[];
  readonly walls: TWalls;
  /** What it's walled with */
  readonly wall: TWall;
  /** Whether its long walls are fences of low barriers rather than containers */
  readonly fenced: boolean;
  /** Its doors, each opened for its cost */
  readonly doors: readonly TOpening[];
  /** Its ways in left open, with no barricade, all onto one area of open ground */
  readonly gaps: readonly TOpening[];
  readonly windows: readonly TOpening[];
  readonly spawns: readonly TTile[];
  /** Columns of its bottom wall stands already hang on, which things on the road below keep off */
  readonly taken: readonly number[];
}

/**
 * An open square between the streets, part of the area round it.
 */
export interface TPlazaLayout {
  readonly kind: "plaza";
  readonly block: TBlock;
  readonly district: TDistrict;
  readonly cells: readonly TTile[];
}

/**
 * A block built up with buildings standing side by side, fronting the street below: scenery, which
 * no one walks into.
 */
export interface TBuildingsLayout {
  readonly kind: "buildings";
  readonly block: TBlock;
  readonly district: TDistrict;
  /** The cells it covers, in one row: its block's two, and the street on its right if it took it */
  readonly cells: readonly TTile[];
}

/**
 * A block left to trees behind a hedge: scenery, which no one walks into.
 */
export interface TWoodLayout {
  readonly kind: "wood";
  readonly block: TBlock;
  readonly district: TDistrict;
  readonly cells: readonly TTile[];
}

/**
 * What a block holds: a lot, a square, buildings, or a wood.
 */
export type TBlockLayout = TLotLayout | TPlazaLayout | TBuildingsLayout | TWoodLayout;

/**
 * What a lot's door costs, in its first ring and more for each ring beyond, and more for a yard.
 */
const LOT_COST = { first: 1000, perRing: 250 } as const;

/**
 * How likely a lot keeps a weapon stand on the inside of its top wall, and, far enough out, a spot
 * the box may stand on.
 */
const FINDS = { stand: 0.4, box: 0.08, boxRing: 3 } as const;

/**
 * How many tiles apart things against a lot's top wall stand at least.
 */
const SPOT_GAP = 3;

/**
 * Tells dice for lots apart from dice for anything else at the same coordinates.
 */
const LOT_SALT = 2;

/**
 * Gets the box round some cells, in tiles.
 *
 * @param cells The cells
 * @returns The box
 */
export function cellsBox(cells: readonly TTile[]): TBox {
  return {
    left: Math.min(...cells.map(cell => cell.x)) * CELL_TILES,
    top: Math.min(...cells.map(cell => cell.y)) * CELL_TILES,
    right: (Math.max(...cells.map(cell => cell.x)) + 1) * CELL_TILES,
    bottom: (Math.max(...cells.map(cell => cell.y)) + 1) * CELL_TILES,
  };
}

/**
 * Lists every tile of some cells.
 *
 * @param cells The cells
 * @returns Their tiles, cell by cell
 */
export function tilesOf(cells: readonly TTile[]): TTile[] {
  return cells.flatMap(cell => Array.from({ length: CELL_TILES * CELL_TILES }, (_, index) => ({ x: cell.x * CELL_TILES + (index % CELL_TILES), y: cell.y * CELL_TILES + Math.floor(index / CELL_TILES) })));
}

/**
 * Checks which tiles a set of cells covers.
 *
 * @param cells The cells
 * @returns Whether a tile is in one of them
 */
export function coveredBy(cells: readonly TTile[]): (x: number, y: number) => boolean {
  const inside = new Set(cells.map(keyOf));

  return (x, y) => inside.has(keyOf({ x: Math.floor(x / CELL_TILES), y: Math.floor(y / CELL_TILES) }));
}

/**
 * Lists the columns an opening spans.
 *
 * @param opening The opening
 * @returns Its columns
 */
export function columnsOf(opening: TOpening): number[] {
  return Array.from({ length: opening.to - opening.from + 1 }, (_, index) => opening.from + index);
}

/**
 * Lists the rows a wall down a column pair spans.
 *
 * @param run The wall
 * @returns Its rows
 */
function rowsOf(run: TWallRun): number[] {
  return columnsOf({ row: run.line, from: run.from, to: run.to });
}

/**
 * Joins wall runs on the same line that meet end to end.
 *
 * @param runs The runs
 * @returns The joined runs, line by line
 */
function joined(runs: readonly TWallRun[]): TWallRun[] {
  const sorted = [...runs].sort((a, b) => a.line - b.line || a.from - b.from);
  const result: TWallRun[] = [];

  for (const run of sorted) {
    const last = result.at(-1);

    if (last && last.line === run.line && run.from <= last.to + 1) {
      result[result.length - 1] = { ...last, to: Math.max(last.to, run.to) };
    }
    else {
      result.push(run);
    }
  }

  return result;
}

/**
 * Traces the walls round a lot's cells: two columns thick down every side whose neighbor is
 * outside, and a row thick along every top and bottom, closing the corners where the outline
 * turns inward.
 *
 * @param cells The cells
 * @returns The walls
 */
export function wallsOf(cells: readonly TTile[]): TWalls {
  const inside = new Set(cells.map(keyOf));
  const covered = coveredBy(cells);
  const sides = cells.flatMap(cell => ([[-1, 0], [1, CELL_TILES - 2]] as const)
    .filter(([dx]) => !inside.has(keyOf({ x: cell.x + dx, y: cell.y })))
    .map(([, column]) => ({ line: cell.x * CELL_TILES + column, from: cell.y * CELL_TILES, to: cell.y * CELL_TILES + CELL_TILES - 1 })));
  const down = joined(sides);
  const thick = new Set(down.flatMap(run => rowsOf(run).flatMap(y => [keyOf({ x: run.line, y }), keyOf({ x: run.line + 1, y })])));
  const edge = tilesOf(cells).filter(({ x, y }) => !thick.has(keyOf({ x, y })) && [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => !covered(x + dx, y + dy))));

  return { down, along: joined(edge.map(({ x, y }) => ({ line: y, from: x, to: x }))) };
}

/**
 * Lists every tile a lot's walls stand on.
 *
 * @param walls The walls
 * @returns Their tiles' keys
 */
export function wallTiles(walls: TWalls): Set<string> {
  return new Set([
    ...walls.down.flatMap(run => rowsOf(run).flatMap(y => [keyOf({ x: run.line, y }), keyOf({ x: run.line + 1, y })])),
    ...walls.along.flatMap(run => rowsOf(run).map(x => keyOf({ x, y: run.line }))),
  ]);
}

/**
 * Finds the stretches of a lot's walls along its top and bottom that face open ground, where its
 * ways in and windows may go: roads and squares, never another lot. A stretch faces one area
 * only, so where a wall runs past a barricade it's two stretches.
 *
 * @param cells The lot's cells
 * @param walls Its walls
 * @param groundAt Finds the open ground a cell beside it is part of, or `null` for a block's ground
 * @returns The stretches
 */
function facing(cells: readonly TTile[], walls: TWalls, groundAt: (cell: TTile) => TOpenGround | null): TStretch[] {
  const covered = coveredBy(cells);
  const groundBeyond = (x: number, y: number): TOpenGround | null => [-1, 1]
    .filter(dy => !covered(x, y + dy))
    .map(dy => groundAt({ x: Math.floor(x / CELL_TILES), y: Math.floor((y + dy) / CELL_TILES) }))
    .find(isDefined) ?? null;
  const stretches: TStretch[] = [];

  for (const run of joined(walls.along)) {
    for (const x of rowsOf(run)) {
      const ground = groundBeyond(x, run.line);
      const last = stretches.at(-1);

      if (!isDefined(ground)) {
        continue;
      }

      if (last && last.row === run.line && last.to === x - 1 && last.area === ground.area) {
        stretches[stretches.length - 1] = { ...last, to: x };
      }
      else {
        stretches.push({ row: run.line, from: x, to: x, ...ground });
      }
    }
  }

  return stretches;
}

/**
 * Lists where a two-tile way in fits along a stretch: every other tile, a tile in from either end.
 *
 * @param stretch The stretch
 * @returns Each spot's way in
 */
function waysAlong(stretch: TOpening): TOpening[] {
  return Array.from({ length: Math.floor((stretch.to - stretch.from - 1) / 2) }, (_, index) => {
    const from = stretch.from + 1 + index * 2;

    return { row: stretch.row, from, to: from + 1 };
  });
}

/**
 * Checks whether two openings on the same row leave at least a tile of wall between them.
 *
 * @param a One opening
 * @param b The other
 * @returns Whether they do
 */
function apart(a: TOpening, b: TOpening): boolean {
  return a.row !== b.row || a.to < b.from - 1 || a.from > b.to + 1;
}

/**
 * Picks a lot's ways in and its windows. Its first way goes along a stretch facing the open ground
 * nearest the start, the side the player comes from, and, by its district's odds, a second along
 * another, or farther along the same; each is a door
 * or, by the odds, an open gap, though open gaps all face one area, so a lot never joins two
 * areas a barricade keeps apart. Windows go at the ends of the stretches left, or of the ways'
 * own if there are none, a tile of wall from any way.
 *
 * @param stretches The stretches facing open ground
 * @param ways How likely a second way in is, and a way in left open
 * @param random The dice
 * @returns The doors, the open gaps and the windows
 */
function openingsOn(stretches: readonly TStretch[], ways: TDistrictStyle["ways"], random: TRandom): { doors: TOpening[]; gaps: TOpening[]; windows: TOpening[] } {
  const usable = stretches.filter(stretch => stretch.to - stretch.from >= 3);
  const nearest = Math.min(...usable.map(stretch => stretch.ring));
  const first = pickOne(usable.filter(stretch => stretch.ring === nearest), random);

  if (!first) {
    throw new Error("A lot has no wall facing open ground");
  }

  const chosen: { readonly opening: TOpening; readonly area: string }[] = [{ opening: pickOne(waysAlong(first), random) ?? waysAlong(first)[0]!, area: first.area }];

  if (random() < ways.second) {
    const others = usable.filter(stretch => stretch !== first);
    const second = pickOne(others, random);
    // Another stretch, or farther along the first, three tiles of wall between.
    const spots = second
      ? waysAlong(second).map(opening => ({ opening, area: second.area }))
      : waysAlong(first).filter(opening => Math.abs(opening.from - chosen[0]!.opening.from) >= 5).map(opening => ({ opening, area: first.area }));
    const spot = pickOne(spots, random);

    if (spot) {
      chosen.push(spot);
    }
  }

  const doors: TOpening[] = [];
  const gaps: TOpening[] = [];
  let open: string | null = null;

  for (const { opening, area } of chosen) {
    if (random() < ways.open && (open === null || open === area)) {
      gaps.push(opening);
      open = area;
    }
    else {
      doors.push(opening);
    }
  }

  const held = new Set(chosen.map(({ opening }) => usable.find(stretch => stretch.row === opening.row && stretch.from <= opening.from && stretch.to >= opening.to)).filter(isDefined));
  const others = usable.filter(stretch => !held.has(stretch));
  const ends = (stretch: TOpening): TOpening[] => stretch.to - stretch.from >= 5
    ? [{ row: stretch.row, from: stretch.from, to: stretch.from + 1 }, { row: stretch.row, from: stretch.to - 1, to: stretch.to }]
    : [{ row: stretch.row, from: stretch.from + 1, to: stretch.from + 2 }];
  const windows = (others.length > 0 ? others : [...held]).flatMap(ends).filter(window => chosen.every(({ opening }) => apart(window, opening)));

  return { doors, gaps, windows };
}

/**
 * Lists every opening in a lot's walls: its doors, open gaps and windows.
 *
 * @param lot The lot
 * @returns The openings
 */
export function openingsOf(lot: TLotLayout): TOpening[] {
  return [...lot.doors, ...lot.gaps, ...lot.windows];
}

/**
 * Places a lot's spawns: one between each pair of cells side by side, and one in the middle of a
 * cell left over.
 *
 * @param cells The cells, its own first
 * @returns The spawns
 */
function spawnsOf(cells: readonly TTile[]): TTile[] {
  const spawns: TTile[] = [];

  for (let index = 0; index < cells.length;) {
    const cell = cells[index] as TTile;
    const next = cells[index + 1];
    const paired = next?.y === cell.y && next.x === cell.x + 1;

    spawns.push({ x: cell.x * CELL_TILES + (paired ? CELL_TILES - 1 : 2), y: cell.y * CELL_TILES + 2 });
    index += paired ? 2 : 1;
  }

  return spawns;
}

/**
 * Gets how far out a block is: the farthest ring of the four crossings around it.
 *
 * @param block The block
 * @returns Its ring
 */
export function blockRing(block: TBlock): number {
  return Math.max(ringOf(block), ringOf({ x: block.x + 1, y: block.y + 1 }), ringOf({ x: block.x + 1, y: block.y }), ringOf({ x: block.x, y: block.y + 1 }));
}

/**
 * Lays out a lot by the seed: its walls round its cells, what they're built of by its district, its
 * door and windows where it faces open ground, and its spawns.
 *
 * @param seed The run's seed
 * @param block The block
 * @param cells The cells its ground covers
 * @param district Its district
 * @param groundAt Finds the open ground a cell beside it is part of, or `null` for a block's ground
 * @returns The layout
 */
export function generatedLot(seed: number, block: TBlock, cells: readonly TTile[], district: TDistrict, groundAt: (cell: TTile) => TOpenGround | null): TLotLayout {
  const random = diceFor(seed, LOT_SALT, block.x, block.y);
  const style = DISTRICTS[district];
  const walls = wallsOf(cells);
  const yard = cells.length > 2;
  const { doors, gaps, windows } = openingsOn(facing(cells, walls, groundAt), style.ways, random);
  const wall = byWeight(style.walls, random());

  return {
    kind: "lot",
    block,
    district,
    name: yard ? t("the yard") : t("the lot"),
    cost: LOT_COST.first + LOT_COST.perRing * (blockRing(block) - 1 + (yard ? 1 : 0)),
    cells,
    walls,
    wall,
    fenced: random() < style.fenced && wall !== "hedge",
    doors,
    gaps,
    windows,
    spawns: spawnsOf(cells),
    taken: [],
  };
}

/**
 * Builds a lot's walls and spawns: upright containers down its sides, and containers and low
 * barriers, or a fence, along its top and bottom, leaving its openings.
 *
 * @param builder The fragment, in the world's tiles
 * @param lot The lot
 */
export function buildLot(builder: FragmentBuilder, lot: TLotLayout): void {
  for (const run of lot.walls.down) {
    builder.verticalWall(run.line, run.from, run.to, lot.wall);
  }

  for (const run of lot.walls.along) {
    const gaps = new Set(openingsOf(lot).filter(opening => opening.row === run.line).flatMap(opening => columnsOf(opening)));

    builder.horizontalWall(run.line, run.from, run.to, gaps, lot.wall, lot.fenced);
  }

  for (const spawn of lot.spawns) {
    builder.spawn(spawn);
  }
}

/**
 * Adds a lot's door and windows, after its walls.
 *
 * @param builder The fragment, in the world's tiles
 * @param lot The lot
 */
export function openLot(builder: FragmentBuilder, lot: TLotLayout): void {
  for (const door of lot.doors) {
    builder.door(lot.name, lot.cost, [door.from, door.row, door.to, door.row]);
  }

  for (const window of lot.windows) {
    builder.window([window.from, window.row, window.to, window.row]);
  }
}

/**
 * Lists the tiles in front of a lot's openings, inside and out, two deep, which must stay clear.
 *
 * @param lot The lot
 * @returns Their keys
 */
export function beforeOpenings(lot: TLotLayout): Set<string> {
  return new Set(openingsOf(lot).flatMap(opening => columnsOf(opening).flatMap(x => [-2, -1, 1, 2].map(dy => keyOf({ x, y: opening.row + dy })))));
}

/**
 * Lists the tiles kept clear inside a lot from the start: before every opening, and around every
 * spawn.
 *
 * @param lot The lot
 * @returns Their keys
 */
function keptInside(lot: TLotLayout): Set<string> {
  return new Set([...beforeOpenings(lot), ...lot.spawns.flatMap(spawn => [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => keyOf({ x: spawn.x + dx, y: spawn.y + dy }))))]);
}

/**
 * Lists the spots inside a lot where a find can stand against its top wall: solid wall of its own
 * for two tiles either side, so it centers the same whatever is built beside the lot, and open
 * ground in front.
 *
 * @param lot The lot
 * @returns The spots, each the ground right before the wall
 */
export function findSpots(lot: TLotLayout): TTile[] {
  const covered = coveredBy(lot.cells);
  const walls = wallTiles(lot.walls);
  const gaps = new Set(openingsOf(lot).flatMap(opening => columnsOf(opening).map(x => keyOf({ x, y: opening.row }))));
  const kept = keptInside(lot);
  const free = (x: number, y: number): boolean => covered(x, y) && !walls.has(keyOf({ x, y })) && !kept.has(keyOf({ x, y }));

  return lot.walls.along.filter(run => !covered(run.from, run.line - 1)).flatMap(run => rowsOf(run)
    .filter(x => [-2, -1, 0, 1, 2].every(dx => walls.has(keyOf({ x: x + dx, y: run.line })) && !gaps.has(keyOf({ x: x + dx, y: run.line })))
      && [-1, 0, 1].every(dx => free(x + dx, run.line + 1) && free(x + dx, run.line + 2)))
    .map(x => ({ x, y: run.line + 1 })));
}

/**
 * Picks spots inside a lot far enough apart for each to hold something.
 *
 * @param spots The spots, as {@link findSpots} lists them
 * @returns The spots kept
 */
export function spacedSpots(spots: readonly TTile[]): TTile[] {
  const kept: TTile[] = [];

  for (const spot of [...spots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (kept.every(other => other.y !== spot.y || Math.abs(other.x - spot.x) > SPOT_GAP)) {
      kept.push(spot);
    }
  }

  return kept;
}

/**
 * Builds a generated lot: its walls, openings and spawns, against the inside of its top wall the
 * finds the seed gave it, or else now and then a weapon stand or a box spot, and its ground and what
 * stands on it by what it's used for, kept clear of the spawns and the ground in front of every
 * opening.
 *
 * @param lot The lot
 * @param catalog Every baked prop, by name
 * @param random The lot's dice
 * @param finds What the seed puts in it, no more than it has room for
 * @param stock What the player's runs can bring
 * @param ring How far out from the start it counts as, for what its walls hold
 * @returns The fragment
 */
export function lotFragment(lot: TLotLayout, catalog: TPropCatalog, random: TRandom, finds: readonly TLandmark[], stock: TStock, ring: number): TFragment {
  const builder = new FragmentBuilder(catalog);
  const inside = pickOne(DISTRICTS[lot.district].insides, random) ?? "bare";

  for (const cell of lot.cells) {
    builder.ground(cell, INSIDE_GROUND[inside]);
  }

  buildLot(builder, lot);
  openLot(builder, lot);

  const walls = wallTiles(lot.walls);
  const kept = keptInside(lot);
  // A machine centers on the wall behind it, up to half a tile along.
  const keepAround = (spot: TTile): void => [-2, -1, 0, 1, 2].forEach(dx => [0, 1].forEach(dy => kept.add(keyOf({ x: spot.x + dx, y: spot.y + dy }))));
  const spots = findSpots(lot);
  const held = finds.length > 1 ? shuffled(spacedSpots(spots), random).slice(0, finds.length) : [pickOne(spots, random)].filter(isDefined);
  const [spot] = held;

  if (spot && finds.length > 0) {
    for (const [index, place] of held.entries()) {
      placeLandmark(builder, finds[index]!, place, ring, random, stock);
      keepAround(place);
    }
  }
  else if (spot && random() < FINDS.stand) {
    hangStand(builder, { x: spot.x, y: spot.y - 1 }, ring, random, stock);
    keepAround(spot);
  }
  else if (spot && ring >= FINDS.boxRing && random() < FINDS.box && hasBox(stock)) {
    builder.box(spot);
    keepAround(spot);
  }

  const tiles = tilesOf(lot.cells).filter(tile => !walls.has(keyOf(tile)));
  const ground = new Set(tiles.map(keyOf));
  const doorsteps = openingsOf(lot).flatMap(opening => columnsOf(opening).flatMap(x => [-1, 1].map(dy => ({ x, y: opening.row + dy })))).filter(tile => ground.has(keyOf(tile)));

  // The openings' own tiles are walls' as far as anything standing inside goes.
  dressLot(builder, inside, { lot, tiles, kept, ways: [...lot.spawns, ...doorsteps, ...held] }, random);

  return builder.build();
}
