import type { TWallTier } from "../src/content/building";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { BUILD_RULES, WALL_TIERS, WALLS } from "../src/content/building";
import { armsOf, EDGES, edgesOf, lineTo, mendStep, nextTier, pieceGrounds, pieceHealth, piecePrice, rejoined, rowTo, runsAlong, salvageOf, tollOf, upgradePrice } from "../src/core/building";



const wall = (tier: TWallTier = "wood") => ({ gate: false, tier });
const gate = (tier: TWallTier = "wood") => ({ gate: true, tier });

describe("the price of building", () => {
  it("rises with every piece standing, in round steps", () => {
    const prices = [0, 5, 10, 20, 40].map(standing => piecePrice(wall(), standing));

    expect(prices[0]).toBe(100);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices.every(price => price % BUILD_RULES.priceStep === 0)).toBe(true);
    // A ring of a dozen and a half is worth saving up for, not out of reach.
    const ring = Array.from({ length: 18 }, (_, standing) => piecePrice(wall(), standing)).reduce((sum, price) => sum + price);

    expect(ring).toBeGreaterThan(2000);
    expect(ring).toBeLessThan(3000);
  });

  it("asks more for a gate, less with a discount, and never nothing", () => {
    expect(piecePrice(gate(), 0)).toBe(250);
    expect(piecePrice(wall(), 0, 0.5)).toBe(50);
    expect(piecePrice(wall(), 0, 0)).toBe(BUILD_RULES.priceStep);
  });

  it("asks the difference to make a piece over", () => {
    expect(upgradePrice(wall(), "steel", 0)).toBe(WALLS.steel.price - WALLS.wood.price);
    expect(upgradePrice(wall("steel"), "concrete", 0)).toBe(WALLS.concrete.price - WALLS.steel.price);
  });

  it("only makes a piece over into a make that's unlocked, one step at a time", () => {
    expect(nextTier("wood", new Set(["wood"]))).toBeNull();
    expect(nextTier("wood", new Set(["wood", "steel", "concrete"]))).toBe("steel");
    expect(nextTier("concrete", new Set(WALL_TIERS))).toBeNull();
  });

  it("holds longer for the points the higher the make, and longer in all", () => {
    const healths = WALL_TIERS.map(tier => WALLS[tier].health);

    expect(healths).toEqual([...healths].sort((a, b) => a - b));
    expect(pieceHealth(gate())).toBeLessThan(pieceHealth(wall()));
    expect(pieceHealth(wall(), 1.6)).toBeCloseTo(WALLS.wood.health * 1.6);
  });
});

describe("mending and taking down", () => {
  it("mends in steps, up to whole, for less than building anew", () => {
    const most = pieceHealth(wall("steel"));
    let health = 1;
    let paid = 0;
    let steps = 0;

    while (health < most && steps < 10) {
      const step = mendStep(wall("steel"), health, most);

      ({ health } = step);
      paid += step.price;
      steps++;
    }

    expect(health).toBe(most);
    expect(steps).toBe(BUILD_RULES.mend.steps);
    expect(paid).toBeLessThan(WALLS.steel.price * 0.6);
  });

  it("never pays to build and take down, however battered or however many stand", () => {
    for (const standing of [0, 10, 40]) {
      const paid = piecePrice(gate(), standing) + upgradePrice(gate(), "steel", standing);

      for (const share of [1, 0.5, 0]) {
        expect(salvageOf(paid, share)).toBeLessThanOrEqual(paid * BUILD_RULES.salvage * share);
      }
    }

    // Mending first gives back less than it costs.
    const most = pieceHealth(wall());
    const { price, health } = mendStep(wall(), most / 2, most);

    expect(salvageOf(100, health / most) - salvageOf(100, 0.5)).toBeLessThanOrEqual(price);
  });
});

describe("how zombies weigh a piece", () => {
  it("would rather walk further round the tougher it is, and turn on the most battered", () => {
    const tolls = WALL_TIERS.map(tier => tollOf(wall(tier), 1));

    expect(tolls).toEqual([...tolls].sort((a, b) => a - b));
    expect(tollOf(wall(), 0.4)).toBeLessThan(tollOf(wall(), 1));
    expect(tollOf(gate(), 1)).toBeLessThan(tollOf(wall(), 1));
    expect(tollOf(wall(), 0)).toBeGreaterThan(0);
  });
});

