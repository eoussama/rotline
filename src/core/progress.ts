import type { TNullable } from "@eoussama/core";
import type { TArmoryKey } from "../content/armory";
import type { TBoonId, TMilestoneId } from "../content/milestones";
import type { TModeId } from "../content/modes";
import type { TModifierId } from "../content/modifiers";
import type { TSurvivorId } from "../content/survivors";
import type { TTaskId } from "../content/tasks";
import type { TTipId } from "../content/tips";
import type { TDone } from "./deeds";
import type { TRunStats } from "./run-stats";
import type { TStreak, TToday } from "./today";

import { isObject } from "@eoussama/core";

import { ARMORY } from "../content/armory";
import { DEED_IDS } from "../content/deeds";
import { MILESTONES } from "../content/milestones";
import { RUN_MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { TASKS } from "../content/tasks";
import { TIPS } from "../content/tips";
import { isAmount } from "./amounts";
import { DAILY_BONUS } from "./daily";
import { addDone } from "./deeds";
import { masteryOf } from "./mastery";
import { threatOf } from "./threat";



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
  /** The tier of threat it was played at, 0 for none */
  readonly threat: number;
  /** How many played it, at most at once: 1 for a run alone */
  readonly crew: number;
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
  /** What they got done over every run, which the armory asks for along with the points */
  readonly done: TDone;
  /** The points earned as each survivor over every run, which rank them up */
  readonly mastery: Readonly<Partial<Record<TSurvivorId, number>>>;
  /** The day whose daily run was last finished, or `null` */
  readonly daily: TNullable<string>;
  /** How far the day's tasks are, or `null` before any */
  readonly today: TNullable<TToday>;
  /** The days played in a row, or `null` before the first */
  readonly streak: TNullable<TStreak>;
  /** The tips learned, which never show again */
  readonly learned: readonly TTipId[];
}

/**
 * The most a player from before the bank starts it with, for the runs they had on record.
 */
const WELCOME_BACK = 25_000;

/**
 * Progress before a first run.
 */
export const NO_PROGRESS: TProgress = { milestones: [], records: [], bank: 0, bought: [], fresh: [], done: {}, mastery: {}, daily: null, today: null, streak: null, learned: [] };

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

  const mastery = readMastery(saved.mastery, records);

  return {
    milestones: [...new Set(milestones)],
    records,
    bank,
    bought,
    fresh: readKeys(saved.fresh).filter(key => bought.includes(key)),
    done: readDone(saved.done, milestones, records),
    mastery,
    daily: typeof saved.daily === "string" ? saved.daily : null,
    today: readToday(saved.today),
    streak: readStreak(saved.streak),
    learned: readLearned(saved.learned, bank > 0 || [milestones, records, bought, Object.keys(mastery)].some(kept => kept.length > 0)),
  };
}

/**
 * A day's name, such as `2026-12-22`.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks that a saved value names a day.
 *
 * @param value The value
 * @returns Whether it does
 */
function isDay(value: unknown): value is string {
  return typeof value === "string" && DAY.test(value) && Number.isFinite(Date.parse(value));
}

/**
 * Reads how much there is of each of several things, leaving out what makes no sense.
 *
 * @param saved What was saved
 * @param ids The things
 * @returns The amounts, by thing
 */
function readAmounts<T extends string>(saved: unknown, ids: readonly T[]): Readonly<Partial<Record<T, number>>> {
  const kept = isObject(saved) ? saved as Readonly<Record<string, unknown>> : {};

  return Object.fromEntries(ids.flatMap(id => (isAmount(kept[id]) ? [[id, kept[id]]] : []))) as Partial<Record<T, number>>;
}

/**
 * What reaching each milestone proves a player got done.
 */
const PROOFS: Readonly<Partial<Record<TMilestoneId, TDone>>> = {
  round5: { round: 5 },
  round10: { round: 10 },
  round20: { round: 20 },
  round30: { round: 30 },
  butcher: { butcher: 1, bosses: 1 },
  hulk: { bosses: 1 },
  matriarch: { bosses: 1 },
  sawyer: { bosses: 1 },
  evolution: { evolutions: 1 },
  streak: { streak: 100 },
  goals: { goals: 5 },
  felled: { melee: 100 },
  criticals: { criticals: 60 },
  escape: { escapes: 1 },
};

