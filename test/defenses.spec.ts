import { describe, expect, it } from "vitest";

import { DEFENSE_RULES, defensePrice, DEFENSES } from "../src/content/defenses";
import { footprint, pickTarget, spikesReach, thickest, wornStage } from "../src/core/defenses";



describe("pickTarget", () => {
  const at = (x: number, y: number): { bodyCenter: { x: number; y: number } } => ({ bodyCenter: { x, y } });

  it("shoots the nearest zombie it can see", () => {
    const near = at(20, 0);
    const far = at(90, 0);

    expect(pickTarget({ x: 0, y: 0 }, [far, near], () => true)).toBe(near);
  });

  it("passes over those behind walls", () => {
    const hidden = at(20, 0);
    const seen = at(90, 0);

    expect(pickTarget({ x: 0, y: 0 }, [hidden, seen], zombie => zombie !== hidden)).toBe(seen);
    expect(pickTarget({ x: 0, y: 0 }, [hidden], () => false)).toBeNull();
  });
});

describe("thickest", () => {
  it("drops a shell on whoever has the most around, the nearest of equals", () => {
    const at = (x: number): { pos: { x: number; y: number } } => ({ pos: { x, y: 0 } });
    const [near, crowdA, crowdB, crowdC] = [at(20), at(200), at(210), at(220)] as const;
    const from = { x: 0, y: 0 };

    expect(thickest(from, [near, crowdA, crowdB, crowdC], 10)).toBe(crowdB);
    expect(thickest(from, [near, crowdA], 10)).toBe(near);
    expect(thickest(from, [], 10)).toBeNull();
  });
});

describe("spikesReach", () => {
  it("reaches along its length and a little down", () => {
    const size = DEFENSE_RULES.spikes;

    expect(spikesReach({ x: 0, y: 0 }, { x: size.width / 2 - 1, y: 0 }, size)).toBe(true);
    expect(spikesReach({ x: 0, y: 0 }, { x: 0, y: size.depth }, size)).toBe(false);
  });
});

describe("defenses", () => {
  it("each wear out, and the cheapest opens first", () => {
    const all = Object.values(DEFENSES);

    expect(all.every(defense => defense.wear > 0)).toBe(true);
    expect(DEFENSES.spikes.scoreGate).toBe(Math.min(...all.map(defense => defense.scoreGate)));
  });
});

describe("defensePrice", () => {
  it("starts at the crate's price, and rises with each one bought", () => {
    expect(defensePrice("turret", 0)).toBe(DEFENSES.turret.price);
    expect([0, 1, 2, 3, 4].map(bought => defensePrice("turret", bought))).toEqual([2000, 2800, 3900, 5500, 7700]);
  });

  it("asks round prices, always dearer than the last, for every kind", () => {
    for (const { id } of Object.values(DEFENSES)) {
      for (let bought = 0; bought < 12; bought++) {
        expect(defensePrice(id, bought) % 50).toBe(0);
        expect(defensePrice(id, bought + 1)).toBeGreaterThan(defensePrice(id, bought));
      }
    }
  });
});

describe("footprint", () => {
  it("is centered on where the defense stands", () => {
    expect(footprint({ x: 100, y: 50 }, { width: 40, depth: 10 })).toEqual({ left: 80, top: 45, right: 120, bottom: 55 });
  });
});

describe("wornStage", () => {
  it("looks new for its first share of use", () => {
    expect(wornStage(100, 100, 3)).toBe(0);
    expect(wornStage(80, 100, 3)).toBe(0);
  });

  it("looks a stage worse for each share used after", () => {
    expect(wornStage(70, 100, 3)).toBe(1);
    expect(wornStage(45, 100, 3)).toBe(2);
    expect(wornStage(20, 100, 3)).toBe(3);
  });

  it("never looks worse than the last stage", () => {
    expect(wornStage(0, 100, 3)).toBe(3);
    expect(wornStage(-5, 100, 3)).toBe(3);
  });
});
