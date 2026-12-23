import type { TTile } from "../core/grid";
import type { TTileSpan } from "./builder";
import type { TBarricade, TNode, TStreets, TWay } from "./lattice";

import { pickOne } from "../core/random";
import { diceFor } from "../core/seed";
import { t } from "../core/words";
import { spanTiles } from "./builder";
import { barricadesOf, beside, holdsBarricade, keyOf, runsDown, WAY_LIST } from "./lattice";



/**
 * What the prompt at a barricade calls the road behind it, by the way it leads.
 */
export const ROAD_NAMES: Readonly<Record<TWay, string>> = { north: t("the north road"), south: t("the south road"), east: t("the east road"), west: t("the west road") };

/**
 * Tells dice for barricades apart from dice for anything else at the same coordinates.
 */
const GATE_SALT = 7;

/**
 * How likely a barricade across a street has boarded windows in its line, beside its door, which
 * zombies come straight up the street and break through.
 */
const WINDOWED = 0.4;

/**
 * Where the windows stand in a barricade's line, by how far along it each starts: at either end, in
 * the middle, or on both sides of the door. The line across a street running east to west ends in
 * front of the lot below, whose wall hides its last tile, so windows keep a tile off that end.
 */
const PLACES = {
  across: [[0], [4], [2], [0, 4]],
  down: [[0], [3], [2], [0, 3]],
} as const satisfies Readonly<Record<string, readonly (readonly number[])[]>>;

/**
 * How far before and behind a window the ground is kept clear, in tiles.
 */
const APPROACH = 2;

/**
 * Finds the boarded windows in a barricade's line: often none, a door from curb to curb. The same
 * seed always gives a barricade the same ones, whichever of its two crossings asks.
 *
 * @param seed The run's seed
 * @param node The crossing holding the barricade
 * @param barricade The barricade
 * @returns The tiles each window takes
 */
export function windowsIn(seed: number, node: TNode, barricade: TBarricade): TTileSpan[] {
  const { way, span: [left, top], leadsTo } = barricade;
  const random = diceFor(seed, GATE_SALT, node.x + leadsTo.x, node.y + leadsTo.y);

  if (random() >= WINDOWED) {
    return [];
  }

  return runsDown(way)
    ? (pickOne(PLACES.across, random) ?? []).map(start => [left + start, top, left + start + 1, top])
    : (pickOne(PLACES.down, random) ?? []).map(start => [left, top + start, left, top + start + 1]);
}

/**
 * Finds the windows zombies at a crossing break through to get at the player: those in the
 * barricades its neighbors nearer the start hold across the streets leading here.
 *
 * @param seed The run's seed
 * @param node The crossing
 * @param streets How its streets run
 * @returns The tiles each window takes
 */
export function windowsFrom(seed: number, node: TNode, streets: TStreets): TTileSpan[] {
  return WAY_LIST.filter(way => streets(way) === "gated" && !holdsBarricade(node, way)).flatMap((way) => {
    const nearer = beside(node, way);

    return barricadesOf(nearer).filter(({ leadsTo }) => keyOf(leadsTo) === keyOf(node)).flatMap(barricade => windowsIn(seed, nearer, barricade));
  });
}

/**
 * Lists the tiles before and behind windows, where nothing may stand in the way of whoever comes
 * through.
 *
 * @param windows The tiles each window takes
 * @returns The tiles, the windows' own among them
 */
export function approachesTo(windows: readonly TTileSpan[]): TTile[] {
  return windows.flatMap(([left, top, right, bottom]) => spanTiles(left === right
    ? [left - APPROACH, top, right + APPROACH, bottom]
    : [left, top - APPROACH, right, bottom + APPROACH]));
}
