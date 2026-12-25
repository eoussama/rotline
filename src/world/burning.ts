import type { TFire } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { TBox } from "../core/vec";
import type { FragmentBuilder } from "./builder";
import type { TLie } from "./cars";

import { pickOne } from "../core/random";
import { circleTouchesBox } from "../core/vec";



/**
 * How far from its middle a fire's flames reach over the ground, in tiles: nothing else goes there, so
 * no one is ever made to walk through it.
 */
const REACH = 1;

/**
 * How far from a fire its smoke hangs, in tiles: to one side of it and up the screen, where flames
 * drift.
 */
const SMOKE = { aside: 1.5, up: 0.8 } as const;

/**
 * Where a car burns, from its base's nose, and how high up its hood is, in tiles: for one facing down
 * the screen, and one lying across it.
 */
const HOOD = { down: { in: 0.7, up: 0.7 }, across: { in: 0.85, up: 0.6 } } as const;

/**
 * Finds where a car burns, at its hood.
 *
 * @param lies Which way it lies
 * @param base Its base, in tiles
 * @returns The ground its flames burn over, and how far up off it they start, in tiles
 */
export function hoodOf(lies: TLie, base: TBox): TTile & { readonly up: number } {
  const { left, top, right, bottom } = base;

  return lies === "across"
    ? { x: left + HOOD.across.in, y: (top + bottom) / 2, up: HOOD.across.up }
    : { x: (left + right) / 2, y: bottom - HOOD.down.in, up: HOOD.down.up };
}

/**
 * Finds where a car standing by its base's corner burns: at its hood, its smoke hanging off to a side.
 *
 * @param builder The fragment, for the car's size
 * @param car The burned car's prop
 * @param lies Which way it lies
 * @param left Its base's left edge, in tiles
 * @param top Its base's top edge
 * @param side Which side its smoke hangs, -1 for left and 1 for right
 * @returns The fire
 */
export function carFire(builder: FragmentBuilder, car: string, lies: TLie, left: number, top: number, side: -1 | 1): TFire {
  const { width, depth } = builder.baseOf(car);

  return { ...hoodOf(lies, { left, top, right: left + width, bottom: top + depth }), smoke: { x: side * SMOKE.aside, y: -SMOKE.up } };
}

/**
 * Finds where a heap burning in the middle of a tile burns.
 *
 * @param tile The tile
 * @param side Which side its smoke hangs, -1 for left and 1 for right
 * @returns The fire
 */
export function heapFire(tile: TTile, side: -1 | 1): TFire {
  return { x: tile.x + 0.5, y: tile.y + 0.5, up: 0.05, smoke: { x: side * SMOKE.aside, y: -SMOKE.up } };
}

/**
 * Lists the tiles a fire's flames reach.
 *
 * @param fire The fire
 * @returns The tiles
 */
export function fireTiles(fire: TFire): TTile[] {
  const tiles: TTile[] = [];

  for (let y = Math.floor(fire.y - REACH); y <= Math.floor(fire.y + REACH); y++) {
    for (let x = Math.floor(fire.x - REACH); x <= Math.floor(fire.x + REACH); x++) {
      if (circleTouchesBox(fire, REACH, { left: x, top: y, right: x + 1, bottom: y + 1 })) {
        tiles.push({ x, y });
      }
    }
  }

  return tiles;
}

/**
 * Gets the tile in the thick of a fire's smoke.
 *
 * @param fire The fire
 * @returns The tile
 */
export function smokeTile(fire: TFire): TTile {
  return { x: Math.floor(fire.x + fire.smoke.x), y: Math.floor(fire.y + fire.smoke.y) };
}

/**
 * Sets a heap burning on one of several tiles, where there's room for its flames and nothing kept clear
 * in its smoke.
 *
 * @param builder The fragment
 * @param spots The tiles it may go on
 * @param random The dice
 * @param clear Whether a tile is still clear
 * @param keep Keeps a tile clear
 */
export function burnHeap(builder: FragmentBuilder, spots: readonly TTile[], random: TRandom, clear: (x: number, y: number) => boolean, keep: (x: number, y: number) => void): void {
  const fires = spots.flatMap(tile => ([-1, 1] as const).map(side => ({ tile, fire: heapFire(tile, side) })));
  const heap = pickOne(fires.filter(({ fire }) => [...fireTiles(fire), smokeTile(fire)].every(({ x, y }) => clear(x, y))), random);

  if (heap) {
    builder.placeOn("pallet-burnt", heap.tile);
    builder.fire(heap.fire);
    fireTiles(heap.fire).forEach(({ x, y }) => keep(x, y));
  }
}
