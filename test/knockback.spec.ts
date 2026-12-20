import type { TPush, TSlideRules } from "../src/core/knockback";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { slideBody } from "../src/core/knockback";



const RULES: TSlideRules = { fade: 0.2, radius: 6, bounce: 0.2 };

/**
 * Slides a body until it stops, or for at most a few seconds.
 *
 * @param push How fast it starts
 * @param blocked Whether a point is in a wall
 * @returns Where it stopped, and the hardest it struck a wall
 */
function slideOut(push: TPush, blocked: (point: TVec) => boolean): { readonly at: TPush; readonly struck: number } {
  const at = { x: 0, y: 0 };
  let struck = 0;

  for (let frame = 0; frame < 300 && (push.x !== 0 || push.y !== 0); frame++) {
    struck = Math.max(struck, slideBody(at, push, 1 / 60, RULES, blocked));
  }

  return { at, struck };
}

describe("a thrown body sliding", () => {
  it("slides about its speed times its fade on open ground, then stops", () => {
    const { at, struck } = slideOut({ x: 300, y: 0 }, () => false);

    expect(at.x).toBeGreaterThan(300 * RULES.fade * 0.85);
    expect(at.x).toBeLessThan(300 * RULES.fade * 1.05);
    expect(at.y).toBe(0);
    expect(struck).toBe(0);
  });

  it("stops at a wall with its edge against it, telling how hard it struck", () => {
    const { at, struck } = slideOut({ x: 300, y: 0 }, point => point.x >= 20);

    expect(at.x + RULES.radius).toBeLessThan(20);
    expect(at.x).toBeGreaterThan(20 - RULES.radius - 12);
    expect(struck).toBeGreaterThan(150);
  });

  it("comes back off a wall a little", () => {
    const at = { x: 13, y: 0 };
    const push = { x: 300, y: 0 };

    slideBody(at, push, 1 / 60, RULES, point => point.x >= 20);

    expect(push.x).toBeCloseTo(-300 * RULES.bounce);
  });

  it("stays put, striking nothing, if it fell inside a wall's tile, such as in a window", () => {
    const at = { x: 25, y: 0 };
    const push = { x: 300, y: 0 };

    expect(slideBody(at, push, 1 / 60, RULES, point => point.x >= 20)).toBe(0);
    expect(at).toEqual({ x: 25, y: 0 });
    expect(push).toEqual({ x: 0, y: 0 });
  });

  it("slides on along a wall's face", () => {
    const { at } = slideOut({ x: 200, y: 200 }, point => point.x >= 10);

    expect(at.x + RULES.radius).toBeLessThan(10);
    expect(at.y).toBeGreaterThan(30);
  });
});
