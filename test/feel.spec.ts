import { describe, expect, it } from "vitest";

import { COMBO_CALLS } from "../src/content/combos";
import { addTrauma, comboCall, decayTrauma, heldSeconds, holdFor, kickTrauma, shakeOffset, shotTrauma, shownDamage, stackDamage } from "../src/core/feel";
import { length } from "../src/core/vec";



describe("screen shake", () => {
  it("piles trauma up to 1 and drains it to 0", () => {
    expect(addTrauma(0.8, 0.5)).toBe(1);
    expect(addTrauma(0.2, -1)).toBe(0.2);
    expect(decayTrauma(0.5, 0.1, 2)).toBeCloseTo(0.3);
    expect(decayTrauma(0.1, 1, 2)).toBe(0);
  });

  it("doesn't move the camera without trauma, and moves it at most the full offset", () => {
    expect(length(shakeOffset(0, 1.3, 10, 30))).toBe(0);

    for (let time = 0; time < 2; time += 0.01) {
      const offset = shakeOffset(1, time, 10, 30);

      expect(Math.abs(offset.x)).toBeLessThanOrEqual(10);
      expect(Math.abs(offset.y)).toBeLessThanOrEqual(10);
    }
  });

  it("shakes far less at low trauma than at high", () => {
    let low = 0;
    let high = 0;

    for (let time = 0; time < 2; time += 0.01) {
      low = Math.max(low, length(shakeOffset(0.3, time, 10, 30)));
      high = Math.max(high, length(shakeOffset(1, time, 10, 30)));
    }

    expect(low).toBeLessThan(high / 5);
  });

  it("kicks up to a shot's trauma without piling shots up", () => {
    expect(kickTrauma(0.1, 0.3)).toBe(0.3);
    expect(kickTrauma(0.5, 0.3)).toBe(0.5);
    expect(kickTrauma(0.3, 0.3)).toBe(0.3);
  });

  it("kicks harder for heavier shots, up to a cap", () => {
    expect(shotTrauma(1, 1, 0.05, 0.2)).toBeCloseTo(0.05);
    expect(shotTrauma(1, 6, 0.05, 0.2)).toBe(0.2);
  });
});

describe("hit-stop", () => {
  it("keeps the longer of two hit-stops", () => {
    expect(holdFor(0.3, 0.05)).toBe(0.3);
    expect(holdFor(0, 0.05)).toBe(0.05);
  });

  it("slows the world only while holding", () => {
    expect(heldSeconds(0.02, 0.1, 0.05)).toBeCloseTo(0.001);
    expect(heldSeconds(0.02, 0, 0.05)).toBe(0.02);
  });
});

describe("combo calls", () => {
  it("calls a combo out when it reaches a call's length", () => {
    expect(comboCall(COMBO_CALLS, 9, 10)?.name).toBe("Rampage");
    expect(comboCall(COMBO_CALLS, 10, 11)).toBeNull();
    expect(comboCall(COMBO_CALLS, 0, 1)).toBeNull();
  });

  it("calls the biggest one passed when several kills land at once", () => {
    expect(comboCall(COMBO_CALLS, 8, 30)?.name).toBe("Butcher");
  });
});

describe("damage numbers", () => {
  it("adds quick hits into one number and starts a new one after a pause", () => {
    const first = stackDamage(null, 1, 0.3);
    const stacked = stackDamage({ ...first, age: 0.1 }, 2, 0.3);

    expect(stacked).toEqual({ amount: 3, age: 0 });
    expect(stackDamage({ amount: 3, age: 0.5 }, 2, 0.3)).toEqual({ amount: 2, age: 0 });
  });

  it("scales damage into whole numbers of at least 1", () => {
    expect(shownDamage(0.8, 10)).toBe(8);
    expect(shownDamage(0.01, 10)).toBe(1);
  });
});
