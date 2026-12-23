import type { TBarrelId } from "../content/barrels";
import type { TRandom } from "../core/random";
import type { TWall } from "./builder";
import type { TClimate } from "./land";

import { pickOne } from "../core/random";



/**
 * The kinds of neighborhood the town grows through, which set how its streets run and what's left
 * in them: a downtown of shops and open squares, leafy streets of houses, parkland, roadworks, a
 * wreck-strewn strip, slums, industrial yards of closed-off alleys, and docks by the sea.
 */
export type TDistrict = "downtown" | "suburb" | "park" | "roadworks" | "wreck" | "slum" | "industrial" | "docks";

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
 * What a lot is used for: storage, a camp, a scrapheap, parked cars, a garden, freight waiting to be
 * moved, or nothing.
 */
export type TInside = "storage" | "camp" | "junk" | "carPark" | "garden" | "freight" | "bare";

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
  /** What its lots are used for */
  readonly insides: readonly TInside[];
  /** What its lots are walled with, the more likely the heavier */
  readonly walls: Readonly<Partial<Record<TWall, number>>>;
  /** How likely a lot is fenced along its long sides rather than walled with containers */
  readonly fenced: number;
  /** How likely a block of a single row of cells is built up with buildings rather than a lot */
  readonly built: number;
  /** How likely such a block is left to trees instead */
  readonly wooded: number;
  /** What its buildings are, the more likely the heavier */
  readonly buildings: Readonly<Partial<Record<TBuildingKind, number>>>;
  /** How likely a wreck or a heap in it is on fire */
  readonly burning: number;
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
  downtown: { free: 0.75, closed: 0.4, plaza: 0.75, plazas: ["park", "square", "square", "parking"], themes: { quiet: 2, parking: 3 }, insides: ["storage", "carPark", "garden", "bare"], walls: { green: 5, red: 2, blue: 2, hedge: 1 }, fenced: 0.1, built: 0.5, wooded: 0.05, buildings: { shops: 1 }, burning: 0.22, barrels: { explosive: 4, fuel: 2, sticky: 1, frost: 1 }, leafy: 0.85, ways: { second: 0.5, open: 0.35 } },
  suburb: { free: 0.45, closed: 0.5, plaza: 0.7, plazas: ["park", "park", "parking"], themes: { quiet: 4, parking: 2 }, insides: ["garden", "garden", "garden", "carPark"], walls: { hedge: 5, green: 1 }, fenced: 0.2, built: 0.5, wooded: 0.15, buildings: { houses: 1 }, burning: 0.12, barrels: { explosive: 3, fuel: 2, sticky: 1 }, leafy: 0.9, ways: { second: 0.45, open: 0.4 } },
  park: { free: 0.8, closed: 0.3, plaza: 1, plazas: ["park"], themes: { quiet: 1 }, insides: ["garden"], walls: { hedge: 1 }, fenced: 0, built: 0.1, wooded: 0.6, buildings: { houses: 1 }, burning: 0.06, barrels: { explosive: 2, sticky: 1 }, leafy: 0.95, ways: { second: 0.5, open: 0.5 } },
  roadworks: { free: 0.45, closed: 0.6, plaza: 0.5, plazas: ["depot", "depot", "parking"], themes: { roadwork: 4, quiet: 1 }, insides: ["junk", "storage", "freight"], walls: { green: 1, red: 1, ochre: 2 }, fenced: 0.45, built: 0.3, wooded: 0.05, buildings: { shops: 1, factories: 1, houses: 1 }, burning: 0.2, barrels: { sticky: 4, explosive: 3, fuel: 3 }, leafy: 0.5, ways: { second: 0.4, open: 0.3 } },
  wreck: { free: 0.4, closed: 0.65, plaza: 0.4, plazas: ["parking", "camp", "park"], themes: { wreck: 4, parking: 1 }, insides: ["carPark", "junk", "camp"], walls: { green: 2, red: 3, ochre: 1 }, fenced: 0.3, built: 0.35, wooded: 0.1, buildings: { houses: 3, shops: 1 }, burning: 0.6, barrels: { explosive: 4, fuel: 4, acid: 1, frost: 1 }, leafy: 0.3, ways: { second: 0.4, open: 0.35 } },
  slum: { free: 0.1, closed: 0.85, plaza: 0.3, plazas: ["camp", "park"], themes: { camp: 3, quiet: 1, wreck: 1 }, insides: ["camp", "camp", "junk"], walls: { green: 1, red: 2, ochre: 1 }, fenced: 0.55, built: 0.4, wooded: 0.1, buildings: { houses: 1 }, burning: 0.45, barrels: { fuel: 3, explosive: 3, sticky: 2, acid: 2 }, leafy: 0.2, ways: { second: 0.3, open: 0.25 } },
  industrial: { free: 0.05, closed: 0.95, plaza: 0.35, plazas: ["yard"], themes: { industry: 4, quiet: 1 }, insides: ["storage", "freight", "junk"], walls: { green: 1, red: 1, blue: 1, ochre: 1 }, fenced: 0.05, built: 0.45, wooded: 0, buildings: { factories: 1 }, burning: 0.35, barrels: { acid: 4, explosive: 3, frost: 2, sticky: 2, fuel: 2 }, leafy: 0.3, ways: { second: 0.35, open: 0.2 } },
  docks: { free: 0.3, closed: 0.6, plaza: 0.6, plazas: ["yard", "yard", "depot"], themes: { industry: 3, quiet: 1 }, insides: ["freight", "freight", "storage"], walls: { blue: 4, red: 2, ochre: 2 }, fenced: 0.1, built: 0.3, wooded: 0, buildings: { factories: 1 }, burning: 0.25, barrels: { frost: 4, sticky: 3, explosive: 3, fuel: 2, acid: 1 }, leafy: 0.15, ways: { second: 0.45, open: 0.3 } },
};

/**
 * How near the sea a place is dockland, in cells, and how busy or green it is where one kind of
 * district gives way to another.
 */
const LINES = { docks: 4, downtown: 0.74, middling: 0.46, suburb: 0.5, wreck: 0.34, park: 0.55, slum: 0.36 } as const;

/**
 * How far a place's own roll shifts it, in busyness and green, and in cells from the sea: near a
 * line, places fall on either side of it, so districts mix there instead of meeting at an edge.
 */
const BLUR = { climate: 0.12, sea: 2 } as const;

/**
 * Gets a place's district from what it's like there: docks by the sea; where it's busy, downtown;
 * then houses where it's green, wrecks and roadworks where it isn't; and where it's quiet, parks, slums
 * and factories, the greener first. Since what a place is like changes smoothly, each district lies
 * beside the ones most like it.
 *
 * @param climate How busy and how green it is
 * @param inland How far from the sea it is, in cells
 * @param random The place's dice
 * @returns Its district
 */
export function districtOf(climate: TClimate, inland: number, random: TRandom): TDistrict {
  const blurred = (value: number, blur: number): number => value + (random() - 0.5) * blur;
  const busy = blurred(climate.busy, BLUR.climate);
  const green = blurred(climate.green, BLUR.climate);

  if (blurred(inland, BLUR.sea) < LINES.docks) {
    return "docks";
  }

  if (busy > LINES.downtown) {
    return "downtown";
  }

  if (busy > LINES.middling) {
    return green > LINES.suburb ? "suburb" : green > LINES.wreck ? "wreck" : "roadworks";
  }

  return green > LINES.park ? "park" : green > LINES.slum ? "slum" : "industrial";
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
