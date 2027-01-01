import type { TFeatureId } from "../content/features";
import type { TModeId } from "../content/modes";
import type { TZombieKind } from "../content/zombies";
import type { TStock } from "./armory";

import { FEATURE_IDS, FEATURES } from "../content/features";
import { isVersus } from "../content/modes";
import { RACE_FIXED } from "../content/race";
import { IDLE_FEATURES, VERSUS_RULES } from "../content/versus";
import { BARE_STOCK } from "./armory";



/**
 * What in the armory goes with each thing that can be left out, by its keys.
 */
const KEYS = Object.fromEntries(FEATURE_IDS.map((id): [TFeatureId, readonly string[]] => [id, [...BARE_STOCK.locked].filter(key => FEATURES[id].holds.some(start => key.startsWith(start)))])) as Readonly<Record<TFeatureId, readonly string[]>>;

/**
 * Takes what's left out of a run away from what a player can bring to it, as if they'd yet to unlock it.
 *
 * @param stock What they can bring
 * @param off What's left out
 * @returns What they bring
 */
export function stockWithout(stock: TStock, off: readonly TFeatureId[]): TStock {
  const gone = new Set(off.flatMap(id => KEYS[id]));

  return { locked: new Set([...stock.locked, ...gone]), fresh: stock.fresh.filter(key => !gone.has(key)) };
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
 * Checks whether there's any of something in a mode at all that it can do without.
 *
 * @param id What can be left out of others
 * @param mode The mode
 * @returns Whether there is
 */
export function isPlayed(id: TFeatureId, mode: TModeId): boolean {
  if (mode === "race") {
    return !RACE_FIXED.includes(id);
  }

  return !isVersus(mode) || (!IDLE_FEATURES.includes(id) && (!FEATURES[id].dead || VERSUS_RULES[mode].zombies !== null));
}

/**
 * Keeps what there's any of in a mode, of things that can be left out: a room may be set for another mode than it was
 * when they were.
 *
 * @param ids The things
 * @param mode The mode
 * @returns Those there are any of
 */
export function inPlay(ids: readonly TFeatureId[], mode: TModeId): readonly TFeatureId[] {
  return ids.filter(id => isPlayed(id, mode));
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

    return holds.length > 0 ? KEYS[id].some(key => !stock.locked.has(key)) : reached >= from;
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
