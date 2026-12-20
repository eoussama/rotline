import type { TNullable } from "@eoussama/core";
import type { TBoonId, TMilestoneId } from "../content/milestones";
import type { TModeId } from "../content/modes";
import type { TModifierId } from "../content/modifiers";
import type { TSurvivorId } from "../content/survivors";
import type { TRunStats } from "./run-stats";

import { isObject } from "@eoussama/core";

import { MILESTONES } from "../content/milestones";
import { MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";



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
}

/**
 * Progress before a first run.
 */
export const NO_PROGRESS: TProgress = { milestones: [], records: [] };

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

  return { milestones: [...new Set(milestones)], records };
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
  const count = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

  if (!count(score) || !count(round) || !count(kills) || !count(seconds) || !count(at) || typeof seed !== "string") {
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
