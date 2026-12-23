import type { TProgress } from "../src/core/progress";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { THREAT_TIERS } from "../src/content/threat";
import { buyItem, canBuy, nextItem, onShow, topThreat } from "../src/core/armory";
import { bankRun, NO_PROGRESS } from "../src/core/progress";
import { FASTEST, roundPlan } from "../src/core/rounds";
import { threatenedPlan, threatOf } from "../src/core/threat";



const TIERS = ARMORY.filter(item => item.kind === "threat");

/** A player who has held out long enough to want threat, with plenty banked. */
const SEASONED: TProgress = { ...NO_PROGRESS, milestones: ["round10"], bank: 10_000_000 };

describe("threat", () => {
  it("makes every round harder and pays more, a tier at a time", () => {
    for (let tier = 1; tier <= THREAT_TIERS; tier++) {
      const before = threatenedPlan(roundPlan(12), tier - 1);
      const after = threatenedPlan(roundPlan(12), tier);

      expect(after.zombieHealth).toBeGreaterThan(before.zombieHealth);
      expect(after.blowFactor).toBeGreaterThan(before.blowFactor);
      expect(threatOf(tier).pay).toBeGreaterThan(threatOf(tier - 1).pay);
    }
  });

  it("changes nothing at none, and never has zombies outrun the player", () => {
    expect(threatenedPlan(roundPlan(8), 0)).toEqual(roundPlan(8));

    for (const round of [1, 10, 40]) {
      expect(threatenedPlan(roundPlan(round), THREAT_TIERS).speedFactor).toBeLessThanOrEqual(FASTEST);
    }
  });

  it("banks more of a run, but counts it toward its survivor's rank just once", () => {
    const { points, progress } = bankRun(NO_PROGRESS, { earned: 1000, survivor: "sam", day: null, threat: 3, brought: [] });

    expect(points).toBe(Math.round(1000 * threatOf(3).pay));
    expect(progress.mastery.sam).toBe(1000);
  });

  it("is kept from new players, then sold a tier at a time, and never turns up in a run", () => {
    const [first, second] = TIERS;

    if (!first || !second) {
      throw new Error("There's no threat to buy");
    }

    expect(TIERS.some(item => onShow({ ...SEASONED, milestones: [] }, item))).toBe(false);
    expect(TIERS.filter(item => onShow(SEASONED, item))).toEqual([first]);
    expect(canBuy(SEASONED, second)).toBe(false);

    const bought = buyItem(SEASONED, first);

    expect(bought).not.toBeNull();
    expect(bought && topThreat(bought)).toBe(1);
    expect(bought?.fresh).toEqual([]);
    expect(bought && TIERS.filter(item => onShow(bought, item))).toEqual([first, second]);
  });

  it("is what's left to work toward once everything else is bought", () => {
    const rest = ARMORY.filter(item => item.kind !== "threat").map(item => item.key);

    expect(nextItem({ ...SEASONED, bank: 0 })?.kind).not.toBe("threat");
    expect(nextItem({ ...SEASONED, bought: rest })?.key).toBe("threat:1");
  });
});
