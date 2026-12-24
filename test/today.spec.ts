import type { TProgress } from "../src/core/progress";
import type { TRunStats } from "../src/core/run-stats";

import { describe, expect, it } from "vitest";

import { STREAK_PAY, TASK_PAY, TASKS } from "../src/content/tasks";
import { NO_PROGRESS, readProgress } from "../src/core/progress";
import { createStats } from "../src/core/run-stats";
import { countToday, playDay, streakOn, streakPay, tasksOf, taskViews, todayOf } from "../src/core/today";



const DAY = "2026-12-23";

/** A run that does everything there is to do. */
const EVERYTHING: TRunStats = { ...createStats(), round: 30, kills: 999, felled: 999, criticals: 999, coins: 999, goals: 99, doors: 99, bestCombo: 99, abilities: 99, boxSpins: 99, spent: 99_999 };

describe("the day's tasks", () => {
  it("are the same for everyone on a day, differ from each other, and change", () => {
    const tasks = tasksOf(DAY);
    const days = Array.from({ length: 30 }, (_, index) => tasksOf(`2026-11-${String(index + 1).padStart(2, "0")}`).map(task => task.id).join());

    expect(tasks).toEqual(tasksOf(DAY));
    expect(new Set(tasks).size).toBe(TASK_PAY.count);
    expect(new Set(days).size).toBeGreaterThan(10);
    expect(new Set(days.flatMap(ids => ids.split(","))).size).toBe(TASKS.length);
  });

  it("pay once each, and more for the last of them", () => {
    const { progress, finished } = countToday(NO_PROGRESS, DAY, createStats(), EVERYTHING);

    expect(finished).toEqual(tasksOf(DAY));
    expect(progress.bank).toBe(TASK_PAY.count * TASK_PAY.each + TASK_PAY.all);

    expect(taskViews(progress, DAY).every(({ task, done, paid }) => paid && done === task.target)).toBe(true);

    const again = countToday(progress, DAY, createStats(), EVERYTHING);

    expect(again.finished).toEqual([]);
    expect(again.progress.bank).toBe(progress.bank);
  });

  it("add up over the day's runs, counting nothing twice", () => {
    const [task] = tasksOf(DAY).filter(({ best }) => !best);

    if (!task) {
      throw new Error("The day has nothing that adds up");
    }

    const half = { ...EVERYTHING, ...Object.fromEntries(Object.entries(EVERYTHING).filter(([, value]) => typeof value === "number").map(([key]) => [key, 1])) };
    const once = countToday(NO_PROGRESS, DAY, createStats(), half).progress;
    const same = countToday(once, DAY, half, half).progress;
    const next = countToday(same, DAY, createStats(), half).progress;

    expect(todayOf(once, DAY).counts[task.id]).toBe(1);
    expect(todayOf(same, DAY).counts[task.id]).toBe(1);
    expect(todayOf(next, DAY).counts[task.id]).toBe(2);
    expect(todayOf(next, "2026-12-24").counts).toEqual({});
  });

  it("only count a best reached since they were last counted, so one from before midnight pays once", () => {
    const day = Array.from({ length: 60 }, (_, index) => new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10)).find(name => tasksOf(name).some(({ best }) => best));
    const task = tasksOf(day ?? DAY).find(({ best }) => best);

    if (day === undefined || !task) {
      throw new Error("No day asks for a best");
    }

    expect(todayOf(countToday(NO_PROGRESS, day, EVERYTHING, EVERYTHING).progress, day).counts[task.id]).toBe(0);
    expect(todayOf(countToday(NO_PROGRESS, day, EVERYTHING, { ...EVERYTHING, round: 31, bestCombo: 100 }).progress, day).paid).toContain(task.id);
  });

  it("leave tomorrow's alone, when another tab got to them first", () => {
    const { progress } = countToday(NO_PROGRESS, "2026-12-24", createStats(), EVERYTHING);

    expect(countToday(progress, DAY, createStats(), EVERYTHING)).toEqual({ progress, finished: [] });
  });

  it("don't count what was given back", () => {
    const day = Array.from({ length: 60 }, (_, index) => new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10)).find(name => tasksOf(name).some(task => task.id === "spent"));

    if (day === undefined) {
      throw new Error("No day asks for points spent");
    }

    const spent = { ...createStats(), spent: 3000 };
    const paid = countToday(NO_PROGRESS, day, createStats(), spent).progress;

    expect(todayOf(paid, day).counts.spent).toBe(3000);
    expect(todayOf(countToday(paid, day, spent, createStats()).progress, day).counts.spent).toBe(0);
  });
});

describe("days in a row", () => {
  /**
   * Plays on each of a few days.
   *
   * @param days The days
   * @returns The progress after
   */
  function play(...days: readonly string[]): TProgress {
    return days.reduce((progress, day) => playDay(progress, day).progress, NO_PROGRESS);
  }

  it("pay more each day, up to a week, once a day", () => {
    const { progress, streak } = playDay(NO_PROGRESS, DAY);

    expect(streak).toBe(1);
    expect(progress.bank).toBe(STREAK_PAY.perDay);
    expect(playDay(progress, DAY).streak).toBeNull();
    expect(playDay(progress, "2026-12-24")).toMatchObject({ streak: 2, progress: { bank: 3 * STREAK_PAY.perDay } });
    expect(streakPay(30)).toBe(STREAK_PAY.days * STREAK_PAY.perDay);
  });

  it("run over a month's end, and start over after a day missed", () => {
    expect(streakOn(play("2026-12-31", "2027-01-01"), "2027-01-02")).toEqual({ days: 2, played: false });
    expect(streakOn(play("2026-12-20", "2026-12-21"), DAY)).toEqual({ days: 0, played: false });
    expect(playDay(play("2026-12-20", "2026-12-21"), DAY).streak).toBe(1);
  });

  it("aren't counted again for a clock set back", () => {
    expect(playDay(play(DAY), "2026-12-22").streak).toBeNull();
  });

  it("start over after a clock that ran far ahead", () => {
    expect(streakOn(play("2027-06-01"), DAY)).toEqual({ days: 0, played: false });
    expect(playDay(play("2027-06-01"), DAY).progress.streak).toEqual({ day: DAY, days: 1 });
  });
});

describe("a saved day", () => {
  it("reads back, and anything unreadable is left out", () => {
    const { progress } = playDay(countToday(NO_PROGRESS, DAY, createStats(), EVERYTHING).progress, DAY);

    expect(readProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
    expect(readProgress({ today: { day: "soon", counts: {}, paid: [] }, streak: { day: DAY, days: "many" } })).toMatchObject({ today: null, streak: null });
    expect(readProgress({ today: { day: DAY, counts: { kills: -4, bribes: 3, melee: 2 }, paid: ["kills", "bribes"] } }).today).toEqual({ day: DAY, counts: { melee: 2 }, paid: ["kills"] });
  });
});
