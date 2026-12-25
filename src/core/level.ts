import type { TNullable } from "@eoussama/core";
import type { TBarrelId } from "../content/barrels";
import type { TPerkId } from "../content/perks";
import type { TGrid, TParsedMap, TTile } from "./grid";
import type { TTileRect } from "./props";
import type { TScore } from "./scoring";
import type { TOffer, TPlacedStation } from "./stations";
import type { TTrap } from "./traps";
import type { TBox, TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { isSolid } from "./grid";
import { boxMiddle, closest, distance, inBox } from "./vec";
import { t } from "./words";



/**
 * A paid barricade that closes off part of the map until it's opened.
 */
export interface TDoor {
  readonly id: number;
  /** What it opens onto, for the prompt, such as "the market" */
  readonly name: string;
  readonly cost: number;
  readonly tiles: readonly TTile[];
  /** The crossings of the town it joins, which the town grows around once it's open */
  readonly opens?: readonly TTile[];
}

/**
 * The most boards a window holds, and so the counts its baked looks cover, from none up.
 */
export const MAX_BOARDS = 5;

/**
 * How many tiles of its wall or barricade a window takes.
 */
export const WINDOW_TILES = 2;

/**
 * A boarded gap in a wall or a barricade, over a low sill: zombies tear the boards off and climb
 * over the sill, and the player rebuilds the boards. The player can never get past it.
 */
export interface TWindow {
  readonly id: number;
  /** How many boards it holds when whole */
  readonly boards: number;
  readonly tiles: readonly TTile[];
  /** The door whose barricade it stands in, which takes it along when it's cleared away */
  readonly door?: number;
}

/**
 * A prop that blocks with its own base rather than whole tiles.
 */
export interface TBlocker {
  /** The map object it is, or for a barrel that bursts its index */
  readonly id: number;
  /** The prop's name, such as `cone` */
  readonly prop: string;
  /** Its base, which walkers can't step into */
  readonly box: TBox;
  /** Its body over its base, no higher than shots fly, which bullets strike */
  readonly body: TBox;
  /** Whether bullets fly over it */
  readonly low: boolean;
}

/**
 * Where a barrel that bursts stands, and what's in it.
 */
export interface TBarrelSpot extends TTile {
  readonly kind: TBarrelId;
}

/**
 * A playable map: its walls and marked tiles, stations, doors and windows.
 */
export interface TLevel extends TParsedMap {
  /**
   * For each tile, how far down the map the front of whatever stands on it reaches, in tiles: the
   * bottom of a wall tile, or the front edge of a prop's base. Things hung on walls draw in front
   * of it. 0 where nothing stands.
   */
  readonly wallFront: readonly number[];
  /** Tiles walled only by low props, such as traffic cones, by index: bullets fly over them */
  readonly low: ReadonlySet<number>;
  /**
   * The ground each tall prop's image is drawn over above its base, in world units: what a
   * container hides behind it. Shots can't cross it, unless fired from behind that same prop.
   */
  readonly covers: readonly TBox[];
  /**
   * Props smaller than a tile, such as traffic cones, which block with their own base rather than
   * a whole tile, in world units. Low ones let bullets over.
   */
  readonly blockers: readonly TBlocker[];
  /** The bases of the bigger solid props, in world units, which the player walks right up to */
  readonly bases: readonly TBox[];
  /** Of those bases, the ones that stop bullets: all but the low props' */
  readonly shields: readonly TBox[];
  /** The props that cast those covers, in the same order, to tell which of them stopped a shot, and to lift one out */
  readonly bulks: readonly TBulk[];
  /** Tiles more than one thing stands on, by index: lifting one of them out doesn't open those */
  readonly shared: ReadonlySet<number>;
  /**
   * Tiles those bases only partly cover, by index: solid for zombies, but open to the player and
   * to bullets, which the bases stop instead, so nothing blocks where nothing is drawn.
   */
  readonly margins: ReadonlySet<number>;
  /** Tiles those bases cover most of, though not all, by index: open to the player and to light only, the same way */
  readonly edges: ReadonlySet<number>;
  readonly stations: readonly TPlacedStation[];
  readonly doors: readonly TDoor[];
  readonly windows: readonly TWindow[];
  /** Perk machines: where each stands and the perk it sells */
  readonly perks: readonly { readonly tile: TTile; readonly perk: TPerkId }[];
  /** Spots the mystery box can stand on; it starts on the first */
  readonly boxes: readonly TTile[];
  readonly traps: readonly TTrap[];
  /** Where barrels that burst stand */
  readonly barrels: readonly TBarrelSpot[];
  /** The tiles the town covers so far, right and bottom exclusive: everything past them is solid */
  readonly bounds: TTileRect;
}

/**
 * A bigger prop that stops shots: its base, in world units, every tile it stands on, by index, and those of them it
 * stops shots all over.
 */
export interface TBulk {
  /** The prop's map object */
  readonly id: number;
  readonly boxes: readonly TBox[];
  readonly ground: ReadonlySet<number>;
  readonly tiles: ReadonlySet<number>;
}

/**
 * What changes in a level during a run: the doors opened and the boards left on each window.
 */
export interface TLevelState {
  readonly open: ReadonlySet<number>;
  readonly boards: ReadonlyMap<number, number>;
  /** The barrels still standing, by their index in the level's list */
  readonly barrels: ReadonlySet<number>;
  /** The bigger props lifted off the ground they came on, such as cars driven off, by their index in the level's list */
  readonly lifted: ReadonlySet<number>;
}

/**
 * Who a grid is for, since each passes through different things:
 * - `player`: blocked by walls, closed doors and every window;
 * - `zombie`: moving, blocked by walls, closed doors and windows with boards left;
 * - `path`: zombie pathing, blocked by walls and closed doors only, so routes lead through windows;
 * - `bullet`: blocked by walls and closed doors; bullets fly over boards.
 *
 * Bigger props' bases stop the player and bullets on their own where they only partly cover a tile.
 */
export type TMover = "player" | "zombie" | "path" | "bullet";

/**
 * Starts a level with every door closed and every window fully boarded.
 *
 * @param level The level
 * @returns The state
 */
export function createLevelState(level: TLevel): TLevelState {
  return { open: new Set(), boards: new Map(level.windows.map(window => [window.id, window.boards])), barrels: new Set(level.barrels.keys()), lifted: new Set() };
}

/**
 * Gets how many boards a window has left.
 *
 * @param state The level state
 * @param window The window
 * @returns The boards left
 */
export function boardsLeft(state: TLevelState, window: TWindow): number {
  return state.boards.get(window.id) ?? 0;
}

/**
 * Checks whether a window still stands: one in a barricade's line is cleared away with its door.
 *
 * @param state The level state
 * @param window The window
 * @returns Whether it does
 */
export function isStanding(state: TLevelState, window: TWindow): boolean {
  return !isDefined(window.door) || !state.open.has(window.door);
}

/**
 * Builds the grid one kind of mover sees: the level's walls, plus whatever else stops it now.
 *
 * @param level The level
 * @param state The level state
 * @param mover Who the grid is for
 * @returns The grid
 */
export function moverGrid(level: TLevel, state: TLevelState, mover: TMover): TGrid {
  const solid = level.grid.solid.slice();

  if (mover === "bullet") {
    for (const index of level.low) {
      solid[index] = false;
    }
  }

  if (mover === "player" || mover === "bullet") {
    for (const index of mover === "player" ? [...level.margins, ...level.edges] : level.margins) {
      solid[index] = false;
    }
  }

  for (const bulk of state.lifted) {
    for (const index of level.bulks[bulk]?.ground ?? []) {
      solid[index] &&= level.shared.has(index);
    }
  }

  const block = (tiles: readonly TTile[]): void => {
    for (const tile of tiles) {
      solid[tile.y * level.grid.width + tile.x] = true;
    }
  };

  for (const door of level.doors) {
    if (!state.open.has(door.id)) {
      block(door.tiles);
    }
  }

  for (const window of level.windows.filter(found => isStanding(state, found))) {
    if (mover === "player" || (mover === "zombie" && boardsLeft(state, window) > 0)) {
      block(window.tiles);
    }
  }

  return { ...level.grid, solid };
}

/**
 * Opens a door.
 *
 * @param state The level state
 * @param door The door
 * @returns The new state
 */
export function openDoor(state: TLevelState, door: TDoor): TLevelState {
  return { ...state, open: new Set([...state.open, door.id]) };
}

/**
 * Lifts a bigger prop off the ground it stands on, or puts it back there.
 *
 * @param state The level state
 * @param bulk The prop's index in the level's list
 * @param off Whether it's lifted off
 * @returns The new state
 */
export function liftBulk(state: TLevelState, bulk: number, off: boolean): TLevelState {
  const lifted = new Set(state.lifted);

  if (off) {
    lifted.add(bulk);
  }
  else {
    lifted.delete(bulk);
  }

  return { ...state, lifted };
}

/**
 * Changes how many boards a window has, within none and whole.
 *
 * @param state The level state
 * @param window The window
 * @param change Boards to add, or remove when negative
 * @returns The new state
 */
export function changeBoards(state: TLevelState, window: TWindow, change: number): TLevelState {
  const boards = new Map(state.boards);

  boards.set(window.id, Math.min(Math.max(boardsLeft(state, window) + change, 0), window.boards));

  return { ...state, boards };
}

/**
 * Finds the thing in a list whose tiles include a tile.
 *
 * @param items Doors or windows
 * @param tile The tile
 * @returns The one covering the tile, or `null`
 */
export function coveringTile<T extends { readonly tiles: readonly TTile[] }>(items: readonly T[], tile: TTile): TNullable<T> {
  return items.find(item => item.tiles.some(covered => covered.x === tile.x && covered.y === tile.y)) ?? null;
}

/**
 * The four sides of a tile.
 */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * Finds every open tile connected to a tile, without crossing anything solid, adding them to a
 * region already found, which the flood doesn't go back into.
 *
 * @param grid The grid
 * @param start The first tile's index
 * @param region The region to add to
 */
function flood(grid: TGrid, start: number, region: Set<number>): void {
  const queue = [start];

  region.add(start);

  for (let index = queue.pop(); isDefined(index); index = queue.pop()) {
    const x = index % grid.width;
    const y = (index - x) / grid.width;

    for (const [dx, dy] of SIDES) {
      const next = (y + dy) * grid.width + x + dx;

      if (!isSolid(grid, x + dx, y + dy) && !region.has(next)) {
        region.add(next);
        queue.push(next);
      }
    }
  }
}

/**
 * Finds every open tile connected to a tile, without crossing anything solid.
 *
 * @param grid The grid
 * @param start The first tile
 * @returns The tiles' indices, or none when the start is solid
 */
export function regionOf(grid: TGrid, start: TTile): Set<number> {
  const region = new Set<number>();

  if (!isSolid(grid, start.x, start.y)) {
    flood(grid, start.y * grid.width + start.x, region);
  }

  return region;
}

/**
 * Shuts every window of a grid, boards or not.
 *
 * @param grid The grid
 * @param windows The windows
 * @returns The grid with them all solid
 */
function shutWindows(grid: TGrid, windows: readonly TWindow[]): TGrid {
  const solid = grid.solid.slice();

  for (const tile of windows.flatMap(window => window.tiles)) {
    solid[tile.y * grid.width + tile.x] = true;
  }

  return { ...grid, solid };
}

/**
 * Lists the open tiles beside a window's tiles.
 *
 * @param grid The grid
 * @param window The window
 * @returns The tiles' indices
 */
function besideWindow(grid: TGrid, window: TWindow): number[] {
  return window.tiles.flatMap(tile => SIDES
    .filter(([dx, dy]) => !isSolid(grid, tile.x + dx, tile.y + dy))
    .map(([dx, dy]) => (tile.y + dy) * grid.width + tile.x + dx));
}

/**
 * Sorts the spawns that send zombies at the player: those out in the open the player walks, and
 * those behind windows, in a room with a window straight into it, boarded or broken in. Spawns
 * farther away, or behind closed doors, stay quiet until doors open.
 *
 * @param level The level
 * @param state The level state
 * @param player The player's tile
 * @returns The active spawn tiles, out in the open and behind windows
 */
export function spawnsByReach(level: TLevel, state: TLevelState, player: TTile): { readonly open: TTile[]; readonly behind: TTile[] } {
  // As zombies see it: tiles bases only partly cover, such as along a fence, are walls here, though
  // the player walks them up to the bases.
  const grid = moverGrid(level, state, "zombie");
  const playerArea = regionOf(grid, player);
  const windows = level.windows.filter(window => isStanding(state, window));
  const feeding = windows.filter(window => besideWindow(grid, window).some(index => playerArea.has(index)));
  // The pockets behind those windows: flooded from each window's other sides, once each.
  const pockets = new Set<number>();

  for (const index of feeding.flatMap(window => besideWindow(grid, window))) {
    if (!playerArea.has(index) && !pockets.has(index)) {
      flood(grid, index, pockets);
    }
  }

  // A room zombies broke into the open from is still a room: only what's reached without climbing
  // through any window is out in the open.
  const open = windows.some(window => boardsLeft(state, window) === 0) ? regionOf(shutWindows(grid, windows), player) : playerArea;
  const at = (spawn: TTile): number => spawn.y * grid.width + spawn.x;

  return {
    open: level.enemySpawns.filter(spawn => open.has(at(spawn))),
    behind: level.enemySpawns.filter(spawn => !open.has(at(spawn)) && (playerArea.has(at(spawn)) || pockets.has(at(spawn)))),
  };
}

/**
 * Lists the spawns that send zombies at the player, in the open or behind windows.
 *
 * @param level The level
 * @param state The level state
 * @param player The player's tile
 * @returns The active spawn tiles
 */
export function activeSpawns(level: TLevel, state: TLevelState, player: TTile): TTile[] {
  const { open, behind } = spawnsByReach(level, state, player);

  return level.enemySpawns.filter(spawn => open.includes(spawn) || behind.includes(spawn));
}

/**
 * Finds the closest door or window to a position, if any tile of it is in range.
 *
 * @param items Doors or windows
 * @param distanceTo Measures from a tile to the player
 * @param range How far the player can reach
 * @returns The closest one and its distance, or `null`
 */
export function nearestCovering<T extends { readonly tiles: readonly TTile[] }>(items: readonly T[], distanceTo: (tile: TTile) => number, range: number): TNullable<{ item: T; distance: number }> {
  return closest(items, item => Math.min(...item.tiles.map(distanceTo)), range);
}

/**
 * Each level's windows by the tiles they cover, filed as the level grows: its list of windows only
 * ever gets longer, so only the new ones are filed.
 */
const FILED_WINDOWS = new WeakMap<readonly TWindow[], { filed: number; readonly byTile: Map<number, TWindow> }>();

/**
 * Finds the window covering a tile, without looking at every window.
 *
 * @param level The level
 * @param tile The tile
 * @returns The window, or `null`
 */
export function windowAt(level: TLevel, tile: TTile): TNullable<TWindow> {
  let filed = FILED_WINDOWS.get(level.windows);

  if (!filed) {
    filed = { filed: 0, byTile: new Map() };
    FILED_WINDOWS.set(level.windows, filed);
  }

  if (filed.filed < level.windows.length) {
    for (const window of level.windows.slice(filed.filed)) {
      for (const covered of window.tiles) {
        filed.byTile.set(covered.y * level.grid.width + covered.x, window);
      }
    }

    filed.filed = level.windows.length;
  }

  return filed.byTile.get(tile.y * level.grid.width + tile.x) ?? null;
}

/**
 * Finds the boarded window a zombie is about to step into, if any: the window covering the tile
 * its path leads to next, while boards remain on it.
 *
 * @param level The level
 * @param state The level state
 * @param tile The zombie's tile
 * @param heading The way its path leads, as a direction
 * @param heading.x The heading's x
 * @param heading.y The heading's y
 * @returns The window, or `null`
 */
export function boardedWindowAhead(level: TLevel, state: TLevelState, tile: TTile, heading: { readonly x: number; readonly y: number }): TNullable<TWindow> {
  const next = { x: tile.x + Math.sign(Math.round(heading.x)), y: tile.y + Math.sign(Math.round(heading.y)) };
  const window = windowAt(level, next);

  return isDefined(window) && isStanding(state, window) && boardsLeft(state, window) > 0 ? window : null;
}

/**
 * Gets what a door offers: opening it, for its cost in points.
 *
 * @param door The door
 * @param score The run's score, which pays for it
 * @returns The offer
 */
export function doorOffer(door: TDoor, score: TScore): TOffer {
  return {
    action: "openDoor",
    label: door.name ? t("Open {door}", { door: door.name }) : t("Clear the barricade"),
    price: door.cost,
    scoreGate: 0,
    blocked: score.score < door.cost ? "points" : null,
  };
}

/**
 * Checks whether a window is missing boards.
 *
 * @param state The level state
 * @param window The window
 * @returns Whether any board is torn off
 */
export function isDamaged(state: TLevelState, window: TWindow): boolean {
  return boardsLeft(state, window) < window.boards;
}

/**
 * Gets what a window offers: nailing boards back on while held, each for a price, if any are
 * missing. Not while a zombie is climbing through, since a board would shut it inside the gap.
 *
 * @param state The level state
 * @param window The window
 * @param score The run's score, which pays for each board
 * @param price What one board costs
 * @param occupied Whether a zombie stands in the gap
 * @returns The offer, or `null` when the window is whole
 */
export function windowOffer(state: TLevelState, window: TWindow, score: TScore, price: number, occupied = false): TNullable<TOffer> {
  if (!isDamaged(state, window)) {
    return null;
  }

  const blocked = occupied ? "occupied" : score.score < price ? "points" : null;

  return { action: "rebuild", label: t("Nail a board back on"), price, scoreGate: 0, blocked, hold: true };
}

/**
 * How far along its wall {@link backingMiddle} looks for the wall's ends, in tiles: far enough to
 * center on a container's end, near enough that walls built later farther along never move it.
 */
const BACKING_REACH = 2;

/**
 * Finds where across something standing on a tile goes: centered on the wall behind it, or on its
 * own tile, such as a trap terminal kept right beside its wires.
 *
 * @param level The level
 * @param tile The tile it stands on
 * @param centered Whether it centers on the wall behind
 * @returns The middle, across, in tiles
 */
export function standMiddle(level: Pick<TLevel, "grid" | "low" | "wallFront">, tile: TTile, centered: boolean): number {
  return centered ? backingMiddle(level, { x: tile.x, y: tile.y - 1 }) : tile.x + 0.5;
}

/**
 * Finds where across something standing against a wall goes, so it sits centered on the wall: the
 * middle of the run of solid tiles along the wall's row, leaving out low props and the town's
 * unbuilt edge, looked for no farther than {@link BACKING_REACH} tiles either side. It moves at
 * most half a tile from the spot's own middle, so against a long wall it's only nudged toward the
 * middle. Looking only nearby keeps it the same whatever is built later farther along the row.
 *
 * @param level The level
 * @param wall The wall tile directly behind the spot
 * @returns The middle, across, in tiles: a tile's own middle is its x plus a half
 */
export function backingMiddle(level: Pick<TLevel, "grid" | "low" | "wallFront">, wall: TTile): number {
  const { grid, low, wallFront } = level;
  const own = wall.x + 0.5;
  // Unbuilt tiles are solid too, but nothing stands on them: they have no front.
  const solid = (x: number): boolean => {
    const index = wall.y * grid.width + x;

    return Math.abs(x - wall.x) <= BACKING_REACH && x >= 0 && x < grid.width && isSolid(grid, x, wall.y) && !low.has(index) && (wallFront[index] ?? 0) > 0;
  };

  if (!solid(wall.x)) {
    return own;
  }

  let left = wall.x;
  let right = wall.x;

  while (solid(left - 1)) {
    left--;
  }

  while (solid(right + 1)) {
    right++;
  }

  const middle = (left + right + 1) / 2;

  return own + Math.min(Math.max(middle - own, -0.5), 0.5);
}

/**
 * Lists the columns a one-tile-wide thing covers when centered at a point across: its own column,
 * or the two either side of a tile edge it's centered on.
 *
 * @param middle Its middle, across, in tiles
 * @returns The columns it covers
 */
export function columnsAt(middle: number): number[] {
  return Number.isInteger(middle) ? [middle - 1, middle] : [Math.floor(middle)];
}

/**
 * Checks whether a circle, such as a zombie, overlaps any of a window's tiles.
 *
 * @param grid The map grid
 * @param window The window
 * @param position The circle's center
 * @param radius The circle's radius
 * @returns Whether it stands in the gap
 */
export function inWindow(grid: TGrid, window: TWindow, position: TVec, radius: number): boolean {
  return window.tiles.some((tile) => {
    const left = tile.x * grid.tileSize;
    const top = tile.y * grid.tileSize;
    const nearestX = Math.min(Math.max(position.x, left), left + grid.tileSize);
    const nearestY = Math.min(Math.max(position.y, top), top + grid.tileSize);

    return Math.hypot(position.x - nearestX, position.y - nearestY) < radius;
  });
}

/**
 * Gets the bases of the barrels still standing, which are in everyone's way until they're shot.
 *
 * @param barrels Each barrel's base and body, by its index in the level's list
 * @param state The level state
 * @returns The standing barrels' bases
 */
export function standingBases(barrels: readonly Pick<TBlocker, "box" | "body">[], state: TLevelState): TBox[] {
  return barrels.filter((_, index) => state.barrels.has(index)).map(barrel => barrel.box);
}

/**
 * Finds the standing barrel a point strikes, over the barrel's body as drawn, such as where a
 * bullet flies.
 *
 * @param barrels Each barrel's base and body, by its index in the level's list
 * @param state The level state
 * @param point The point
 * @returns The barrel's index, or `null`
 */
export function barrelAt(barrels: readonly Pick<TBlocker, "box" | "body">[], state: TLevelState, point: TVec): TNullable<number> {
  const index = barrels.findIndex((barrel, at) => state.barrels.has(at) && inBox(point, barrel.body));

  return index === -1 ? null : index;
}

/**
 * Finds the standing barrels whose base's middle is within reach of a point, such as those a blast
 * sets off or a charging brute runs into.
 *
 * @param barrels Each barrel's base and body, by its index in the level's list
 * @param state The level state
 * @param center The point
 * @param reach How far from it still counts
 * @returns Their indices
 */
export function barrelsWithin(barrels: readonly Pick<TBlocker, "box">[], state: TLevelState, center: TVec, reach: number): number[] {
  return barrels.flatMap((barrel, at) => (state.barrels.has(at) && distance(boxMiddle(barrel.box), center) <= reach ? [at] : []));
}

/**
 * Stands one barrel up, such as where the player set it down.
 *
 * @param state The level state
 * @param barrel The barrel's index in the level's list
 * @returns The new state
 */
export function standBarrel(state: TLevelState, barrel: number): TLevelState {
  return { ...state, barrels: new Set([...state.barrels, barrel]) };
}

/**
 * Blows up a barrel: it's gone from the level until barrels stand again.
 *
 * @param state The level state
 * @param barrel The barrel's index in the level's list
 * @returns The new state
 */
export function explodeBarrel(state: TLevelState, barrel: number): TLevelState {
  const barrels = new Set(state.barrels);

  barrels.delete(barrel);

  return { ...state, barrels };
}
