import type { TRecord } from "../src/core/progress";

import { describe, expect, it } from "vitest";

import { MILESTONES } from "../src/content/milestones";
import { TIPS } from "../src/content/tips";
import { addRecord, newMilestones, NO_PROGRESS, reach, readProgress, RECORDS_KEPT, recordsFor, unlockedBoons, unlockedModifiers } from "../src/core/progress";
import { accuracy, countEvent, createStats, favoriteGun, statRows } from "../src/core/run-stats";



/**
 * Builds a run's record.
 *
 * @param score Its score
 * @param at When it was played, a time of its own unless given
 * @returns The record
 */
function run(score: number, at = score): TRecord {
  return { score, round: 5, kills: 40, seconds: 300, survivor: "sam", mode: "survival", seed: "ROT", threat: 0, crew: 1, at };
}

describe("run stats", () => {
  it("count what happens in a run", () => {
    const events = [
      { kind: "round", round: 3 },
      { kind: "shot", gun: "shotgun", pellets: 6 },
      { kind: "shot", gun: "pistol", pellets: 1 },
      { kind: "hit" },
      { kind: "hit" },
      { kind: "kill", zombie: "butcher", elite: false },
      { kind: "kill", zombie: "walker", elite: true },
      { kind: "hurt", amount: 20 },
      { kind: "heal", amount: 15 },
      { kind: "upgrade", level: 3 },
      { kind: "combo", combo: 12 },
      { kind: "combo", combo: 4 },
    ] as const;
    const stats = events.reduce(countEvent, createStats());

    expect(stats).toMatchObject({ round: 3, shots: 7, hits: 2, kills: 2, elites: 1, bosses: 1, damageTaken: 20, healed: 15, upgrades: 1, bestLevel: 3, bestCombo: 12 });
    expect(favoriteGun(stats)).toBe("shotgun");
    expect(accuracy(stats)).toBeCloseTo(2 / 7);
  });

  it("never count accuracy past all shots, nor before any", () => {
    expect(accuracy(createStats())).toBe(0);
    expect(accuracy({ ...createStats(), shots: 2, hits: 5 })).toBe(1);
    expect(favoriteGun(createStats())).toBeNull();
  });

  it("list the details the game-over screen shows", () => {
    const stats = { ...createStats(), shots: 1200, hits: 300, shotsByGun: { shotgun: 1200 }, damageTaken: 87.6, explosives: { grenade: 3, mine: 1 } };
    const rows = new Map(statRows(stats));

    expect(rows.get("Accuracy")).toBe("25%");
    expect(rows.get("Bullets fired")).toBe("1,200");
    expect(rows.get("Favorite gun")).toBe("Shotgun");
    expect(rows.get("Damage taken")).toBe("87");
    expect(rows.get("Grenades thrown")).toBe("3");
    // What never happened is left out.
    expect(rows.has("Box spins")).toBe(false);
    expect(statRows(createStats())).toEqual([["Accuracy", "0%"]]);
  });
});

describe("milestones", () => {
  it("are reached once, by what a run did", () => {
    const stats = { ...createStats(), round: 10, kinds: { butcher: 1 } };

    expect(newMilestones(NO_PROGRESS, stats)).toEqual(["round5", "butcher", "round10"]);
    expect(newMilestones(reach(NO_PROGRESS, ["round5"]), stats)).toEqual(["butcher", "round10"]);
  });

  it("unlock the modifiers and boons they name", () => {
    const progress = reach(NO_PROGRESS, ["round5", "round10"]);

    expect([...unlockedBoons(progress)]).toEqual(["deepPockets"]);
    expect([...unlockedModifiers(progress)]).toEqual(["volatile"]);
  });

  it("each unlock something different", () => {
    const unlocks = MILESTONES.map(({ unlock }) => (unlock.kind === "boon" ? unlock.boon : unlock.modifier));

    expect(new Set(unlocks).size).toBe(MILESTONES.length);
  });
});

