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

    expect(startDash(stepDash(dashed, 1), { x: 0, y: 1 }, RULES)).toEqual(stepDash(dashed, 1));
    expect(startDash(stepDash(dashed, 1.8), { x: 0, y: 1 }, RULES).direction).toEqual({ x: 0, y: 1 });
    expect(startDash(READY, { x: 0, y: 0 }, RULES)).toBe(READY);
  });

  it("can't be hurt early in the dash, then can", () => {
    const dash = startDash(READY, { x: 1, y: 0 }, RULES);

    expect(untouchable(stepDash(dash, 0.1), RULES)).toBe(true);
    expect(untouchable(stepDash(dash, 0.25), RULES)).toBe(false);
    expect(untouchable(READY, RULES)).toBe(false);
  });

  it("shows how ready the next dash is", () => {
    expect(dashReadiness(READY, RULES)).toBe(1);
    expect(dashReadiness(startDash(READY, { x: 1, y: 0 }, RULES), RULES)).toBe(0);
  });
});
