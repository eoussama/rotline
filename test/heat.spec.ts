import { describe, expect, it } from "vitest";

import { easeHeat, fadeKills, heatOf } from "../src/core/heat";



describe("heat", () => {
  const rules = {
    fullKills: 10,
    fullNear: 10,
    weights: { kills: 0.5, combo: 0.2, near: 0.3, danger: 0.2, boss: 0.2 },
    rise: 2,
    fall: 0.5,
  };
  const calm = { kills: 0, combo: 0, near: 0, danger: 0, boss: false };

  it("stays cold with nothing going on", () => {
    expect(heatOf(calm, rules)).toBe(0);
  });

  it("heats up with each signal, by its share", () => {
    expect(heatOf({ ...calm, kills: 5 }, rules)).toBeCloseTo(0.25);
    expect(heatOf({ ...calm, near: 20 }, rules)).toBeCloseTo(0.3);
    expect(heatOf({ ...calm, boss: true }, rules)).toBeCloseTo(0.2);
  });

  it("never runs past full", () => {
    expect(heatOf({ kills: 50, combo: 1, near: 50, danger: 1, boss: true }, rules)).toBe(1);
  });

  it("flares up fast and cools slowly", () => {
    expect(easeHeat(0, 1, 0.1, rules)).toBeCloseTo(0.2);
    expect(easeHeat(1, 0, 0.1, rules)).toBeCloseTo(0.95);
    expect(easeHeat(0.5, 0.6, 1, rules)).toBe(0.6);
    expect(easeHeat(0.5, 0.4, 1, rules)).toBe(0.4);
  });

  it("fades the kills lately, so a steady pace settles at the pace times the memory", () => {
    expect(fadeKills(4, 2, 2)).toBeCloseTo(4 / Math.E);
    expect(fadeKills(4, 0.1, 0)).toBe(0);

    let kills = 0;

    for (let step = 0; step < 600; step++) {
      kills = fadeKills(kills, 1 / 60, 2) + (step % 20 === 0 ? 1 : 0);
    }

    expect(kills).toBeGreaterThan(5);
    expect(kills).toBeLessThan(7);
  });
});
