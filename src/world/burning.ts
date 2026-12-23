import type { TFire } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { FragmentBuilder } from "./builder";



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
 * Finds a car as it looks once it has burned out.
 *
 * @param car The car's prop, such as `car-pickup-0`
 * @returns The burned one's, or `null` for a car that doesn't burn, such as an armored one
 */
export function burntCar(car: string): string | null {
  const [, name, turns] = /^car-(pickup|sports|truck)-([01])$/.exec(car) ?? [];

  return name && turns ? `car-${name}-burnt-${turns}` : null;
}

/**
 * Finds where a car standing by its base's corner burns: at its hood, its smoke hanging off to a side.
 *
 * @param builder The fragment, for the car's size
 * @param car The burned car's prop
 * @param left Its base's left edge, in tiles
 * @param top Its base's top edge
 * @param side Which side its smoke hangs, -1 for left and 1 for right
 * @returns The fire
 */
export function carFire(builder: FragmentBuilder, car: string, left: number, top: number, side: -1 | 1): TFire {
  const { width, depth } = builder.baseOf(car);
  const across = car.endsWith("-1");
  const at = across
    ? { x: left + HOOD.across.in, y: top + depth / 2, up: HOOD.across.up }
    : { x: left + width / 2, y: top + depth - HOOD.down.in, up: HOOD.down.up };

  return { ...at, smoke: { x: side * SMOKE.aside, y: -SMOKE.up } };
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
      const near = { x: Math.min(Math.max(fire.x, x), x + 1), y: Math.min(Math.max(fire.y, y), y + 1) };

      if (Math.hypot(near.x - fire.x, near.y - fire.y) < REACH) {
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
