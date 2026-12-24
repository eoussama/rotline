import { describe, expect, it } from "vitest";

import { awaitWord, coinTierOf, healDrop, isHeal, isWanted, magnetStep, rollCoinTier, rollDrops } from "../src/core/drops";



const COINS = [
  { value: 1, weight: 0.5, perRound: -0.1, minWorth: 0, perWorth: 0 },
  { value: 10, weight: 0.5, perRound: 0, minWorth: 0, perWorth: 0 },
  { value: 100, weight: 0, perRound: 0, minWorth: 2, perWorth: 0.5 },
];
const HEALS = { syringe: 0.05, medkit: { from: 1.5, perWorth: 0.1 }, wounded: 2 };
const RULES = { coins: COINS, ammoChance: 0.2, heals: HEALS };
const FINE = { lowOnAmmo: false, wounded: false };

describe("rollDrops", () => {
  it("always drops a coin of a rolled tier", () => {
    expect(rollDrops(1, 1, RULES, FINE, () => 0.9)).toEqual([{ kind: "coin", amount: 10 }]);
    expect(rollDrops(1, 1, RULES, FINE, () => 0.25)).toEqual([{ kind: "coin", amount: 1 }]);
  });

  it("sometimes drops a magazine of ammo too", () => {
    expect(rollDrops(1, 1, RULES, FINE, () => 0.1)).toEqual([
      { kind: "coin", amount: 1 },
      { kind: "ammo", amount: 1 },
    ]);
  });

  it("now and then drops a syringe too", () => {
    expect(rollDrops(1, 1, RULES, FINE, () => 0.04).map(drop => drop.kind)).toEqual(["coin", "ammo", "syringe"]);
  });
});

describe("healing drops", () => {
  it("drops medkits only from tougher zombies, more often the tougher they are, and always from a boss", () => {
    expect(healDrop(1, HEALS, false, 0.01)).toBe("syringe");
    expect(healDrop(1, HEALS, false, 0.06)).toBeNull();
    expect(healDrop(2, HEALS, false, 0.15)).toBe("medkit");
    expect(healDrop(4, HEALS, false, 0.35)).toBe("medkit");
    expect(healDrop(50, HEALS, false, 0.999)).toBe("medkit");
  });

  it("drops them more often while the player is badly hurt", () => {
    expect(healDrop(1, HEALS, false, 0.08)).toBeNull();
    expect(healDrop(1, HEALS, true, 0.08)).toBe("syringe");
  });

  it("tells what heals from what doesn't", () => {
    expect(isHeal("medkit")).toBe(true);
    expect(isHeal("syringe")).toBe(true);
    expect(isHeal("coin")).toBe(false);
  });

  it("leaves what heals for whoever's hurt, and a cache for whoever has no cards to pick from", () => {
    expect(isWanted("medkit", false)).toBe(false);
    expect(isWanted("medkit", true)).toBe(true);
    expect(isWanted("cache", false)).toBe(true);
    expect(isWanted("cache", true, true)).toBe(false);
    expect(isWanted("coin", false, true)).toBe(true);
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
    expect(rollDrops(1, 1, RULES, { lowOnAmmo: true, wounded: false }, () => 0.99).map(drop => drop.kind)).toEqual(["coin", "ammo"]);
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

describe("awaitWord", () => {
  it("waits a second in all, then is there again", () => {
    expect(awaitWord(0, 0.4)).toBeCloseTo(0.4);
    expect(awaitWord(0.4, 0.4)).toBeCloseTo(0.8);
    expect(awaitWord(0.8, 0.4)).toBeNull();
  });
});
