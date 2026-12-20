import type { TDash } from "../src/core/dash";

import { describe, expect, it } from "vitest";

import { dashReadiness, READY, startDash, stepDash, untouchable } from "../src/core/dash";



const RULES = { seconds: 0.3, speed: 3, untouchable: 0.2, cooldown: 1.5 };

describe("dash", () => {
  it("rolls the way given, at full length", () => {
    const dash = startDash(READY, { x: 3, y: 4 }, RULES);

    expect(dash.left).toBe(0.3);
    expect(dash.direction.x).toBeCloseTo(0.6);
    expect(dash.direction.y).toBeCloseTo(0.8);
  });

  it("won't dash again until it cools down, nor with nowhere to go", () => {
    const dashed = startDash(READY, { x: 1, y: 0 }, RULES);

    expect(startDash(stepDash(dashed, 1, RULES, 1), { x: 0, y: 1 }, RULES)).toEqual(stepDash(dashed, 1, RULES, 1));
    expect(startDash(stepDash(dashed, 1.8, RULES, 1), { x: 0, y: 1 }, RULES).direction).toEqual({ x: 0, y: 1 });
    expect(startDash(READY, { x: 0, y: 0 }, RULES)).toBe(READY);
  });

  it("with more dashes, dashes again as soon as the last one ends", () => {
    let dash: TDash = { ...READY, charges: 3 };

    for (let dashes = 0; dashes < 3; dashes++) {
      dash = startDash(dash, { x: 1, y: 0 }, RULES);

      expect(dash.left).toBe(0.3);

      // Not while the last one is under way.
      expect(startDash(stepDash(dash, 0.1, RULES, 3), { x: 0, y: 1 }, RULES)).toEqual(stepDash(dash, 0.1, RULES, 3));

      dash = stepDash(dash, 0.3, RULES, 3);
    }

    expect(dash.charges).toBe(0);
    expect(startDash(dash, { x: 1, y: 0 }, RULES)).toBe(dash);
  });

  it("brings spent dashes back one after another, up to the most", () => {
    let dash: TDash = { ...READY, charges: 3 };

    dash = stepDash(startDash(dash, { x: 1, y: 0 }, RULES), 0.3, RULES, 3);
    dash = stepDash(startDash(dash, { x: 1, y: 0 }, RULES), 0.3, RULES, 3);

    expect(dash.charges).toBe(1);
    // The first spent comes back 1.8 seconds after it started, the second 1.8 seconds after that.
    expect(stepDash(dash, 1.1, RULES, 3).charges).toBe(1);
    expect(stepDash(dash, 1.3, RULES, 3).charges).toBe(2);
    expect(stepDash(dash, 3.1, RULES, 3).charges).toBe(3);
    expect(stepDash(dash, 30, RULES, 3)).toMatchObject({ charges: 3, refill: 0 });
  });

  it("fills up to more dashes once granted, and keeps no more than the most", () => {
    expect(stepDash(READY, 1.8, RULES, 2).charges).toBe(2);
    expect(stepDash({ ...READY, charges: 3 }, 0.1, RULES, 1).charges).toBe(1);
  });

  it("can't be hurt early in the dash, then can", () => {
    const dash = startDash(READY, { x: 1, y: 0 }, RULES);

    expect(untouchable(stepDash(dash, 0.1, RULES, 1), RULES)).toBe(true);
    expect(untouchable(stepDash(dash, 0.25, RULES, 1), RULES)).toBe(false);
    expect(untouchable(READY, RULES)).toBe(false);
  });

  it("shows how ready each dash is", () => {
    expect(dashReadiness(READY, RULES, 1)).toEqual([1]);
    expect(dashReadiness(startDash(READY, { x: 1, y: 0 }, RULES), RULES, 1)).toEqual([0]);

    const spent = stepDash(startDash({ ...READY, charges: 3 }, { x: 1, y: 0 }, RULES), 0.9, RULES, 3);

    expect(dashReadiness(spent, RULES, 3)).toEqual([1, 1, 0.5]);
  });
});
