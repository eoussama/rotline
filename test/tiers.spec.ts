import { describe, expect, it } from "vitest";

import { tierAt, tierColor, tierFor, TIERS } from "../src/content/tiers";



describe("tiers", () => {
  it("finds the tier a level falls in, from steel up to void and beyond", () => {
    expect([0, 1, 4, 5, 9, 10, 15, 24, 25, 39, 40, 400].map(level => tierFor(level).name)).toEqual(["Steel", "Bronze", "Bronze", "Silver", "Silver", "Gold", "Rot", "Rot", "Blood", "Blood", "Void", "Void"]);
  });

  it("orders the tiers by the level they start at", () => {
    TIERS.forEach((tier, index) => expect(tierAt(tier.from)).toBe(index));
  });

  it("writes every tier in a color, steel included", () => {
    expect(TIERS.every(tier => /^#[0-9a-f]{6}$/u.test(tierColor(tier)))).toBe(true);
  });
});
