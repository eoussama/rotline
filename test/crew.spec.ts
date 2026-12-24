import { describe, expect, it } from "vitest";

import { bossGrit, crewPlan } from "../src/core/crew";
import { roundPlan } from "../src/core/rounds";



describe("crewPlan", () => {
  it("leaves a round for one as it is", () => {
    expect(crewPlan(roundPlan(7), 1)).toEqual(roundPlan(7));
    expect(bossGrit(1)).toBe(1);
  });

  it("brings more zombies, more of them at once and faster, with every player", () => {
    for (const round of [1, 4, 9, 23, 60]) {
      for (const players of [2, 3, 4]) {
        const fewer = crewPlan(roundPlan(round), players - 1);
        const more = crewPlan(roundPlan(round), players);

        expect(more.total).toBeGreaterThan(fewer.total);
        expect(more.maxAlive).toBeGreaterThan(fewer.maxAlive);
        expect(more.spawnInterval).toBeLessThan(fewer.spawnInterval);
        expect(bossGrit(players)).toBeGreaterThan(bossGrit(players - 1));
      }
    }
  });

  it("has each player face fewer than alone, but not by half", () => {
    for (const round of [1, 10, 30]) {
      const alone = roundPlan(round).total;
      const each = crewPlan(roundPlan(round), 4).total / 4;

      expect(each).toBeLessThan(alone);
      expect(each).toBeGreaterThan(alone / 2);
    }
  });

  it("keeps the zombies up at once to what every device can draw", () => {
    expect(crewPlan(roundPlan(200), 4).maxAlive).toBe(110);
    expect(crewPlan(roundPlan(200), 2).maxAlive).toBe(84);
  });

  it("leaves how tough and fast a zombie is alone", () => {
    const plan = roundPlan(12);

    expect(crewPlan(plan, 4)).toMatchObject({ zombieHealth: plan.zombieHealth, speedFactor: plan.speedFactor, blowFactor: plan.blowFactor, special: plan.special });
  });
});
