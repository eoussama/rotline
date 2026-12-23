import type { TNullable } from "@eoussama/core";
import type { TArmoryKey } from "../content/armory";
import type { TBoonId, TMilestoneId } from "../content/milestones";
import type { TModeId } from "../content/modes";
import type { TModifierId } from "../content/modifiers";
import type { TSurvivorId } from "../content/survivors";
import type { TRunStats } from "./run-stats";

import { isObject } from "@eoussama/core";

import { ARMORY } from "../content/armory";
import { MILESTONES } from "../content/milestones";
import { MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { DAILY_BONUS } from "./daily";
import { masteryOf } from "./mastery";



/**
 * A run kept on the player's own leaderboard: how it went, who played it, how, and where.
 */
export interface TRecord {
  /** Every point earned */
  readonly score: number;
  readonly round: number;
  readonly kills: number;
  readonly seconds: number;
  readonly survivor: TSurvivorId;
  readonly mode: TModeId;
  /** The town's seed, as the player would type it */
  readonly seed: string;
  /** When it was played, as milliseconds since 1970 */
  readonly at: number;
}

/**
 * What a player keeps from run to run: the milestones they've reached, which unlock things for
 * every run after, and their best runs.
 */
export interface TProgress {
  readonly milestones: readonly TMilestoneId[];
  readonly records: readonly TRecord[];
  /** The points banked from every run, to spend in the armory */
  readonly bank: number;
  /** What was bought in the armory */
  readonly bought: readonly TArmoryKey[];
  /** What was bought since the last run, which the next one brings early */
  readonly fresh: readonly TArmoryKey[];
  /** The points earned as each survivor over every run, which rank them up */
  readonly mastery: Readonly<Partial<Record<TSurvivorId, number>>>;
  /** The day whose daily run was last finished, or `null` */
  readonly daily: TNullable<string>;
}

/**
 * The most a player from before the bank starts it with, for the runs they had on record.
 */
const WELCOME_BACK = 25_000;

/**
 * Progress before a first run.
 */
export const NO_PROGRESS: TProgress = { milestones: [], records: [], bank: 0, bought: [], fresh: [], mastery: {}, daily: null };

/**
 * How many of a mode's best runs are kept.
 */
export const RECORDS_KEPT = 10;

/**
 * Reads saved progress, which may be missing, old or tampered with: anything unreadable is left
 * out rather than trusted.
 *
 * @param saved The saved value, as parsed from storage
 * @returns The progress
 */
export function readProgress(saved: unknown): TProgress {
  if (!isObject(saved)) {
    return NO_PROGRESS;
  }

  const known = new Set<string>(MILESTONES.map(milestone => milestone.id));
  const milestones = Array.isArray(saved.milestones) ? saved.milestones.filter((id): id is TMilestoneId => typeof id === "string" && known.has(id)) : [];
  const records = Array.isArray(saved.records) ? saved.records.map(readRecord).filter((record): record is TRecord => record !== null) : [];

  const keys = new Set<string>(ARMORY.map(item => item.key));
  const readKeys = (value: unknown): TArmoryKey[] => (Array.isArray(value) ? [...new Set(value.filter((key): key is TArmoryKey => typeof key === "string" && keys.has(key)))] : []);
  const bought = readKeys(saved.bought);
  // Progress from before there was a bank is credited with the runs it kept.
  const bank = isAmount(saved.bank) ? saved.bank : Math.min(WELCOME_BACK, records.reduce((sum, record) => sum + record.score, 0));

  return {
    milestones: [...new Set(milestones)],
    records,
    bank,
    bought,
    fresh: readKeys(saved.fresh).filter(key => bought.includes(key)),
    mastery: readMastery(saved.mastery, records),
    daily: typeof saved.daily === "string" ? saved.daily : null,
  };
}

/**
 * Checks that a saved value is an amount of something: a finite number, none or more.
 *
 * @param value The value
 * @returns Whether it is
 */
function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Reads the points earned as each survivor, from the runs on record where none were kept yet.
 *
 * @param saved What was saved
 * @param records The runs on record
 * @returns The points, by survivor
 */
function readMastery(saved: unknown, records: readonly TRecord[]): TProgress["mastery"] {
  const earned: Partial<Record<TSurvivorId, number>> = {};

  for (const id of Object.keys(SURVIVORS) as TSurvivorId[]) {
    const kept = isObject(saved) ? (saved as Readonly<Record<string, unknown>>)[id] : records.filter(record => record.survivor === id).reduce((sum, record) => sum + record.score, 0);

    if (isAmount(kept) && kept > 0) {
      earned[id] = kept;
    }
  }

  return earned;
}

/**
 * Works out how many times over a run banks its points: once, or for a daily run more the first time
 * that day, and nothing after.
 *
 * @param progress The progress
 * @param day The day, for a daily run, or `null`
 * @returns How many times over
 */
export function bankRate(progress: TProgress, day: TNullable<string>): number {
  return day === null ? 1 : progress.daily === day ? 0 : DAILY_BONUS;
}

/**
 * What a finished run brought the player's progress.
 */
export interface TBanked {
  readonly progress: TProgress;
  /** The points banked, with any bonus, none for a day's daily run played again */
  readonly points: number;
  /** Whether it was the day's first daily run, which banks more */
  readonly bonus: boolean;
  /** The rank its survivor reached with it, or `null` when they stayed at theirs */
  readonly rank: TNullable<number>;
}

/**
 * Banks everything a finished run earned, and counts it toward its survivor's rank. A daily run has
 * everything, so what was just unlocked is still new after it.
 *
 * @param progress The progress before
 * @param earned The points it earned
 * @param survivor Who it was played as
 * @param day The day, for a daily run, or `null`
 * @returns What it brought
 */
export function bankRun(progress: TProgress, earned: number, survivor: TSurvivorId, day: TNullable<string>): TBanked {
  const rate = bankRate(progress, day);
  const worth = Math.round(Math.max(0, earned));
  const points = worth * rate;
  const before = progress.mastery[survivor] ?? 0;
  const after = before + worth;
  const { rank } = masteryOf(after);

  return {
    progress: { ...progress, bank: progress.bank + points, mastery: { ...progress.mastery, [survivor]: after }, daily: day ?? progress.daily, fresh: day === null ? [] : progress.fresh },
    points,
    bonus: rate > 1,
    rank: rank > masteryOf(before).rank ? rank : null,
  };
}

/**
 * Reads one saved record, or nothing if any of it is unreadable.
 *
 * @param saved The saved record
 * @returns The record, or `null`
 */
function readRecord(saved: unknown): TNullable<TRecord> {
  if (!isObject(saved)) {
    return null;
  }

  const { score, round, kills, seconds, survivor, mode, seed, at } = saved;

  if (!isAmount(score) || !isAmount(round) || !isAmount(kills) || !isAmount(seconds) || !isAmount(at) || typeof seed !== "string") {
    return null;
  }

  if (typeof survivor !== "string" || !(survivor in SURVIVORS) || typeof mode !== "string" || !(mode in MODES)) {
    return null;
  }

  return { score, round, kills, seconds, survivor: survivor as TSurvivorId, mode: mode as TModeId, seed, at };
}

/**
 * Finds the milestones a run has reached that the player hadn't before.
 *
 * @param progress The progress
 * @param stats The run's stats so far
 * @returns The milestones newly reached, in the order they're listed
 */
export function newMilestones(progress: TProgress, stats: TRunStats): TMilestoneId[] {
  return MILESTONES.filter(milestone => !progress.milestones.includes(milestone.id) && milestone.reached(stats)).map(milestone => milestone.id);
}

/**
 * Marks milestones as reached.
 *
 * @param progress The progress
 * @param reached The milestones
 * @returns The new progress
 */
export function reach(progress: TProgress, reached: readonly TMilestoneId[]): TProgress {
  return { ...progress, milestones: [...new Set([...progress.milestones, ...reached])] };
}

/**
 * Gets the round modifiers the player's milestones have unlocked.
 *
 * @param progress The progress
 * @returns The modifiers
 */
export function unlockedModifiers(progress: TProgress): ReadonlySet<TModifierId> {
  return new Set(MILESTONES.filter(milestone => progress.milestones.includes(milestone.id)).flatMap(({ unlock }) => (unlock.kind === "modifier" ? [unlock.modifier] : [])));
}

/**
 * Gets the boons the player's milestones have unlocked.
 *
 * @param progress The progress
 * @returns The boons
 */
export function unlockedBoons(progress: TProgress): ReadonlySet<TBoonId> {
  return new Set(MILESTONES.filter(milestone => progress.milestones.includes(milestone.id)).flatMap(({ unlock }) => (unlock.kind === "boon" ? [unlock.boon] : [])));
}

/**
 * Gets a mode's best runs, best first: by score, then by round, then the earlier run.
 *
 * @param progress The progress
 * @param mode The mode
 * @returns Its records
 */
export function recordsFor(progress: TProgress, mode: TModeId): TRecord[] {
  return progress.records
    .filter(record => record.mode === mode)
    .toSorted((a, b) => b.score - a.score || b.round - a.round || a.at - b.at);
}

/**
 * Adds a run to the player's leaderboard, keeping only each mode's best.
 *
 * @param progress The progress
 * @param record The run
 * @returns The new progress, and where the run placed in its mode, from 1, or `null` if it didn't
 * make the board
 */
export function addRecord(progress: TProgress, record: TRecord): { readonly progress: TProgress; readonly place: TNullable<number> } {
  const board = recordsFor({ ...progress, records: [...progress.records, record] }, record.mode).slice(0, RECORDS_KEPT);
  const place = board.indexOf(record);
  const others = progress.records.filter(kept => kept.mode !== record.mode);

  return { progress: { ...progress, records: [...others, ...board] }, place: place === -1 ? null : place + 1 };
}
