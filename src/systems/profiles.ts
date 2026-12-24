import type { TArmoryKey } from "../content/armory";
import type { TBoonId } from "../content/milestones";
import type { TSurvivorId } from "../content/survivors";
import type { TStock } from "../core/armory";
import type { TProfile } from "./seat";

import { BOONS } from "../content/milestones";
import { SURVIVORS } from "../content/survivors";
import { BARE_STOCK, FULL_STOCK } from "../core/armory";
import { MASTERY } from "../core/mastery";
import { matchStock } from "../world/arena";



/**
 * The most things a player can say they do without: far more than there are.
 */
const MOST_NAMES = 0x400;

/**
 * Everything a run or a match can go without.
 */
const { locked: KNOWN } = matchStock(BARE_STOCK);

/**
 * What a run can bring, as it's sent.
 */
export interface TSentStock {
  readonly locked: readonly string[];
  readonly fresh: readonly string[];
}

/**
 * What a player brings, as it's sent: sets go as lists.
 */
export interface TSentProfile extends TSentStock {
  readonly survivor: string;
  readonly rank: number;
  readonly boons: readonly string[];
}

/**
 * Every profile as it's sent, so telling whether one changed takes no more than a glance.
 */
const sent = new WeakMap<TProfile, TSentProfile>();

/**
 * Puts what a run can bring into the form it's sent in.
 *
 * @param stock What it can bring
 * @returns The form
 */
export function sentStock(stock: TStock): TSentStock {
  return { locked: [...stock.locked], fresh: stock.fresh };
}

/**
 * Puts what a player brings into the form it's sent in.
 *
 * @param profile What they bring
 * @returns The form, the same one each time
 */
export function sentProfile(profile: TProfile): TSentProfile {
  const { survivor, rank, boons, stock } = profile;
  const known = sent.get(profile) ?? { survivor, rank, boons: [...boons], ...sentStock(stock) };

  sent.set(profile, known);

  return known;
}

/**
 * Reads a list of names someone sent.
 *
 * @param list What they sent
 * @returns The names
 * @throws {RangeError} If it's anything else
 */
function namesIn(list: unknown): readonly string[] {
  if (!Array.isArray(list) || list.length > MOST_NAMES || !list.every(name => typeof name === "string")) {
    throw new RangeError("Someone brings what makes no sense");
  }

  return list;
}

/**
 * Reads what a run can bring back out of what was sent, leaving out what there's no such thing as: it's passed on
 * to everyone else, who'd take it for something the host made up.
 *
 * @param stock What was sent
 * @returns What it can bring
 * @throws {RangeError} If it makes no sense
 */
export function readStock(stock: TSentStock): TStock {
  const [locked, fresh] = [stock.locked, stock.fresh].map(list => namesIn(list).filter((key): key is TArmoryKey => KNOWN.has(key)));

  return { locked: new Set(locked), fresh: fresh ?? [] };
}

/**
 * Reads what a player brings back out of what they sent.
 *
 * @param profile What they sent
 * @returns What they bring
 * @throws {RangeError} If it makes no sense
 */
export function readProfile(profile: TSentProfile): TProfile {
  const { survivor, rank, boons } = profile;

  if (!Object.hasOwn(SURVIVORS, survivor) || !Number.isInteger(rank)) {
    throw new RangeError("Someone plays as no one there is");
  }

  return {
    survivor: survivor as TSurvivorId,
    rank: Math.min(MASTERY.length, Math.max(1, rank)),
    boons: new Set(namesIn(boons).filter((boon): boon is TBoonId => Object.hasOwn(BOONS, boon))),
    stock: readStock(profile),
  };
}

/**
 * What a player brings to a match: all they'd bring to a run, but for what a match has no use for, or, on equal
 * footing, only who they play as, with everything there is to buy.
 *
 * @param profile What they'd bring to a run
 * @param even Whether everyone starts the same
 * @returns What they bring
 */
export function matchProfile(profile: TProfile, even: boolean): TProfile {
  const { survivor, stock } = profile;

  return even ? { survivor, rank: 1, boons: new Set(), stock: matchStock(FULL_STOCK) } : { ...profile, stock: matchStock(stock) };
}
