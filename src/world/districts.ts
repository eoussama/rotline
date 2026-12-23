import type { TBarrelId } from "../content/barrels";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";

import type { TWallColor } from "./builder";

import { valueNoise } from "../core/noise";
import { pickOne } from "../core/random";
import { diceFor } from "../core/seed";



/**
 * The kinds of neighborhood the town grows through, which set how its streets run and what's left
 * in them: a downtown of open squares and loops, roadworks, a wreck-strewn strip, slums and
 * industrial yards of closed-off alleys.
 */
export type TDistrict = "downtown" | "roadworks" | "wreck" | "slum" | "industrial";

/**
 * What's been left on a crossing's roads.
 */
export type TTheme = "quiet" | "parking" | "roadwork" | "wreck" | "camp" | "industry";

/**
 * What an open square between the streets is used for.
 */
export type TPlazaKind = "parking" | "square" | "depot" | "camp" | "yard" | "park";

/**
 * What a block of buildings is built of: shops and offices, houses, or factories.
 */
export type TBuildingKind = "shops" | "houses" | "factories";

/**
 * What a lot may keep inside, beside its zombies.
 */
export type TInside = "storage" | "camp" | "junk" | "bare";

/**
 * How a district grows.
 */
export interface TDistrictStyle {
  /** How likely a street inside a quarter of four crossings runs free, with no barricade */
  readonly free: number;
  /** How likely a street a block could take over is closed into its lot */
  readonly closed: number;
  /** How likely a quarter whose crossings all join keeps an open square in its middle */
  readonly plaza: number;
  /** What its squares are used for */
  readonly plazas: readonly TPlazaKind[];
  /** What's left on its roads, the more likely the heavier */
  readonly themes: Readonly<Partial<Record<TTheme, number>>>;
  /** What its lots keep inside */
  readonly insides: readonly TInside[];
  /** How likely a lot's containers are green rather than red */
  readonly green: number;
  /** How likely a lot is fenced along its long sides rather than walled with containers */
  readonly fenced: number;
  /** How likely a block of a single row of cells is built up with buildings rather than a lot */
  readonly built: number;
  /** What its buildings are, the more likely the heavier */
  readonly buildings: Readonly<Partial<Record<TBuildingKind, number>>>;
  /** What's in the barrels standing about it, the more likely the heavier */
  readonly barrels: Readonly<Partial<Record<TBarrelId, number>>>;
  /** How likely a tree is in leaf rather than bare and dead */
  readonly leafy: number;
  /** How likely a lot has a second way in, and each way in is left open, with no barricade */
  readonly ways: { readonly second: number; readonly open: number };
}

/**
 * Every district's style: open ones keep their streets free and their squares open, closed ones
 * take their streets into their lots, leaving alleys with one way through.
 */
export const DISTRICTS: Readonly<Record<TDistrict, TDistrictStyle>> = {
  downtown: { free: 0.75, closed: 0.4, plaza: 0.75, plazas: ["park", "park", "square", "parking"], themes: { quiet: 2, parking: 3 }, insides: ["storage", "bare", "junk"], green: 0.7, fenced: 0.1, built: 0.45, buildings: { shops: 4, houses: 1 }, barrels: { explosive: 4, fuel: 2, sticky: 1, frost: 1 }, leafy: 0.85, ways: { second: 0.5, open: 0.35 } },
  roadworks: { free: 0.45, closed: 0.6, plaza: 0.5, plazas: ["depot", "depot", "parking"], themes: { roadwork: 4, quiet: 1 }, insides: ["junk", "storage", "bare"], green: 0.5, fenced: 0.45, built: 0.3, buildings: { shops: 1, factories: 1, houses: 1 }, barrels: { sticky: 4, explosive: 3, fuel: 3 }, leafy: 0.5, ways: { second: 0.4, open: 0.3 } },
  wreck: { free: 0.4, closed: 0.65, plaza: 0.4, plazas: ["parking", "camp", "park"], themes: { wreck: 4, parking: 1 }, insides: ["junk", "camp", "bare"], green: 0.4, fenced: 0.3, built: 0.35, buildings: { houses: 3, shops: 1 }, barrels: { explosive: 4, fuel: 4, acid: 1, frost: 1 }, leafy: 0.3, ways: { second: 0.4, open: 0.35 } },
  slum: { free: 0.1, closed: 0.85, plaza: 0.3, plazas: ["camp", "park"], themes: { camp: 3, quiet: 1, wreck: 1 }, insides: ["camp", "camp", "junk"], green: 0.3, fenced: 0.55, built: 0.4, buildings: { houses: 1 }, barrels: { fuel: 3, explosive: 3, sticky: 2, acid: 2 }, leafy: 0.2, ways: { second: 0.3, open: 0.25 } },
  industrial: { free: 0.05, closed: 0.95, plaza: 0.35, plazas: ["yard"], themes: { industry: 4, quiet: 1 }, insides: ["storage", "storage", "junk"], green: 0.5, fenced: 0.05, built: 0.45, buildings: { factories: 1 }, barrels: { acid: 4, explosive: 3, frost: 2, sticky: 2, fuel: 2 }, leafy: 0.3, ways: { second: 0.35, open: 0.2 } },
};

