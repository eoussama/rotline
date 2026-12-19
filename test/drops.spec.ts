import { describe, expect, it } from "vitest";

import { coinTierOf, magnetStep, rollCoinTier, rollDrops } from "../src/core/drops";



const COINS = [
  { value: 1, weight: 0.5, perRound: -0.1, minWorth: 0, perWorth: 0 },
  { value: 10, weight: 0.5, perRound: 0, minWorth: 0, perWorth: 0 },
  { value: 100, weight: 0, perRound: 0, minWorth: 2, perWorth: 0.5 },
];
const RULES = { coins: COINS, ammoChance: 0.2 };

describe("rollDrops", () => {
  it("always drops a coin of a rolled tier", () => {
    expect(rollDrops(1, 1, RULES, false, () => 0.9)).toEqual([{ kind: "coin", amount: 10 }]);
    expect(rollDrops(1, 1, RULES, false, () => 0.25)).toEqual([{ kind: "coin", amount: 1 }]);
  });

  it("sometimes drops a magazine of ammo too", () => {
    expect(rollDrops(1, 1, RULES, false, () => 0.1)).toEqual([
      { kind: "coin", amount: 1 },
      { kind: "ammo", amount: 1 },
    ]);
  });
});

describe("coin tiers", () => {
  it("never gives weak zombies the rich tiers, however late the round", () => {
    expect(rollCoinTier(1, 1, COINS, () => 0.999)).toBe(1);
    expect(rollCoinTier(20, 1.5, COINS, () => 0.999)).toBe(1);
  });

  it("lets tougher zombies drop them, more often the more they're worth", () => {
    // Worth 2: weights 0.5, 0.5 and 1. Worth 10: 0.5, 0.5 and 5.
    expect(rollCoinTier(1, 2, COINS, () => 0.4)).toBe(1);
    expect(rollCoinTier(1, 2, COINS, () => 0.6)).toBe(2);
    expect(rollCoinTier(1, 10, COINS, () => 0.2)).toBe(2);
  });

  it("makes the cheapest coins rarer in later rounds", () => {
    // Round 4: weights 0.2 and 0.5.
    expect(rollCoinTier(4, 1, COINS, () => 0.3)).toBe(1);
    expect(rollCoinTier(1, 1, COINS, () => 0.3)).toBe(0);
  });

  it("finds a coin's tier by what it's worth", () => {
    expect(coinTierOf(100, COINS)).toBe(2);
    expect(coinTierOf(7, COINS)).toBe(0);
  });
});

describe("rollDrops when low on ammo", () => {
  it("always drops ammo, so the gun never stays empty", () => {
    expect(rollDrops(1, 1, RULES, true, () => 0.99).map(drop => drop.kind)).toEqual(["coin", "ammo"]);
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