describe("records", () => {
  it("keep each mode's best runs, best first, and tell where a run placed", () => {
    let progress = NO_PROGRESS;

    for (const score of [300, 900, 100]) {
      progress = addRecord(progress, run(score)).progress;
    }

    const added = addRecord(progress, run(500, 1));

    expect(added.place).toBe(2);
    expect(recordsFor(added.progress, "survival").map(record => record.score)).toEqual([900, 500, 300, 100]);
  });

  it("keep only so many, and say when a run didn't make the board", () => {
    let progress = NO_PROGRESS;

    for (let score = 1; score <= RECORDS_KEPT; score++) {
      progress = addRecord(progress, run(score * 100)).progress;
    }

    expect(addRecord(progress, run(50)).place).toBeNull();

    // Nor does one another device told nonsense of, however good.
    for (const nonsense of ["x".repeat(99), Number.NaN, -1, {}]) {
      expect(addRecord(progress, { ...run(5000), round: nonsense as number })).toEqual({ progress, place: null });
      expect(addRecord(progress, { ...run(5000), seconds: nonsense as number })).toEqual({ progress, place: null });
    }

    expect(addRecord(progress, run(5000)).place).toBe(1);
    expect(recordsFor(addRecord(progress, run(5000)).progress, "survival")).toHaveLength(RECORDS_KEPT);
  });

  it("keep one record of a run whose player fell and got back up", () => {
    const fallen = addRecord(addRecord(NO_PROGRESS, run(700)).progress, run(500, 1)).progress;
    const { progress, place } = addRecord(fallen, run(900, 1));

    expect(place).toBe(1);
    expect(recordsFor(progress, "survival").map(record => record.score)).toEqual([900, 700]);
  });

  it("keep other modes' boards apart", () => {
    const progress = addRecord(addRecord(NO_PROGRESS, run(100)).progress, { ...run(50), mode: "clock" }).progress;

    expect(recordsFor(progress, "clock")).toHaveLength(1);
    expect(recordsFor(progress, "survival")).toHaveLength(1);
  });

  it("keep runs with others apart from those alone, each board with places of its own", () => {
    let progress = NO_PROGRESS;

    for (let score = 1; score <= RECORDS_KEPT; score++) {
      progress = addRecord(progress, run(score * 100)).progress;
    }

    const added = addRecord(progress, { ...run(50), crew: 3 });

    expect(added.place).toBe(1);
    expect(recordsFor(added.progress, "survival")).toHaveLength(RECORDS_KEPT);
    expect(recordsFor(added.progress, "survival", true).map(({ score, crew }) => [score, crew])).toEqual([[50, 3]]);
  });
});

describe("saved progress", () => {
  it("reads back what was saved", () => {
    const progress = addRecord(reach(NO_PROGRESS, ["round5"]), run(400)).progress;

    expect(readProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
  });

  it("takes runs from before anyone could come along for runs alone", () => {
    const { crew: _, ...old } = run(400);

    expect(readProgress({ records: [old, { ...run(5), crew: "many" }, { ...run(6), crew: 4 }] }).records.map(({ crew }) => crew)).toEqual([1, 1, 4]);
  });

  it("leaves out whatever is unreadable or unknown", () => {
    expect(readProgress(null)).toEqual(NO_PROGRESS);
    expect(readProgress({ milestones: ["round5", "nonsense", 3], records: [run(100), { score: "lots" }, { ...run(5), mode: "chaos" }] })).toMatchObject({ milestones: ["round5"], records: [run(100)] });
    // Someone who has played before there were any tips needs none.
    expect(readProgress({ bank: -5, bought: ["gun:sniper", "gun:bazooka", 4, "gun:sniper"], fresh: ["gun:ripper", "gun:sniper"], mastery: { sam: 90, lis: "lots", bob: 7 }, daily: 12 })).toEqual({ ...NO_PROGRESS, bought: ["gun:sniper"], fresh: ["gun:sniper"], mastery: { sam: 90 }, learned: TIPS.map(tip => tip.id) });
  });
});
