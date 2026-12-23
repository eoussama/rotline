import { describe, expect, it } from "vitest";

import { ABILITIES } from "../src/content/abilities";
import { MELEE } from "../src/content/weapons";
import { abilityEffect, chargeFor, ringOfWays } from "../src/core/ability";
import { masteryOf } from "../src/core/mastery";
import { stepMotor } from "../src/core/melee";



describe("abilities", () => {
  it("fill up kill by kill, slower as the rounds go on and the kills come faster", () => {
    expect(chargeFor(ABILITIES.sam, 1, 1)).toBeCloseTo(1 / ABILITIES.sam.kills);
    expect(chargeFor(ABILITIES.sam, 10, 1)).toBeLessThan(chargeFor(ABILITIES.sam, 1, 1));
    // A boss is worth more than a walker, but never fills one up alone.
    expect(chargeFor(ABILITIES.sam, 1, 40)).toBeGreaterThan(chargeFor(ABILITIES.sam, 1, 1));
    expect(chargeFor(ABILITIES.sam, 1, 40)).toBeLessThan(0.5);
    expect(chargeFor(ABILITIES.sam, 1, -3)).toBe(0);
  });

  it("grow with each of a survivor's ranks, up to the last", () => {
    for (const spec of Object.values(ABILITIES)) {
      const effects = [1, 2, 3, 4, 5].map(rank => JSON.stringify(abilityEffect(spec, rank)));

      expect(new Set(effects).size).toBe(5);
      expect(abilityEffect(spec, 0)).toEqual(abilityEffect(spec, 1));
      expect(abilityEffect(spec, 99)).toEqual(abilityEffect(spec, 5));
    }
  });

  it("fire a ring's bullets evenly every way", () => {
    const ways = ringOfWays(8, 0.3);

    expect(ways).toHaveLength(8);
    expect(ways.reduce((sum, way) => sum + way.x, 0)).toBeCloseTo(0);
    expect(ways.reduce((sum, way) => sum + way.y, 0)).toBeCloseTo(0);
    expect(ways.every(way => Math.abs(Math.hypot(way.x, way.y) - 1) < 1e-9)).toBe(true);
  });
});

describe("masteryOf", () => {
  it("ranks a survivor by the points earned with them, and tells how far the next is", () => {
    expect(masteryOf(0)).toEqual({ rank: 1, share: 0, next: 8000 });
    expect(masteryOf(4000)).toMatchObject({ rank: 1, share: 0.5 });
    expect(masteryOf(8000).rank).toBe(2);
    expect(masteryOf(9_999_999)).toEqual({ rank: 5, share: 1, next: null });
  });
});

describe("the chainsaw's motor", () => {
  const motor = MELEE.chainsaw.motor!;

  it("burns fuel while held, dies dry, and starts again only once it has enough", () => {
    let state = { fuel: motor.fuel, running: false };

    state = stepMotor(state, motor, true, 0.5);
    expect(state).toEqual({ fuel: motor.fuel - 0.5, running: true });

    state = stepMotor(stepMotor(state, motor, true, motor.fuel), motor, true, 0.1);
    expect(state.running).toBe(false);

    // Held on, it still waits for its tank to fill a little.
    expect(stepMotor({ fuel: motor.fuel * motor.restart * 0.5, running: false }, motor, true, 0.01).running).toBe(false);
    expect(stepMotor({ fuel: motor.fuel * motor.restart, running: false }, motor, true, 0.01).running).toBe(true);
  });

  it("fills up again once let go, never past full", () => {
    expect(stepMotor({ fuel: 1, running: true }, motor, false, 0.5)).toEqual({ fuel: Math.min(motor.fuel, 1 + motor.refill * 0.5), running: false });
    expect(stepMotor({ fuel: motor.fuel, running: false }, motor, false, 5).fuel).toBe(motor.fuel);
  });
});
