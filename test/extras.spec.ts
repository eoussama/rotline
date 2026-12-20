import type { TScore } from "../src/core/scoring";

import { describe, expect, it } from "vitest";

import { PERKS } from "../src/content/perks";
import { GUNS, MELEE } from "../src/content/weapons";
import { BOX_PRICE, boxOffer, nextSpot, prizeName, reelStep, rollPrize, takePrize, usesBeforeMoving } from "../src/core/box";
import { activeGun, createLoadout, levelOf, takeGun } from "../src/core/loadout";
import { perkLoadout, perkOffer } from "../src/core/perks";
import { createBuffs, grant, rollPowerUp, tickBuffs } from "../src/core/power-ups";
import { seededRandom } from "../src/core/random";
import { createScore } from "../src/core/scoring";
import { createTrap, stepTrap, switchOn, trapOffer, withTerminals } from "../src/core/traps";



/**
 * Builds a score with points to spend.
 *
 * @param points The points
 * @returns The score
 */
function points(points: number): TScore {
  return { ...createScore(), score: points, earned: points };
}

describe("perks", () => {
  it("sells a perk once", () => {
    expect(perkOffer("quickHands", new Set(), points(9999))).toMatchObject({ action: "buyPerk", price: PERKS.quickHands.price, blocked: null });
    expect(perkOffer("quickHands", new Set(["quickHands"]), points(9999)).blocked).toBe("owned");
    expect(perkOffer("packMule", new Set(), points(10)).blocked).toBe("points");
  });

  it("gives Pack Mule a third gun slot", () => {
    const mule = perkLoadout(createLoadout(), "packMule");
    const three = takeGun(takeGun(mule, "smg"), "shotgun");

    expect(three.guns.map(gun => gun.id)).toEqual(["pistol", "smg", "shotgun"]);
    expect(perkLoadout(createLoadout(), "toughSkin")).toEqual(createLoadout());
  });
});

describe("the mystery box", () => {
  it("never hands out the gun in hand, and only box melee weapons", () => {
    const random = seededRandom(5);

    for (let roll = 0; roll < 200; roll++) {
      const prize = rollPrize(createLoadout(), random);

      if (prize.kind === "gun") {
        expect(prize.gun).not.toBe("pistol");
        expect(prize.upgrades.length).toBeGreaterThanOrEqual(1);
        expect(prize.upgrades.length).toBeLessThanOrEqual(2);
      }
      else {
        expect(MELEE[prize.melee].boxOnly).toBe(true);
      }
    }
  });

  it("puts a prize gun in hand with its upgrades on", () => {
    const loadout = takePrize(createLoadout(), { kind: "gun", gun: "rifle", upgrades: ["damage", "pierce"] });

    expect(activeGun(loadout).id).toBe("rifle");
    expect(levelOf(activeGun(loadout))).toBe(2);
    expect(prizeName({ kind: "gun", gun: "rifle", upgrades: ["damage", "pierce"] })).toBe(`${GUNS.rifle.name} +2`);
  });

  it("swaps in a prize melee weapon", () => {
    expect(takePrize(createLoadout(), { kind: "melee", melee: "guitar" }).melee).toBe("guitar");
  });

  it("moves after a few uses, never to the same spot", () => {
    const random = seededRandom(2);

    for (let roll = 0; roll < 50; roll++) {
      expect(usesBeforeMoving(random)).toBeGreaterThanOrEqual(3);
      expect(nextSpot(3, 1, random)).not.toBe(1);
    }

    expect(nextSpot(1, 0, random)).toBe(0);
  });

  it("costs its price", () => {
    expect(boxOffer(points(BOX_PRICE)).blocked).toBeNull();
    expect(boxOffer(points(BOX_PRICE - 1)).blocked).toBe("points");
  });
});

describe("power-ups", () => {
  it("drops rarely, and no more than a few a round", () => {
    const rules = { chance: 0.5, perRound: 2 };

    expect(rollPowerUp(() => 0.9, 0, rules)).toBeNull();
    expect(rollPowerUp(() => 0.1, 0, rules)).not.toBeNull();
    expect(rollPowerUp(() => 0.1, 2, rules)).toBeNull();
  });

  it("runs timed power-ups down, and restarts them when picked up again", () => {
    const doubled = grant(createBuffs(), "doublePoints");

    expect(doubled.doublePoints).toBe(30);
    expect(tickBuffs(doubled, 10).doublePoints).toBe(20);
    expect(grant(tickBuffs(doubled, 10), "doublePoints").doublePoints).toBe(30);
    expect(grant(createBuffs(), "maxAmmo")).toEqual(createBuffs());
  });
});

describe("traps", () => {
  const rules = { seconds: 10, cooldown: 20 };
  const trap = { id: 1, cost: 1000, tiles: [{ x: 0, y: 0 }], terminal: { x: 0, y: 1 } };

  it("runs, then cools down, then can run again", () => {
    let state = switchOn(rules);

    expect(state.phase).toBe("on");
    state = stepTrap(state, rules, 10);
    expect(state.phase).toBe("cooling");
    state = stepTrap(state, rules, 20);
    expect(state.phase).toBe("off");
  });

  it("can only be switched on while off", () => {
    expect(trapOffer(trap, createTrap(), points(5000)).blocked).toBeNull();
    expect(trapOffer(trap, switchOn(rules), points(5000)).blocked).toBe("busy");
    expect(trapOffer(trap, stepTrap(switchOn(rules), rules, 10), points(5000)).blocked).toBe("cooling");
    expect(trapOffer(trap, createTrap(), points(10)).blocked).toBe("points");
  });

  it("pairs each trap with its own terminal, nearest first", () => {
    const west = { id: 1, cost: 1000, tiles: [{ x: 2, y: 5 }, { x: 2, y: 6 }] };
    const east = { id: 2, cost: 1000, tiles: [{ x: 20, y: 5 }] };
    const [paired, alone] = withTerminals([west, east], [{ x: 3, y: 4 }, { x: 19, y: 7 }]);
    // Both terminals sit nearer the west trap; the east one still gets its own.
    const [near, far] = withTerminals([west, east], [{ x: 3, y: 5 }, { x: 4, y: 5 }]);

    expect(paired?.terminal).toEqual({ x: 3, y: 4 });
    expect(alone?.terminal).toEqual({ x: 19, y: 7 });
    expect(near?.terminal).toEqual({ x: 3, y: 5 });
    expect(far?.terminal).toEqual({ x: 4, y: 5 });
  });

  it("refuses a trap without a terminal of its own", () => {
    const trap = { id: 1, cost: 1000, tiles: [{ x: 2, y: 5 }] };

    expect(() => withTerminals([trap], [])).toThrow();
  });
});

describe("the mystery box's reel", () => {
  it("runs through its first weapons fast and crawls through its last, landing on the last step", () => {
    expect(reelStep(0, 26)).toBe(0);
    expect(reelStep(0.2, 26)).toBeGreaterThan(10);
    expect(reelStep(0.9, 26) - reelStep(0.8, 26)).toBeLessThan(reelStep(0.2, 26) - reelStep(0.1, 26));
    expect(reelStep(1, 26)).toBe(25);
  });
});
