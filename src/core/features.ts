import type { TFeatureId } from "../content/features";
import type { TModeId } from "../content/modes";
import type { TZombieKind } from "../content/zombies";
import type { TStock } from "./armory";

import { FEATURE_IDS, FEATURES } from "../content/features";
import { isVersus } from "../content/modes";
import { VERSUS_RULES } from "../content/versus";
import { BARE_STOCK } from "./armory";



/**
 * What only runs have: matches have nothing to build or drive, no companions, and no rounds to end with a boss.
 */
const OF_RUNS: ReadonlySet<TFeatureId> = new Set(["building", "defenses", "cars", "pugs", "twists", "butcher", "bosses", "elites"]);

/**
 * Lists what in the armory goes with something that can be left out.
 *
 * @param id What's left out
 * @returns The keys
 */
function keysOf(id: TFeatureId): readonly string[] {
  return [...BARE_STOCK.locked].filter(key => FEATURES[id].holds.some(start => key.startsWith(start)));
}

/**
 * Takes what's left out of a run away from what a player can bring to it, as if they'd yet to unlock it.
 *
 * @param stock What they can bring
 * @param off What's left out
 * @returns What they bring
 */
export function stockWithout(stock: TStock, off: readonly TFeatureId[]): TStock {
  const gone = new Set(off.flatMap(keysOf));

  return gone.size === 0 ? stock : { locked: new Set([...stock.locked, ...gone]), fresh: stock.fresh.filter(key => !gone.has(key)) };
}

/**
 * Checks whether a kind of zombie stays away.
 *
 * @param off What's left out
 * @param kind The kind
 * @returns Whether it does
 */
export function staysAway(off: readonly TFeatureId[], kind: TZombieKind): boolean {
  return off.some(id => FEATURES[id].kinds.includes(kind));
}

/**
 * Checks whether a run is easier for what's left out of it: with any of the dead gone, it proves nothing.
 *
 * @param off What's left out
 * @returns Whether it is
 */
export function isEased(off: readonly TFeatureId[]): boolean {
  return off.some(id => FEATURES[id].dead);
}

/**
 * Checks whether there's any of something that can be left out in a mode at all.
 *
 * @param id What can be left out
 * @param mode The mode
 * @returns Whether there is
 */
export function isPlayed(id: TFeatureId, mode: TModeId): boolean {
  return !isVersus(mode) || (!OF_RUNS.has(id) && (!FEATURES[id].dead || VERSUS_RULES[mode].zombies !== null));
}

/**
 * Lists what whoever opened a room can leave out: only what they've unlocked some of, and who they've come far enough
 * to meet.
 *
 * @param stock What they can bring
 * @param reached The highest round they've reached
 * @returns It, in the order it's listed
 */
export function leavable(stock: TStock, reached: number): readonly TFeatureId[] {
  return FEATURE_IDS.filter((id) => {
    const { holds, from } = FEATURES[id];

    return holds.length > 0 ? keysOf(id).some(key => !stock.locked.has(key)) : reached >= from;
  });
}

/**
 * Reads what's left out of a room's next run, as its host says: only what there is, and each once.
 *
 * @param said What they say
 * @returns It, in the order it's listed
 * @throws {RangeError} If it's no list
 */
export function readFeatures(said: unknown): readonly TFeatureId[] {
  if (!Array.isArray(said)) {
    throw new RangeError("The host leaves out what makes no sense");
  }

  return FEATURE_IDS.filter(id => said.includes(id));
}
