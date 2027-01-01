import type { TDeedId } from "../src/content/deeds";
import type { TRunEvent, TRunStats } from "../src/core/run-stats";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { DEED_IDS, DEEDS } from "../src/content/deeds";
import { isBoss, ZOMBIES } from "../src/content/zombies";
import { addDone, countDeeds, deedLine, deedShare } from "../src/core/deeds";
import { NO_PROGRESS, readProgress } from "../src/core/progress";
import { seededRandom } from "../src/core/random";
import { bossFor, castRun, pickKind, rollElite, specialRound } from "../src/core/roster";
import { roundPlan } from "../src/core/rounds";
import { countEvent, createStats } from "../src/core/run-stats";
import { SETTINGS } from "../src/settings";



/**
 * Counts what happened into a run's stats.
 *
 * @param events What happened
 * @param stats The stats before it
 * @returns The stats after
 */
function after(events: readonly TRunEvent[], stats: TRunStats = createStats()): TRunStats {
  return events.reduce(countEvent, stats);
}

/**
 * Plays many runs on paper: everything each round sends is killed, up to halfway through the last, by someone who
 * does nothing else to speak of.
 *
 * @param last The round each run ends in
 * @returns What a run came to on average, and the points it earned, at a modest kill streak
 */
function runsTo(last: number): { readonly stats: TRunStats; readonly earned: number; readonly runs: number } {
  const runs = 150;
  const { killPoints, roundBonus } = SETTINGS.scoring;
  let stats = createStats();
  let earned = 0;

  for (let run = 0; run < runs; run++) {
    const random = seededRandom(run * 7919 + 13);
    const cast = castRun(random);

    for (let round = 1; round <= last; round++) {
      const special = specialRound(round);
      const { total } = roundPlan(round);
      const sent = Array.from({ length: round === last ? Math.round(total / 2) : total }, () => pickKind(round, random, cast));
      const leader = round === last ? [] : special === "boss" ? [bossFor(round, cast)] : special === "butcher" ? ["butcher" as const] : [];

      for (const zombie of [...sent, ...leader]) {
        const elite = special === null && rollElite(round, random) !== null;

        stats = countEvent(stats, { kind: "kill", zombie, elite, boss: isBoss(zombie) });
        earned += killPoints * 2 * ZOMBIES[zombie].points * (elite ? 3 : 1);
      }

      earned += round === last ? 0 : roundBonus * round;
    }
  }

  return { stats, earned, runs };
}

describe("what the armory asks for", () => {
  it("adds up over every run, or keeps the best of them", () => {
    const first = after([{ kind: "kill", zombie: "runner", elite: true, boss: false }, { kind: "round", round: 7 }, { kind: "time", seconds: 90 }, { kind: "blown", count: 3 }, { kind: "ranOver" }]);
    const second = after([{ kind: "kill", zombie: "runner", elite: false, boss: false }, { kind: "kill", zombie: "butcher", elite: false, boss: true }, { kind: "round", round: 4 }, { kind: "time", seconds: 30 }]);
    const done = countDeeds(countDeeds({}, createStats(), first), createStats(), second);

    expect(done).toMatchObject({ kills: 3, runner: 2, butcher: 1, bosses: 1, elites: 1, blown: 3, ranOver: 1, round: 7, seconds: 90 });
  });

  it("counts a run only once, however often it's looked at on the way", () => {
    const kill: TRunEvent = { kind: "kill", zombie: "crawler", elite: false, boss: false };
    const midway = after([kill, kill, { kind: "spend", points: 500 }]);
    const end = after([kill, { kind: "refund", points: 200 }], midway);
    const early = countDeeds({}, createStats(), midway);

    expect(countDeeds(early, midway, midway)).toEqual(early);
    expect(countDeeds(early, midway, end)).toMatchObject({ crawler: 3, kills: 3 });
    // What's given back takes nothing off what was done.
    expect(countDeeds(early, midway, end).spent).toBe(500);
  });

  it("says how far along it is, never past the end", () => {
    expect(deedLine({ seconds: 130.7 }, { id: "seconds", target: 360 })).toEqual({ goal: "Stay alive for 6:00 in one run", count: "2:10 / 6:00" });
    expect(deedLine({ kills: 9000 }, { id: "kills", target: 1200 })).toEqual({ goal: "Kill 1,200 zombies", count: "1,200 / 1,200" });
    expect(deedShare({}, { id: "goals", target: 4 })).toBe(0);
    expect(deedShare({ goals: 9 }, { id: "goals", target: 4 })).toBe(1);
    expect(deedShare({}, null)).toBe(1);
  });

  it("credits someone who played before it was counted with what their milestones and records prove", () => {
    const record = { score: 9000, round: 8, kills: 140, seconds: 500, survivor: "sam", mode: "survival", seed: "ROT", at: 0 };
    const old = { milestones: ["round5", "butcher", "hulk", "criticals"], records: [record, { ...record, round: 6, kills: 60, seconds: 620, at: 1 }], bank: 100 };

    expect(readProgress(old).done).toEqual({ round: 8, seconds: 620, kills: 200, butcher: 1, bosses: 2, criticals: 60 });
    expect(readProgress({ ...old, done: { kills: 5, runner: -3, brute: "many", nothing: 9 } }).done).toEqual({ kills: 5 });
    expect(NO_PROGRESS.done).toEqual({});
    expect(addDone({ round: 9, kills: 10 }, { round: 4, kills: 2 })).toEqual({ round: 9, kills: 12 });
  });

  it("names every kind of thing there is to do, and asks for each", () => {
    const asked = new Set(ARMORY.flatMap(({ deed }) => (deed ? [deed.id] : [])));

    expect(DEED_IDS.filter(id => !asked.has(id))).toEqual([]);

    for (const id of DEED_IDS) {
      expect(DEEDS[id].goal(12)).not.toContain("{");
      expect(DEEDS[id].of(createStats())).toBe(0);
    }
  });

  it("asks for no more of any zombie than runs to round 10 bring along with the points for it", () => {
    const { stats, earned } = runsTo(10);
    const KILLS: readonly TDeedId[] = ["kills", "elites", "bosses", ...Object.keys(ZOMBIES).filter((kind): kind is TDeedId => kind in DEEDS)];

    for (const { key, price, deed } of ARMORY) {
      if (deed && KILLS.includes(deed.id)) {
        expect(DEEDS[deed.id].of(stats) * (price / earned), `${key} asks for ${deed.target}`).toBeGreaterThanOrEqual(deed.target);
      }
    }
  });
});
