import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "../content/perks";
import type { TGrid, TParsedMap, TTile } from "./grid";
import type { TScore } from "./scoring";
import type { TOffer, TPlacedStation } from "./stations";
import type { TTrap } from "./traps";
import type { TBox, TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { isSolid } from "./grid";
import { boxMiddle, closest, distance, inBox } from "./vec";



/**
 * A paid barricade that closes off part of the map until it's opened.
 */
export interface TDoor {
  readonly id: number;
  /** What it opens onto, for the prompt, such as "the market" */
  readonly name: string;
  readonly cost: number;
  readonly tiles: readonly TTile[];
}

/**
 * A boarded gap in a wall, over a low sill: zombies tear the boards off and climb over the sill,
 * and the player rebuilds the boards. The player can never get past it.
 */
/**
 * The most boards a window holds, and so the counts its baked looks cover, from none up.
 */
export const MAX_BOARDS = 5;

/**
 * How long each size of window running toward the camera is baked, in tiles: the game picks the
 * one that fills its gap, never stretching it. The short one fills a gap a container just south of
 * it half hides; the long one a whole gap, up to the wall above.
 */
export const ALONG_WINDOW_LENGTHS = { short: 2.7, long: 5.1 } as const;

export interface TWindow {
  readonly id: number;
  /** How many boards it holds when whole */
  readonly boards: number;
  readonly tiles: readonly TTile[];
}

/**
 * A prop that blocks with its own base rather than whole tiles.
 */
export interface TBlocker {
  /** The map object it is, or for an explosive barrel its index */
  readonly id: number;
  /** The prop's name, such as `cone` */
  readonly prop: string;
  /** Its base, which walkers can't step into */
  readonly box: TBox;
  /** Its body as drawn, over its base, which bullets strike */
  readonly body: TBox;
  /** Whether bullets fly over it */
  readonly low: boolean;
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
  /**
   * Tiles those bases only partly cover, by index: solid for zombies and bullets, but open to the
   * player, whom the bases stop instead, so nothing blocks where nothing is drawn.
   */
  readonly margins: ReadonlySet<number>;
  readonly stations: readonly TPlacedStation[];
  readonly doors: readonly TDoor[];
  readonly windows: readonly TWindow[];
  /** Perk machines: where each stands and the perk it sells */
  readonly perks: readonly { readonly tile: TTile; readonly perk: TPerkId }[];
  /** Spots the mystery box can stand on; it starts on the first */
  readonly boxes: readonly TTile[];
  readonly traps: readonly TTrap[];
  /** Where explosive barrels stand */
  readonly barrels: readonly TTile[];
}

/**
 * What changes in a level during a run: the doors opened and the boards left on each window.
 */
export interface TLevelState {
  readonly open: ReadonlySet<number>;
  readonly boards: ReadonlyMap<number, number>;
  /** The explosive barrels still standing, by their index in the level's list */
  readonly barrels: ReadonlySet<number>;
}

/**
 * Who a grid is for, since each passes through different things:
 * - `player`: blocked by walls, closed doors and every window;
 * - `zombie`: moving, blocked by walls, closed doors and windows with boards left;
 * - `path`: zombie pathing, blocked by walls and closed doors only, so routes lead through windows;
 * - `bullet`: blocked by walls and closed doors; bullets fly over boards.
 */
export type TMover = "player" | "zombie" | "path" | "bullet";

/**
 * Starts a level with every door closed and every window fully boarded.
 *
 * @param level The level
 * @returns The state
 */
export function createLevelState(level: TLevel): TLevelState {
  return { open: new Set(), boards: new Map(level.windows.map(window => [window.id, window.boards])), barrels: new Set(level.barrels.keys()) };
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
 * Builds the grid one kind of mover sees: the level's walls, plus whatever else stops it now.
 *
 * @param level The level
 * @param state The level state
 * @param mover Who the grid is for
 * @returns The grid
 */
export function moverGrid(level: TLevel, state: TLevelState, mover: TMover): TGrid {
  const solid = [...level.grid.solid];

  if (mover === "bullet") {
    for (const index of level.low) {
      solid[index] = false;
    }
  }

  if (mover === "player") {
    for (const index of level.margins) {
      solid[index] = false;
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

  for (const window of level.windows) {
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
 * Finds every open tile connected to a tile, without crossing anything solid.
 *
 * @param grid The grid
 * @param start The first tile
 * @returns The tiles' indices, or none when the start is solid
 */
export function regionOf(grid: TGrid, start: TTile): Set<number> {
  const region = new Set<number>();

  if (isSolid(grid, start.x, start.y)) {
    return region;
  }

  const queue = [start.y * grid.width + start.x];

  region.add(queue[0] ?? 0);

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

  return region;
}

/**
 * Checks whether a window opens onto a region: one of its tiles borders it.
 *
 * @param grid The grid
 * @param window The window
 * @param region The region's tile indices
 * @returns Whether it borders the region
 */
function windowBorders(grid: TGrid, window: TWindow, region: ReadonlySet<number>): boolean {
  return window.tiles.some(tile => SIDES.some(([dx, dy]) => region.has((tile.y + dy) * grid.width + tile.x + dx)));
}

/**
 * Lists the spawns that send zombies at the player: those inside the area the player can walk,
 * and those in a pocket with a window straight into it. Spawns farther away, or behind closed
 * doors, stay quiet until doors open.
 *
 * @param level The level
 * @param state The level state
 * @param player The player's tile
 * @returns The active spawn tiles
 */
export function activeSpawns(level: TLevel, state: TLevelState, player: TTile): TTile[] {
  const grid = moverGrid(level, state, "player");
  const playerArea = regionOf(grid, player);
  const feeding = level.windows.filter(window => windowBorders(grid, window, playerArea));

  return level.enemySpawns.filter((spawn) => {
    if (playerArea.has(spawn.y * grid.width + spawn.x)) {
      return true;
    }

    const pocket = regionOf(grid, spawn);

    return feeding.some(window => windowBorders(grid, window, pocket));
  });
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
  const window = coveringTile(level.windows, next);

  return isDefined(window) && boardsLeft(state, window) > 0 ? window : null;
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
    label: door.name ? `Open ${door.name}` : "Clear the barricade",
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

  return { action: "rebuild", label: "Nail a board back on", price, scoreGate: 0, blocked, hold: true };
}

/**
 * Finds where across something standing on a tile goes: centered on the wall behind it, or on its
 * own tile, such as a trap terminal kept right beside its wires.
 *
 * @param level The level
 * @param tile The tile it stands on
 * @param centered Whether it centers on the wall behind
 * @returns The middle, across, in tiles
 */
export function standMiddle(level: Pick<TLevel, "grid" | "low">, tile: TTile, centered: boolean): number {
  return centered ? backingMiddle(level, { x: tile.x, y: tile.y - 1 }) : tile.x + 0.5;
}

/**
 * Finds where across something standing against a wall goes, so it sits centered on the wall: the
 * middle of the run of solid tiles along the wall's row, leaving out low props. It moves at most
 * half a tile from the spot's own middle, so against a long wall it's only nudged toward the middle.
 *
 * @param level The level
 * @param wall The wall tile directly behind the spot
 * @returns The middle, across, in tiles: a tile's own middle is its x plus a half
 */
export function backingMiddle(level: Pick<TLevel, "grid" | "low">, wall: TTile): number {
  const { grid, low } = level;
  const own = wall.x + 0.5;
  const solid = (x: number): boolean => x >= 0 && x < grid.width && isSolid(grid, x, wall.y) && !low.has(wall.y * grid.width + x);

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

/**
 * Stands every barrel up again, such as at the start of a round.
 *
 * @param level The level
 * @param state The level state
 * @returns The new state
 */
export function restoreBarrels(level: TLevel, state: TLevelState): TLevelState {
  return { ...state, barrels: new Set(level.barrels.keys()) };
}