/**
 * Tells the district noise apart from other dice.
 */
const OPEN_SALT = 21;
const GRIT_SALT = 22;
const JITTER_SALT = 23;

/**
 * How many quarters across one patch of the district noise spans: districts are a few quarters wide.
 */
const DISTRICT_SCALE = 2.2;

/**
 * How much a quarter's own roll shifts the noise, so districts' borders fray rather than run smooth.
 */
const JITTER = 0.16;

/**
 * Gets a quarter's district from two smooth noises: how open the town is there, and how rough.
 * Neighboring quarters mostly share a district, and districts shade into each other across their
 * borders: open downtown gives way to roadworks or wrecks before slums and yards.
 *
 * @param seed The run's seed
 * @param quarter The quarter: four crossings, two across and two down
 * @returns Its district
 */
export function districtOf(seed: number, quarter: TTile): TDistrict {
  const jitter = diceFor(seed, JITTER_SALT, quarter.x, quarter.y);
  const at = (salt: number): number => valueNoise(seed, salt, quarter.x / DISTRICT_SCALE, quarter.y / DISTRICT_SCALE) + (jitter() - 0.5) * JITTER;
  const open = at(OPEN_SALT);
  const grit = at(GRIT_SALT);

  if (open > 0.6) {
    return "downtown";
  }

  if (open < 0.42) {
    return grit > 0.5 ? "industrial" : "slum";
  }

  return grit > 0.5 ? "roadworks" : "wreck";
}

/**
 * Picks one of several things by weight, the heavier more often.
 *
 * @param weights Each thing's weight
 * @param roll A roll from 0 to 1
 * @returns The thing picked
 */
export function byWeight<T extends string>(weights: Readonly<Partial<Record<T, number>>>, roll: number): T {
  const entries = Object.entries(weights) as [T, number][];
  let left = roll * entries.reduce((total, [, weight]) => total + weight, 0);

  for (const [item, weight] of entries) {
    left -= weight;

    if (left < 0) {
      return item;
    }
  }

  return entries[0]![0];
}

/**
 * The trees that grow in the town: in leaf, some in autumn colors, and bare and dead.
 */
export const TREES = {
  leafy: ["tree-a", "tree-b", "tree-c", "tree-d", "tree-e", "tree-autumn-a", "tree-autumn-b", "tree-autumn-c", "pine-a", "pine-b"],
  bare: ["tree-bare-a", "tree-bare-b", "tree-bare-c", "tree-bare-d", "tree-bare-e", "birch-bare-a", "birch-bare-b", "birch-bare-c"],
} as const;

/**
 * Picks a tree by its district: in leaf or bare by how green the district has stayed.
 *
 * @param style The district's style
 * @param random The dice
 * @returns The tree's prop
 */
export function treeFor(style: TDistrictStyle, random: TRandom): string {
  return pickOne(random() < style.leafy ? TREES.leafy : TREES.bare, random) ?? "tree-bare-a";
}

/**
 * Picks a lot's container color by its district.
 *
 * @param style The district's style
 * @param roll A roll from 0 to 1
 * @returns The color
 */
export function wallColor(style: TDistrictStyle, roll: number): TWallColor {
  return roll < style.green ? "green" : "red";
}
