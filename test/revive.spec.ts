import { describe, expect, it } from "vitest";

import { PERKS } from "../src/content/perks";
import { ransom, revivePrice } from "../src/core/revive";
import { countEvent, createStats } from "../src/core/run-stats";



describe("paying to get back up", () => {
  it("costs more the later the round, and far more each time", () => {
    expect(revivePrice(5, 0)).toBeGreaterThan(revivePrice(1, 0));
    expect(revivePrice(5, 1)).toBeGreaterThanOrEqual(2 * revivePrice(5, 0));
    expect(revivePrice(5, 2)).toBeGreaterThanOrEqual(2 * revivePrice(5, 1));
    expect(revivePrice(7, 1) % 250).toBe(0);
  });

  it("takes the points in hand first, then the bank, or nothing at all", () => {
    expect(ransom(5000, 8000.5, 9000)).toEqual({ price: 5000, hand: 5000, bank: 0 });
    expect(ransom(5000, 1200.9, 9000)).toEqual({ price: 5000, hand: 1200, bank: 3800 });
    expect(ransom(5000, 0, 5000)).toEqual({ price: 5000, hand: 0, bank: 5000 });
    expect(ransom(5000, 1200, 3799)).toBeNull();
  });

  it("goes by the perk's rank, up to three times a run", () => {
    expect(PERKS.bloodMoney.ranks).toHaveLength(3);
    expect(countEvent(createStats(), { kind: "revive" }).revives).toBe(1);
  });
});