describe("how pieces join", () => {
  const { up, right, down, left } = EDGES;

  it("finds the sides walls carry on from", () => {
    const standing = new Set(["1,0", "2,1"]);

    expect(edgesOf({ x: 1, y: 1 }, ({ x, y }) => standing.has(`${x},${y}`))).toBe(up | right);
  });

  it("runs straight across its tile on its own, in a row or at its end, and reaches only its neighbors at a corner", () => {
    expect(armsOf(0, false)).toBe(left | right);
    expect(armsOf(0, true)).toBe(up | down);
    expect(armsOf(left, true)).toBe(left | right);
    expect(armsOf(up, false)).toBe(up | down);
    expect(armsOf(up | right, false)).toBe(up | right);
    expect(armsOf(up | right | left, false)).toBe(up | right | left);
  });

  it("goes up across the way the player faces, or in line with what stands there", () => {
    expect(runsAlong(0, { x: 0, y: -1 })).toBe(false);
    expect(runsAlong(0, { x: 1, y: 0.2 })).toBe(true);
    expect(runsAlong(left, { x: 1, y: 0 })).toBe(false);
    expect(runsAlong(up | down, { x: 0, y: 1 })).toBe(true);
  });

  it("blocks a thin strip from edge to edge, so a row has no gaps and nothing beside it is blocked", () => {
    const tile = { left: 32, right: 64, top: 0, bottom: 32 };
    const [across] = pieceGrounds(tile, left | right);

    expect(across).toEqual({ left: 32, right: 64, top: 11, bottom: 21 });
    expect(pieceGrounds(tile, up | down)).toEqual([{ left: 43, right: 53, top: 0, bottom: 32 }]);

    // A corner reaches from its middle to the two sides it joins, and no further.
    const corner = pieceGrounds(tile, up | right);

    expect(corner).toEqual([{ left: 43, right: 64, top: 11, bottom: 21 }, { left: 43, right: 53, top: 0, bottom: 21 }]);
  });

  it("holds a swept row to its line", () => {
    const from = { x: 5, y: 5 };

    expect(lineTo(from, { x: 8, y: 6 })).toEqual({ x: 8, y: 5 });
    expect(lineTo(from, { x: 4, y: 9 })).toEqual({ x: 5, y: 9 });
    expect(lineTo(from, { x: 6, y: 6 })).toEqual(from);
  });

  it("sweeps a row tile by tile, however far the mouse jumps", () => {
    const from = { x: 5, y: 5 };

    expect(rowTo(from, { x: 9, y: 6 })).toEqual([5, 6, 7, 8, 9].map(x => ({ x, y: 5 })));
    expect(rowTo(from, { x: 3, y: 5 })).toEqual([5, 4, 3].map(x => ({ x, y: 5 })));
    expect(rowTo(from, { x: 6, y: 8 })).toEqual([5, 6, 7, 8].map(y => ({ x: 5, y })));
    expect(rowTo(from, from)).toEqual([from]);
  });
});

describe("what's left standing as a piece beside it goes", () => {
  const { up, right, down, left } = EDGES;

  it("never reaches over ground it didn't take before", () => {
    for (let before = 0; before < 16; before++) {
      for (let around = 0; around < 16; around++) {
        for (const turned of [false, true]) {
          expect(armsOf(rejoined(before, around, 0, turned), turned) & ~armsOf(before, turned)).toBe(0);
        }
      }
    }
  });

  it("keeps a corner a corner, and lets the leg of a T go", () => {
    expect(rejoined(right | down, right, 0, false)).toBe(right | down);
    expect(rejoined(left | right | down, left | right, 0, false)).toBe(left | right);
  });

  it("joins what's built beside it", () => {
    expect(rejoined(0, 0, down, false)).toBe(down);
    expect(rejoined(left, left, up, false)).toBe(left | up);
  });

  it("lets go of a side it lost once something is built beside it, on that side or another", () => {
    const kept = rejoined(right | up, up, 0, false);

    expect(kept).toBe(right | up);
    expect(rejoined(kept, up, left, false)).toBe(left | up);
    expect(rejoined(rejoined(kept, 0, 0, false), 0, up, false)).toBe(up);
  });

  it("joins what it couldn't before only as something is built beside it, never as something goes", () => {
    expect(rejoined(left, up, 0, false)).toBe(0);
    expect(rejoined(left, up, right, false)).toBe(up | right);
  });
});

describe("walls in the armory", () => {
  it("are bought in order, each dearer than the last", () => {
    const items = WALL_TIERS.map(tier => ARMORY.find(item => item.key === `wall:${tier}`));

    expect(items.every(Boolean)).toBe(true);
    expect(items.map(item => item?.price)).toEqual(items.map(item => item?.price ?? 0).sort((a, b) => a - b));
  });
});
