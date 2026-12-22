import type { TRoundState } from "../src/core/rounds";

import { describe, expect, it } from "vitest";

import { createRounds, roundPlan, startEarly, stepRounds } from "../src/core/rounds";



describe("roundPlan", () => {
  it("starts small", () => {
    const first = roundPlan(1);

    expect(first.total).toBe(10);
    expect(first.zombieHealth).toBe(2);
    expect(first.speedFactor).toBe(1);
  });

  it("grows every round", () => {
    for (let round = 1; round < 30; round++) {
      const now = roundPlan(round);
      const next = roundPlan(round + 1);

      if (!now.special && !next.special) {
        expect(next.total).toBeGreaterThan(now.total);
      }

      expect(next.zombieHealth).toBeGreaterThanOrEqual(now.zombieHealth);
      expect(Number.isInteger(next.zombieHealth)).toBe(true);
      expect(next.spawnInterval).toBeLessThanOrEqual(now.spawnInterval);
    }
  });

  it("toughens zombies a hit at a time", () => {
    expect([1, 4, 6, 10].map(round => roundPlan(round).zombieHealth)).toEqual([2, 3, 4, 7]);
  });

  it("toughens zombies more slowly once the knee round is past, so late rounds stay fights", () => {
    const growth = (round: number): number => roundPlan(round + 1).zombieHealth / roundPlan(round).zombieHealth;

    expect(roundPlan(15).zombieHealth).toBe(14);
    expect(growth(30)).toBeLessThan(1.12);
    expect(growth(30)).toBeGreaterThan(1.05);
    expect(roundPlan(30).zombieHealth).toBeLessThan(70);
  });

  it("opens with waves big enough to fight from the first round", () => {
    expect([1, 2, 3, 4].map(round => roundPlan(round).total)).toEqual([10, 14, 19, 24]);
    expect(roundPlan(1).spawnInterval).toBeLessThan(0.75);
  });

  it("sends a pack in hound rounds, smaller than a wave and growing with the rounds", () => {
    expect(roundPlan(5)).toMatchObject({ special: "hounds", total: 14 });
    expect(roundPlan(15).total).toBe(34);

    for (const round of [5, 15, 25, 35]) {
      expect(roundPlan(round).total).toBeLessThan(roundPlan(round + 1).total);
    }
  });

  it("sends half a wave beside a boss, and three quarters of one beside the Butcher", () => {
    expect(roundPlan(10).special).toBe("boss");
    expect(roundPlan(10).total).toBeLessThan(roundPlan(11).total / 2);
    expect(roundPlan(11).special).toBeNull();
    expect(roundPlan(7).special).toBe("butcher");
    expect(roundPlan(7).total).toBeLessThan(roundPlan(6).total);
    expect(roundPlan(17).total).toBeLessThan(roundPlan(16).total);
  });

  it("lands zombies' blows harder only once the player has had time to toughen up, to a cap", () => {
    expect([1, 6, 10].map(round => roundPlan(round).blowFactor)).toEqual([1, 1, 1]);
    expect(roundPlan(15).blowFactor).toBeCloseTo(1.25);
    expect(roundPlan(20).blowFactor).toBeGreaterThan(roundPlan(15).blowFactor);
    expect(roundPlan(100).blowFactor).toBe(1.75);
  });

  it("keeps the live cap and speed within limits", () => {
    expect(roundPlan(100).maxAlive).toBe(70);
    expect(roundPlan(100).speedFactor).toBe(1.45);
    expect(roundPlan(100).spawnInterval).toBe(0.25);
  });
});

describe("stepRounds", () => {
  /**
   * Steps the rounds repeatedly with a fixed number alive.
   *
   * @param state The starting state
   * @param steps How many steps
   * @param alive How many zombies are alive during every step
   * @returns The final state and the total spawned
   */
  function run(state: TRoundState, steps: number, alive: number) {
    let spawned = 0;

    for (let step = 0; step < steps; step++) {
      const result = stepRounds(state, 0.1, alive, 5);

      state = result.state;
      spawned += result.spawn;
    }

    return { state, spawned };
  }

  it("waits out the first break, then starts round 1", () => {
    const waiting = stepRounds(createRounds(3), 2, 0, 5);

    expect(waiting.state.phase).toBe("break");
    expect(waiting.started).toBeUndefined();

    const started = stepRounds(waiting.state, 1.5, 0, 5);

    expect(started.started).toBe(1);
    expect(started.state).toMatchObject({ round: 1, phase: "fighting", toSpawn: roundPlan(1).total });
  });

  it("spawns the whole round over time, one at a time", () => {
    const fighting = stepRounds(createRounds(0), 0, 0, 5).state;
    const { state, spawned } = run(fighting, 200, 1);

    expect(spawned).toBe(roundPlan(1).total);
    expect(state.toSpawn).toBe(0);
  });

  it("never spawns past the live cap", () => {
    const fighting = stepRounds(createRounds(0), 0, 0, 5).state;

    expect(run(fighting, 200, roundPlan(1).maxAlive).spawned).toBe(0);
  });

  it("clears the round once everything spawned is dead, then breaks and starts the next", () => {
    const done: TRoundState = { round: 1, phase: "fighting", timer: 0, toSpawn: 0 };
    const cleared = stepRounds(done, 0.1, 0, 5);

    expect(cleared.cleared).toBe(1);
    expect(cleared.state).toMatchObject({ phase: "break", timer: 5 });

    const next = stepRounds(cleared.state, 5, 0, 5);

    expect(next.started).toBe(2);
    expect(next.state.toSpawn).toBe(roundPlan(2).total);
  });

  it("doesn't clear while zombies are still alive", () => {
    const done: TRoundState = { round: 1, phase: "fighting", timer: 0, toSpawn: 0 };

    expect(stepRounds(done, 0.1, 3, 5).cleared).toBeUndefined();
  });
});

describe("startEarly", () => {
  it("cuts a break short, so the next round starts on the next step", () => {
    const early = startEarly(createRounds(3, 4));

    expect(early?.skipped).toBe(3);
    expect(early?.state.timer).toBe(0);
    expect(stepRounds(early!.state, 0, 0, 5).started).toBe(5);
  });

  it("does nothing while a round is being fought", () => {
    const fighting = stepRounds(createRounds(0), 0.1, 0, 5).state;

    expect(fighting.phase).toBe("fighting");
    expect(startEarly(fighting)).toBeNull();
  });
});
