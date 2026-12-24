import type { TMoveSet, TPowerState } from "../src/core/powers";

import { describe, expect, it } from "vitest";

import { agePools, blastDamage, breathe, poolAt, pressure } from "../src/core/hazards";
import { createPowers, endCharge, stepPowers } from "../src/core/powers";
import { SETTINGS } from "../src/settings";



const MOVES: TMoveSet = {
  charge: { range: 200, minRange: 60, windup: 0.5, duration: 1, recover: 0.5, cooldown: 3 },
  slam: { range: 50, minRange: 0, windup: 0.8, duration: 0, recover: 1, cooldown: 3 },
};
const right = { x: 1, y: 0 };

/**
 * Steps the powers several times with the same target.
 *
 * @param state The state
 * @param distance The player's distance
 * @param times How many steps of 0.1 seconds
 * @returns The final state and whether any step slammed
 */
function run(state: TPowerState, distance: number, times: number): { state: TPowerState; slammed: boolean } {
  let slammed = false;

  for (let step = 0; step < times; step++) {
    const next = stepPowers(state, MOVES, { direction: right, distance }, 0.1);

    state = next.state;
    slammed ||= next.lands === "slam";
  }

  return { state, slammed };
}

describe("stepPowers", () => {
  it("waits out its first cooldown", () => {
    expect(run(createPowers(1), 100, 5).state.phase).toBe("ready");
  });

  it("warns, then charges at a player within range, along the way it warned", () => {
    const warned = run(createPowers(0), 100, 1).state;

    expect(warned).toMatchObject({ phase: "windup", move: "charge", direction: right });
    expect(run(warned, 100, 5).state.phase).toBe("active");
  });

  it("recovers after charging, then cools down before the next move", () => {
    const { state } = run(createPowers(0), 100, 1 + 5 + 10 + 5);

    expect(state.phase).toBe("ready");
    expect(state.cooldown).toBeGreaterThan(0);
  });

  it("slams a player up close, once its warning ends", () => {
    const warned = run(createPowers(0), 30, 1).state;

    expect(warned.move).toBe("slam");
    expect(run(warned, 30, 9).slammed).toBe(true);
  });

  it("leaves a player out of sight or out of range alone", () => {
    expect(stepPowers(createPowers(0), MOVES, null, 0.1).state.phase).toBe("ready");
    expect(run(createPowers(0), 500, 3).state.phase).toBe("ready");
  });

  it("lands a spit the moment its warning ends", () => {
    const spitting: TMoveSet = { spit: { range: 300, minRange: 50, windup: 0.3, duration: 0, recover: 0.2, cooldown: 2 } };
    let state = createPowers(0);
    const landed: unknown[] = [];

    for (let step = 0; step < 6; step++) {
      const next = stepPowers(state, spitting, { direction: right, distance: 150 }, 0.1);

      state = next.state;
      landed.push(next.lands);
    }

    expect(landed.filter(move => move === "spit")).toHaveLength(1);
  });

  it("picks among the moves in range at random, beyond a slam up close", () => {
    const both: TMoveSet = { charge: MOVES.charge, volley: { range: 300, minRange: 60, windup: 1, duration: 0, recover: 1, cooldown: 3, count: 3, spread: 0.6 } };
    const picks = [0.1, 0.9].map(roll => stepPowers(createPowers(0), both, { direction: right, distance: 120 }, 0.1, () => roll).state.move);

    expect(new Set(picks)).toEqual(new Set(["charge", "volley"]));
  });

  it("lands a leap where it comes down, not where it takes off", () => {
    const moves: TMoveSet = { leap: { range: 200, minRange: 60, windup: 0.5, duration: 0.5, recover: 0.5, cooldown: 3 } };
    let state = createPowers(0);
    const landed: number[] = [];

    for (let step = 0; step < 20; step++) {
      const next = stepPowers(state, moves, { direction: right, distance: 120 }, 0.1);

      state = next.state;

      if (next.lands === "leap") {
        landed.push(step);
      }
    }

    // A step to start warning, five of warning, then five in the air.
    expect(landed).toEqual([10]);
  });

  it("stops a charge that hits something", () => {
    const charging = run(run(createPowers(0), 100, 1).state, 100, 5).state;

    expect(endCharge(charging, MOVES).phase).toBe("recover");
  });
});

describe("hazards", () => {
  it("hits hardest at a blast's center, fading to its edge", () => {
    expect(blastDamage(0, 50, 40)).toBe(40);
    expect(blastDamage(25, 50, 40)).toBe(20);
    expect(blastDamage(60, 50, 40)).toBe(0);
  });

  it("dries acid pools up over time", () => {
    const pools = [{ kind: "acid" as const, position: { x: 0, y: 0 }, radius: 20, life: 1, wild: false }];

    expect(agePools(pools, 0.5)).toHaveLength(1);
    expect(agePools(pools, 1.5)).toHaveLength(0);
  });

  it("counts how long a pool has lain there, so it can spread out from where it was spilled", () => {
    const spilled = [{ kind: "glue" as const, position: { x: 0, y: 0 }, radius: 20, life: 5, wild: true }];

    expect(agePools(agePools(spilled, 0.25), 0.5)[0]?.age).toBeCloseTo(0.75);
  });

  it("holds a breath in smoke until it runs out, and gets it back faster outside", () => {
    const rules = { breath: 2.5, recovers: 2, damage: 4, every: 0.7 };

    expect(breathe(2.5, true, 1, rules)).toBeCloseTo(1.5);
    expect(breathe(0.5, true, 1, rules)).toBe(0);
    expect(breathe(0, false, 1, rules)).toBeCloseTo(2);
    expect(breathe(2, false, 1, rules)).toBe(2.5);
  });

  it("has a burst hydrant's water shoot up, hold, sink back and run dry before the ground does", () => {
    const rules = { ...SETTINGS.pools.water, rises: 0.5, sinks: 2, drains: 1 };

    expect(pressure({ life: 9.75, age: 0.25 }, rules)).toBeCloseTo(0.5);
    expect(pressure({ life: 5, age: 5 }, rules)).toBe(1);
    expect(pressure({ life: 2, age: 8 }, rules)).toBeCloseTo(0.5);
    expect(pressure({ life: 0.5, age: 9.5 }, rules)).toBe(0);
  });

  it("tells what pool someone stands in", () => {
    const pools = [{ kind: "acid" as const, position: { x: 0, y: 0 }, radius: 20, life: 1, wild: false }, { kind: "fire" as const, position: { x: 60, y: 0 }, radius: 20, life: 1, wild: false }];

    expect(poolAt(pools, { x: 10, y: 10 })?.kind).toBe("acid");
    expect(poolAt(pools, { x: 55, y: 0 })?.kind).toBe("fire");
    expect(poolAt(pools, { x: 30, y: 0 })).toBeNull();
  });
});
