import type { TZombieKind } from "./zombies";

import { t } from "../core/words";
import { PACK_PERK, TRAP_PERKS } from "./perks";
import { BOSSES, SPECIAL_ROUNDS, ZOMBIES } from "./zombies";



/**
 * The kinds of the dead that come one by one in a regular round, which can each be left out. Walkers always come.
 */
type TCommonKind = "runner" | "crawler" | "bloater" | "spitter" | "leaper" | "ember" | "screamer" | "riot" | "brute" | "gravecaller";

/**
 * What whoever opens a room can leave out of what's played in it: what the town holds, and who comes.
 */
export type TFeatureId
  = | "cars" | "building" | "defenses" | "traps" | "guns" | "melee" | "explosives" | "perks" | "bench" | "chests" | "pugs" | "twists"
    | TCommonKind | "hounds" | "butcher" | "bosses" | "elites";

/**
 * Something that can be left out.
 */
export interface TFeatureSpec {
  readonly name: string;
  /** What in the armory goes with it, by its key or by how the keys of a kind start */
  readonly holds: readonly string[];
  /** The zombies that stay away without it */
  readonly kinds: readonly TZombieKind[];
  /** Whether it's one of the dead, rather than something the town holds */
  readonly dead: boolean;
  /** The first round it can turn up in, for what nobody has to unlock */
  readonly from: number;
}

/**
 * Builds something the town holds.
 *
 * @param name What it's called
 * @param holds What in the armory goes with it
 * @param from The first round it turns up in
 * @returns It
 */
function held(name: string, holds: TFeatureSpec["holds"], from = 1): TFeatureSpec {
  return { name, holds, kinds: [], dead: false, from };
}

/**
 * Builds one of the dead.
 *
 * @param name What it's called
 * @param kinds The zombies that stay away without it
 * @param from The first round it can turn up in
 * @returns It
 */
function dead(name: string, kinds: readonly TZombieKind[], from: number): TFeatureSpec {
  return { name, holds: [], kinds, dead: true, from };
}

/**
 * Builds a kind of zombie that comes in regular rounds.
 *
 * @param kind The kind
 * @returns It
 */
function common(kind: TCommonKind): TFeatureSpec {
  return dead(ZOMBIES[kind].name, [kind], ZOMBIES[kind].firstRound ?? 1);
}

/**
 * Everything that can be left out of what's played in a room, in the order it's listed.
 */
export const FEATURES: Readonly<Record<TFeatureId, TFeatureSpec>> = {
  guns: held(t("Guns"), ["gun:"]),
  melee: held(t("Melee weapons"), ["melee:"]),
  explosives: held(t("Grenades and bombs"), ["explosive:"]),
  perks: held(t("Perks"), ["perk:"]),
  bench: held(t("Upgrade bench"), ["station:bench", "mod:"]),
  chests: held(t("Supply chests"), ["station:chest"]),
  building: held(t("Base building"), ["wall:"]),
  defenses: held(t("Defenses"), ["defense:", "perk:tinkerer", ...Object.values(TRAP_PERKS).map(perk => `perk:${perk}`)]),
  traps: held(t("Street traps"), ["trap:"]),
  cars: held(t("Cars"), ["vehicle:", "station:garage"]),
  pugs: held(t("Pugs"), ["companion:", `perk:${PACK_PERK}`]),
  twists: held(t("Round modifiers"), [], 4),
  runner: common("runner"),
  crawler: common("crawler"),
  bloater: common("bloater"),
  spitter: common("spitter"),
  leaper: common("leaper"),
  ember: common("ember"),
  screamer: common("screamer"),
  riot: common("riot"),
  brute: common("brute"),
  gravecaller: common("gravecaller"),
  hounds: dead(ZOMBIES.hound.name, ["hound"], SPECIAL_ROUNDS.hounds),
  butcher: dead(ZOMBIES.butcher.name, ["butcher"], SPECIAL_ROUNDS.butcher),
  bosses: dead(t("Bosses"), BOSSES, SPECIAL_ROUNDS.boss),
  elites: dead(t("Elites"), [], 8),
};

/**
 * The names of all that can be left out, in the order it's listed.
 */
export const FEATURE_IDS = Object.keys(FEATURES) as readonly TFeatureId[];