/**
 * Reads what a player got done. Someone who played before it was counted starts with what their milestones and the runs on
 * record prove.
 *
 * @param saved What was saved
 * @param milestones The milestones they reached
 * @param records The runs on record
 * @returns It
 */
function readDone(saved: unknown, milestones: readonly TMilestoneId[], records: readonly TRecord[]): TDone {
  if (isObject(saved)) {
    return readAmounts(saved, DEED_IDS);
  }

  return [...new Set(milestones)].map(id => PROOFS[id] ?? {}).concat(records.map(({ round, seconds, kills }) => ({ round, seconds, kills }))).reduce(addDone, {});
}

/**
 * Reads how far a day's tasks were.
 *
 * @param saved What was saved
 * @returns How far, or `null` with nothing readable
 */
function readToday(saved: unknown): TNullable<TToday> {
  if (!isObject(saved) || !isDay(saved.day)) {
    return null;
  }

  const paid = Array.isArray(saved.paid) ? saved.paid : [];

  return {
    day: saved.day,
    counts: readAmounts(saved.counts, TASKS.map(({ id }) => id)),
    paid: [...new Set(paid.filter((id): id is TTaskId => TASKS.some(task => task.id === id)))],
  };
}

/**
 * Reads the days played in a row.
 *
 * @param saved What was saved
 * @returns Them, or `null` with nothing readable
 */
function readStreak(saved: unknown): TNullable<TStreak> {
  return isObject(saved) && isDay(saved.day) && isAmount(saved.days) ? { day: saved.day, days: Math.floor(saved.days) } : null;
}

/**
 * Reads the tips learned. Someone who played before there were any knows their way around already.
 *
 * @param saved What was saved
 * @param played Whether they've earned, reached or unlocked anything
 * @returns The tips
 */
