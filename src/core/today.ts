import type { TNullable } from "@eoussama/core";
import type { TTaskId, TTaskSpec } from "../content/tasks";
import type { TProgress } from "./progress";
import type { TRunStats } from "./run-stats";

import { STREAK_PAY, TASK_PAY, TASKS } from "../content/tasks";
import { countDeeds } from "./deeds";
import { pickDistinct } from "./random";
import { diceFor, seedOf } from "./seed";



/**
 * How far a day's tasks are: what counted toward each so far, and which are paid.
 */
export interface TToday {
  readonly day: string;
  readonly counts: Readonly<Partial<Record<TTaskId, number>>>;
  readonly paid: readonly TTaskId[];
}

/**
 * Days played in a row: how many, up to the last.
 */
export interface TStreak {
  readonly day: string;
  readonly days: number;
}

/**
 * A day, in milliseconds.
 */
const DAY_MS = 86_400_000;

/**
 * Counts the days from one day to another.
 *
 * @param from The first, such as `2026-12-22`
 * @param to The other
 * @returns How many, below zero when the other comes first
 */
function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

/**
 * Lists a day's tasks, the same for every player.
 *
 * @param day The day, such as `2026-12-22`
 * @returns The tasks
 */
export function tasksOf(day: string): readonly TTaskSpec[] {
  return pickDistinct(TASKS, TASK_PAY.count, diceFor(seedOf(`TASKS ${day}`)?.value ?? 0));
}

/**
 * Finds how far a day's tasks are.
 *
 * @param progress The player's progress
 * @param day The day
 * @returns How far, from nothing on a new day
 */
export function todayOf(progress: TProgress, day: string): TToday {
  return progress.today?.day === day ? progress.today : { day, counts: {}, paid: [] };
}

/**
 * How a task stands on a day.
 */
export interface TTaskView {
  readonly task: TTaskSpec;
  /** How much of it is done, up to its target */
  readonly done: number;
  readonly paid: boolean;
}

/**
 * Lists how each of a day's tasks stands.
 *
 * @param progress The player's progress
 * @param day The day
 * @returns How they stand
 */
export function taskViews(progress: TProgress, day: string): readonly TTaskView[] {
  const { counts, paid } = todayOf(progress, day);

  return tasksOf(day).map((task) => {
    const done = paid.includes(task.id);

    return { task, done: done ? task.target : Math.min(task.target, Math.floor(counts[task.id] ?? 0)), paid: done };
  });
}

/**
 * Counts what happened in a run toward the day's tasks, and pays for those it finishes, and more for the
 * last of them.
 *
 * @param progress The player's progress
 * @param day The day
 * @param before The run's stats when they were last counted, or as it started
 * @param stats The run's stats now
 * @returns The progress after, and the tasks just finished
 */
export function countToday(progress: TProgress, day: string, before: TRunStats, stats: TRunStats): { readonly progress: TProgress; readonly finished: readonly TTaskSpec[] } {
  // Another tab may be a day further already, whose tasks are the ones to keep.
  if (progress.today && daysBetween(progress.today.day, day) === -1) {
    return { progress, finished: [] };
  }

  const today = todayOf(progress, day);
  const open = tasksOf(day).filter(task => !today.paid.includes(task.id));
  const counts = { ...today.counts };

  for (const { id, of, best } of open) {
    const had = counts[id] ?? 0;

    if (best) {
      // A best from before midnight was the day before's.
      counts[id] = of(stats) > of(before) ? Math.max(had, of(stats)) : had;
    }
    else {
      // What was given back, such as points for something canceled, comes off again.
      counts[id] = Math.max(0, had + of(stats) - of(before));
    }
  }

  const finished = open.filter(({ id, target }) => (counts[id] ?? 0) >= target);
  const last = finished.length > 0 && finished.length === open.length;

  return {
    progress: { ...progress, bank: progress.bank + finished.length * TASK_PAY.each + (last ? TASK_PAY.all : 0), today: { day, counts, paid: [...today.paid, ...finished.map(({ id }) => id)] } },
    finished,
  };
}

/**
 * Counts what happened in a run toward all it can: the day's tasks, and what the armory asks for.
 *
 * @param progress The player's progress
 * @param day The day
 * @param before The run's stats when they were last counted, or as it started
 * @param stats The run's stats now
 * @returns The progress after, and the tasks just finished
 */
export function countRun(progress: TProgress, day: string, before: TRunStats, stats: TRunStats): ReturnType<typeof countToday> {
  const counted = countToday(progress, day, before, stats);

  return { ...counted, progress: { ...counted.progress, done: countDeeds(progress.done, before, stats) } };
}

/**
 * Works out what a day in a row pays.
 *
 * @param days Which day in a row it is, from 1
 * @returns The points
 */
export function streakPay(days: number): number {
  return STREAK_PAY.perDay * Math.min(days, STREAK_PAY.days);
}

/**
 * Finds how many days in a row a player has played, as it stands on a day: a day missed starts it over.
 *
 * @param progress The player's progress
 * @param day The day
 * @returns The days in a row, counting that one if they've played on it, and whether they have
 */
export function streakOn(progress: TProgress, day: string): { readonly days: number; readonly played: boolean } {
  const { streak } = progress;

  if (!streak) {
    return { days: 0, played: false };
  }

  const since = daysBetween(streak.day, day);
  // A clock set back a day never plays one twice. Further ahead, the clock was wrong back then.
  const played = since === 0 || since === -1;

  return { days: played || since === 1 ? streak.days : 0, played };
}

/**
 * Counts a day as played, and pays for how many that makes in a row, the first time on that day.
 *
 * @param progress The player's progress
 * @param day The day
 * @returns The progress after, and the days in a row that were paid for, or `null` on a day counted already
 */
export function playDay(progress: TProgress, day: string): { readonly progress: TProgress; readonly streak: TNullable<number> } {
  const { days, played } = streakOn(progress, day);

  if (played) {
    return { progress, streak: null };
  }

  const streak = days + 1;

  return { progress: { ...progress, bank: progress.bank + streakPay(streak), streak: { day, days: streak } }, streak };
}
