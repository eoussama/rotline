import type { TShade } from "../src/core/shade";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { castLight, litAt, RAYS } from "../src/core/shade";



/**
 * The ray that points right, down, left and up.
 */
const [RIGHT, DOWN, LEFT, UP] = [0, RAYS / 4, RAYS / 2, (RAYS * 3) / 4];

/**
 * A wall across the map from x 60 to 100.
 *
 * @param at A point
 * @returns What light meets there
 */
function wall(at: TVec): TShade {
  return at.x >= 60 && at.x <= 100 ? "solid" : "open";
}

describe("castLight", () => {
  it("shines as far as it reaches on open ground", () => {
    expect([...castLight({ x: 0, y: 0 }, 150, () => "open")]).toEqual(Array.from({ length: RAYS }).fill(150));
  });

  it("stops where a wall starts, and nowhere else", () => {
    const walls = castLight({ x: 0, y: 0 }, 150, wall);

    expect(walls[RIGHT]).toBeGreaterThan(54);
    expect(walls[RIGHT]).toBeLessThanOrEqual(60);
    expect(walls[LEFT]).toBe(150);
    expect(walls[DOWN]).toBe(150);
    expect(walls[UP]).toBe(150);
  });

  it("comes out of a wall the gun pokes into, but not through a thick one", () => {
    expect(castLight({ x: 62, y: 0 }, 150, wall)[LEFT]).toBe(150);
    expect(castLight({ x: 62, y: 0 }, 150, wall)[RIGHT]).toBeLessThan(20);
  });

  it("shines out from behind a tall prop, and not onto the top of another", () => {
    // Ground hidden behind a prop north of y 0, whose base runs from there to y 40.
    const behind = (at: TVec): TShade => (at.y < 0 ? (at.y > -50 ? "hidden" : "open") : at.y <= 40 ? "solid" : "open");

    const inside = castLight({ x: 0, y: -20 }, 150, behind);

    expect(inside[UP]).toBe(150);
    expect(inside[DOWN]).toBeLessThan(26);
    expect(castLight({ x: 0, y: -100 }, 150, behind)[DOWN]).toBeLessThanOrEqual(50);
  });

  it("measures a far-reaching light in no more steps", () => {
    let looks = 0;

    castLight({ x: 0, y: 0 }, 2000, () => {
      looks += 1;

      return "open";
    });

    expect(looks).toBeLessThanOrEqual(RAYS * 34);
  });
});

describe("litAt", () => {
  it("knows what's in front of a wall from what's behind it", () => {
    const walls = castLight({ x: 0, y: 0 }, 150, wall);

    expect(litAt(walls, { x: 40, y: 0 })).toBe(true);
    expect(litAt(walls, { x: 120, y: 0 })).toBe(false);
    expect(litAt(walls, { x: -120, y: -1 })).toBe(true);
    expect(litAt(walls, { x: 0, y: -120 })).toBe(true);
  });
});
