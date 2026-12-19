import { describe, expect, it } from "vitest";

import { breakDown, breakdownChance } from "../src/core/breakdown";



const RULES = [
  { from: "walker", to: "runner", below: 0.5, chance: 0.05, perRound: 0.025, most: 0.3 },
  { from: "runner", to: "crawler", below: 0.5, chance: 0.05, perRound: 0.025, most: 0.3 },
] as const;

describe("zombies breaking down", () => {
  it("is rare at first, likelier every round, and never likelier than its cap", () => {
    const [walker] = RULES;

    expect(breakdownChance(walker, 1)).toBeCloseTo(0.05);
    expect(breakdownChance(walker, 5)).toBeCloseTo(0.15);
    expect(breakdownChance(walker, 40)).toBe(0.3);
  });

  it("holds together while still healthy", () => {
    expect(breakDown("walker", 1, 0.8, 1, 10, RULES, () => 0)).toBeNull();
  });

  it("can burst a walker into a runner, and a runner into a crawler, on the hit that first takes it under", () => {
    expect(breakDown("walker", 0.7, 0.4, 1, 1, RULES, () => 0.01)).toBe("runner");
    expect(breakDown("runner", 0.7, 0.4, 1, 1, RULES, () => 0.01)).toBe("crawler");
  });

  it("rolls only once: later hits on an already badly hurt zombie don't", () => {
    expect(breakDown("walker", 0.4, 0.2, 1, 20, RULES, () => 0)).toBeNull();
  });

  it("holds together more often early than late", () => {
    expect(breakDown("walker", 0.7, 0.4, 1, 1, RULES, () => 0.1)).toBeNull();
    expect(breakDown("walker", 0.7, 0.4, 1, 10, RULES, () => 0.1)).toBe("runner");
  });

  it("never breaks down kinds without a rule, nor the dead", () => {
    expect(breakDown("brute", 0.7, 0.1, 1, 20, RULES, () => 0)).toBeNull();
    expect(breakDown("walker", 0.7, 0, 1, 20, RULES, () => 0)).toBeNull();
  });
});