function readLearned(saved: unknown, played: boolean): readonly TTipId[] {
  const every = TIPS.map(tip => tip.id);

  return Array.isArray(saved) ? every.filter(id => saved.includes(id)) : played ? every : [];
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
 * Works out how many times over a run banks its points: once, or more for the day's first daily run.
 *
 * @param progress The progress
 * @param day The day, for a daily run, or `null`
 * @returns How many times over
 */
export function bankRate(progress: TProgress, day: TNullable<string>): number {
  return day === null || progress.daily === day ? 1 : DAILY_BONUS;
}

/**
 * A run as it stands, to bank.
 */
export interface TEarnings {
  /** Every point it earned so far */
  readonly earned: number;
  /** Who it's played as */
  readonly survivor: TSurvivorId;
  /** The day, for a daily run, or `null` */
  readonly day: TNullable<string>;
  /** The tier of threat it's played at, 0 for none */
  readonly threat: number;
  /** What was new in the armory as it started and it brought early, which isn't new after it */
  readonly brought: readonly TArmoryKey[];
}

/**
 * What a run has banked so far.
 */
export interface TTally {
  /** The points it earned that are banked, before any bonus */
  readonly earned: number;
  /** The points that put in the bank, with any bonus */
  readonly points: number;
  /** How many times over it banks its points: more than once for the day's first daily run, or under threat */
  readonly rate: number;
  /** The rank its survivor reached with it, or `null` when they stayed at theirs */
  readonly rank: TNullable<number>;
}

/**
 * What banking a run brought: the player's progress after it, and all the run has banked with it.
 */
export interface TBanked extends TTally {
  readonly progress: TProgress;
}

/**
 * Works out what a run earned that isn't banked yet, in whole points.
 *
 * @param progress The progress
 * @param run The run
 * @param run.earned Every point it earned so far
 * @param run.day The day, for a daily run, or `null`
 * @param run.threat The tier of threat it's played at
 * @param tally What it banked so far, or `null` with nothing
 * @returns The points, and how many times over they're banked
 */
export function owed(progress: TProgress, { earned, day, threat }: Pick<TEarnings, "earned" | "day" | "threat">, tally: TNullable<TTally>): { readonly worth: number; readonly rate: number } {
  const left = Math.round(earned) - (tally?.earned ?? 0);

  // Whatever went wrong with a run's score, it never costs the player what they have. Banking the first of a daily run marks
  // its day as played, which the rest of it mustn't lose its bonus to.
  return { worth: isAmount(left) ? left : 0, rate: tally?.rate ?? bankRate(progress, day) * threatOf(threat).pay };
}

/**
 * Banks what a run earned that isn't banked yet, and counts it toward its survivor's rank: all of it at
 * its end, or what there is so far when the player may be leaving in the middle of it.
 *
 * @param progress The progress before
 * @param run The run
 * @param run.earned Every point it earned so far
 * @param run.survivor Who it's played as
 * @param run.day The day, for a daily run, or `null`
 * @param run.brought What was new in the armory and it brought early
 * @param run.threat The tier of threat it's played at
 * @param tally What it banked so far, or `null` the first time
 * @returns What that brought
 */
export function bankRun(progress: TProgress, { earned, survivor, day, brought, threat }: TEarnings, tally: TNullable<TTally> = null): TBanked {
  const { worth, rate } = owed(progress, { earned, day, threat }, tally);
  const points = Math.round(worth * rate);
  const before = progress.mastery[survivor] ?? 0;
  const after = before + worth;
  const { rank } = masteryOf(after);

  return {
    progress: { ...progress, bank: progress.bank + points, mastery: { ...progress.mastery, [survivor]: after }, daily: day ?? progress.daily, fresh: progress.fresh.filter(key => !brought.includes(key)) },
    earned: (tally?.earned ?? 0) + worth,
    points: (tally?.points ?? 0) + points,
    rate,
    rank: rank > masteryOf(before).rank ? rank : tally?.rank ?? null,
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

  const { score, round, kills, seconds, survivor, mode, seed, threat, crew, at } = saved;

  if (!isAmount(score) || !isAmount(round) || !isAmount(kills) || !isAmount(seconds) || !isAmount(at) || typeof seed !== "string") {
    return null;
  }

  if (typeof survivor !== "string" || !(survivor in SURVIVORS) || !(RUN_MODES as readonly unknown[]).includes(mode)) {
    return null;
  }

  // Runs from before there was any threat had none, and those from before anyone else could come along were alone.
  return { score, round, kills, seconds, survivor: survivor as TSurvivorId, mode: mode as TModeId, seed, threat: isAmount(threat) ? threat : 0, crew: isAmount(crew) ? Math.max(1, Math.floor(crew)) : 1, at };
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
 * Whether a run was played with others, whose runs have boards of their own.
 *
 * @param record The run
 * @returns Whether it was
 */
export function isShared(record: TRecord): boolean {
  return record.crew > 1;
}

/**
 * Gets a mode's best runs, best first: by score, then by round, then the earlier run.
 *
 * @param progress The progress
 * @param mode The mode
 * @param shared Whether those played with others, rather than those alone
 * @returns Its records
 */
export function recordsFor(progress: TProgress, mode: TModeId, shared = false): TRecord[] {
  return progress.records
    .filter(record => record.mode === mode && isShared(record) === shared)
    .toSorted((a, b) => b.score - a.score || b.round - a.round || a.at - b.at);
}

/**
 * Adds a run to the player's leaderboard, keeping only each mode's best, alone and with others. One that was on it already, as
 * the player fell and got back up, takes its own place. One that couldn't be read back is left out, as how far a run
 * with others got is told by another player's device.
 *
 * @param progress The progress
 * @param record The run
 * @returns The new progress, and where the run placed on its board, from 1, or `null` if it didn't
 * make it
 */
export function addRecord(progress: TProgress, record: TRecord): { readonly progress: TProgress; readonly place: TNullable<number> } {
  if (!readRecord(record)) {
    return { progress, place: null };
  }

  const before = progress.records.filter(({ at, seed }) => at !== record.at || seed !== record.seed);
  const shared = isShared(record);
  const board = recordsFor({ ...progress, records: [...before, record] }, record.mode, shared).slice(0, RECORDS_KEPT);
  const place = board.indexOf(record);
  const others = before.filter(kept => kept.mode !== record.mode || isShared(kept) !== shared);

  return { progress: { ...progress, records: [...others, ...board] }, place: place === -1 ? null : place + 1 };
}
