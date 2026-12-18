import { describe, expect, it } from "vitest";

import { magnetStep, rollDrops } from "../src/core/drops";



const RULES = { coinValue: 10, coinValuePerRound: 2, ammoChance: 0.2 };

describe("rollDrops", () => {
  it("always drops coins, worth more in later rounds", () => {
    expect(rollDrops(1, RULES, 12, false, () => 0.9)).toEqual([{ kind: "coin", amount: 10 }]);
    expect(rollDrops(5, RULES, 12, false, () => 0.9)).toEqual([{ kind: "coin", amount: 18 }]);
  });

  it("sometimes drops ammo too", () => {
    expect(rollDrops(1, RULES, 12, false, () => 0.1)).toEqual([
      { kind: "coin", amount: 10 },
      { kind: "ammo", amount: 12 },
    ]);
  });
});

describe("rollDrops when low on ammo", () => {
  it("always drops ammo, so the gun never stays empty", () => {
    expect(rollDrops(1, RULES, 12, true, () => 0.99).map(drop => drop.kind)).toEqual(["coin", "ammo"]);
  });
});

describe("magnetStep", () => {
  it("leaves pickups out of range alone", () => {
    expect(magnetStep({ x: 0, y: 0 }, { x: 100, y: 0 }, 50, 300, 0.1)).toEqual({ x: 0, y: 0 });
  });

  it("pulls pickups in range toward the player", () => {
    expect(magnetStep({ x: 0, y: 0 }, { x: 40, y: 0 }, 50, 100, 0.1)).toEqual({ x: 10, y: 0 });
  });

  it("never overshoots the player", () => {
    expect(magnetStep({ x: 0, y: 0 }, { x: 5, y: 0 }, 50, 1000, 1)).toEqual({ x: 5, y: 0 });
  });
});
