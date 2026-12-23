import type { TTile } from "../core/grid";
import type { TBlock, TNode, TWay } from "./lattice";

import { valueNoise } from "../core/noise";
import { diceFor } from "../core/seed";
import { insideWorld, keyOf, WAYS } from "./lattice";



/**
 * A point of the town, in cells from the start's crossing.
 */
export type TSpot = TTile;

/**
 * What a place is like, each from 0 to 1: how busy, from quiet outskirts to a packed center, and
 * how green, from bare industrial ground to parkland.
 */
export interface TClimate {
  readonly busy: number;
  readonly green: number;
}

/**
 * Tells dice for the lay of the land apart from dice for anything else.
 */
const SALTS = { busy: 41, green: 42, warpAcross: 43, warpDown: 44, coast: 45, shoreline: 46 } as const;

/**
 * How far across one patch of busy or green ground spans, in cells.
 */
const PATCH = 11;

/**
 * How far places are nudged before the noise is read, in cells, and how far across one nudge
 * spans: patches bend and fray instead of following the noise's own grid.
 */
const WARP = { reach: 5, span: 8 } as const;

/**
 * How much the noise is spread out from its middle, where most of it lies, so every kind of place
 * comes up.
 */
const CONTRAST = 1.75;

/**
 * How much busier the town is at the start, and how far out that fades, in cells.
 */
const CENTER = { busier: 0.2, reach: 11 } as const;

/**
 * How much of its green the ground loses by the sea, to docks and what serves them, and how far
 * inland that fades, in cells.
 */
const SEASIDE = { barer: 0.4, reach: 7 } as const;

/**
 * Where the sea begins, in cells from the start: one coast a walk away, whichever way the seed has
 * it, and the far ends of the world; and how far in or out the shoreline wanders, and how far along
 * it one bay spans.
 */
const SEA = { nearest: 9, farthest: 13, across: 27, down: 28, wander: 2.5, bay: 7 } as const;

/**
 * Keeps a number from 0 to 1.
 *
 * @param value The number
 * @returns The number, no lower than 0 and no higher than 1
 */
function unit(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/**
 * Smooth noise in two sizes, large patches with smaller ones in them.
 *
 * @param seed The run's seed
 * @param salt Tells this noise apart from others
 * @param x Across, in patches
 * @param y Down, in patches
 * @returns The value, from 0 to 1
 */
function layeredNoise(seed: number, salt: number, x: number, y: number): number {
  return (valueNoise(seed, salt, x, y) * 2 + valueNoise(seed, salt, x * 2 + 31.7, y * 2 - 17.3)) / 3;
}

/**
 * Gets where a crossing sits, in cells from the start's.
 *
 * @param node The crossing
 * @returns The spot
 */
export function spotOf(node: TNode): TSpot {
  return { x: node.x * 3, y: node.y * 2 };
}

/**
 * Gets the middle of a block's own two cells, in cells from the start's crossing.
 *
 * @param block The block
 * @returns The spot
 */
export function middleOf(block: TBlock): TSpot {
  return { x: block.x * 3 + 1.5, y: block.y * 2 + 1 };
}

/**
 * The lay of a seed's land, worked out from the seed and the place alone: how busy and how green
 * each place is, both changing smoothly from one to the next, so neighborhoods run into each other,
 * and where the land ends in the sea, on a coast a walk from the start and all round the far edges
 * of the world.
 */
export class Land {
  readonly #seed: number;
  /** Which way the near coast lies, and how far, in cells */
  readonly #coast: { readonly across: number; readonly down: number; readonly far: number };
  readonly #dry = new Map<string, boolean>();

  /**
   * Lays out a seed's land.
   *
   * @param seed The run's seed
   */
  constructor(seed: number) {
    const random = diceFor(seed, SALTS.coast);
    const angle = random() * Math.PI * 2;

    this.#seed = seed;
    this.#coast = { across: Math.cos(angle), down: Math.sin(angle), far: SEA.nearest + (SEA.farthest - SEA.nearest) * random() };
  }

  /**
   * Gets how far inland a place is, in cells: below 0, it's out at sea.
   *
   * @param spot The place
   * @returns How far
   */
  inland(spot: TSpot): number {
    const { across, down, far } = this.#coast;
    const wander = (valueNoise(this.#seed, SALTS.shoreline, spot.x / SEA.bay, spot.y / SEA.bay) - 0.5) * 2 * SEA.wander;

    return Math.min(far - (spot.x * across + spot.y * down), SEA.across - Math.abs(spot.x), SEA.down - Math.abs(spot.y)) + wander;
  }

  /**
   * Gets what a place is like.
   *
   * @param spot The place
   * @returns How busy and how green it is
   */
  climate(spot: TSpot): TClimate {
    const nudge = (salt: number): number => (valueNoise(this.#seed, salt, spot.x / WARP.span, spot.y / WARP.span) - 0.5) * 2 * WARP.reach;
    const x = (spot.x + nudge(SALTS.warpAcross)) / PATCH;
    const y = (spot.y + nudge(SALTS.warpDown)) / PATCH;
    const spread = (salt: number): number => (layeredNoise(this.#seed, salt, x, y) - 0.5) * CONTRAST + 0.5;
    const central = unit(1 - Math.hypot(spot.x, spot.y) / CENTER.reach);
    const seaside = unit(1 - this.inland(spot) / SEASIDE.reach);

    return { busy: unit(spread(SALTS.busy) + central * CENTER.busier), green: unit(spread(SALTS.green) - seaside * SEASIDE.barer) };
  }

  /**
   * Checks whether a crossing is on land the town reaches: not out at sea, with a crossing nearer
   * the start beside it on land too, so the town is always one piece.
   *
   * @param node The crossing
   * @returns Whether it is
   */
  holds(node: TNode): boolean {
    const key = keyOf(node);
    let dry = this.#dry.get(key);

    if (dry === undefined) {
      dry = (node.x === 0 && node.y === 0) || (insideWorld(node) && this.inland(spotOf(node)) > 0 && this.homeward(node).length > 0);
      this.#dry.set(key, dry);
    }

    return dry;
  }

  /**
   * Lists the ways from a crossing to one nearer the start that's on land: toward the start's
   * column, and toward its row.
   *
   * @param node The crossing
   * @returns The ways, none for the start itself
   */
  homeward(node: TNode): TWay[] {
    const ways: TWay[] = [];

    if (node.x !== 0) {
      ways.push(node.x > 0 ? "west" : "east");
    }

    if (node.y !== 0) {
      ways.push(node.y > 0 ? "north" : "south");
    }

    return ways.filter(way => this.holds({ x: node.x + WAYS[way].x, y: node.y + WAYS[way].y }));
  }

  /**
   * Checks whether a block is on land: a street runs along its top or its bottom, between two
   * crossings on land, for whatever stands on it to face.
   *
   * @param block The block
   * @returns Whether it is
   */
  holdsBlock(block: TBlock): boolean {
    return [0, 1].some(down => [0, 1].every(across => this.holds({ x: block.x + across, y: block.y + down })));
  }
}
