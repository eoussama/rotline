import { describe, expect, it } from "vitest";

import { directionOf } from "../src/actors/characters/direction";
import { length } from "../src/core/vec";
import { assistAim } from "../src/input/aim-assist";
import { applyDeadzone, dragToStick, moveFromKeys } from "../src/input/stick";



describe("moveFromKeys", () => {
  it("moves along held directions, and opposite keys cancel", () => {
    expect(moveFromKeys(false, false, false, true)).toEqual({ x: 1, y: 0 });
    expect(moveFromKeys(true, true, false, false)).toEqual({ x: 0, y: 0 });
  });

  it("is as fast diagonally as straight", () => {
    expect(length(moveFromKeys(true, false, false, true))).toBeCloseTo(1);
  });
});

describe("applyDeadzone", () => {
  it("ignores small drift", () => {
    expect(applyDeadzone({ x: 0.1, y: 0.1 })).toEqual({ x: 0, y: 0 });
  });

  it("reaches full strength before the edge", () => {
    expect(length(applyDeadzone({ x: 0.96, y: 0 }))).toBeCloseTo(1);
  });

  it("keeps the direction and rescales the strength in between", () => {
    const stick = applyDeadzone({ x: 0, y: -0.575 });

    expect(stick.x).toBe(0);
    expect(stick.y).toBeCloseTo(-0.5);
  });
});

describe("dragToStick", () => {
  it("scales the drag by the radius and caps it at full tilt", () => {
    expect(dragToStick({ x: 100, y: 100 }, { x: 130, y: 100 }, 60)).toEqual({ x: 0.5, y: 0 });
    expect(length(dragToStick({ x: 0, y: 0 }, { x: 0, y: 500 }, 60))).toBeCloseTo(1);
  });
});

describe("assistAim", () => {
  const origin = { x: 0, y: 0 };

  it("snaps onto a target inside the cone", () => {
    const aim = assistAim(origin, { x: 1, y: 0 }, [{ x: 100, y: 10 }], 0.3, 400);

    expect(aim.y).toBeGreaterThan(0);
    expect(aim.y / aim.x).toBeCloseTo(0.1);
  });

  it("prefers the target closest to the aim line", () => {
    const aim = assistAim(origin, { x: 1, y: 0 }, [{ x: 100, y: 25 }, { x: 100, y: -5 }], 0.3, 400);

    expect(aim.y).toBeLessThan(0);
  });

  it("keeps the aim when nothing is in the cone or in range", () => {
    expect(assistAim(origin, { x: 1, y: 0 }, [{ x: 0, y: 100 }], 0.3, 400)).toEqual({ x: 1, y: 0 });
    expect(assistAim(origin, { x: 1, y: 0 }, [{ x: 900, y: 0 }], 0.3, 400)).toEqual({ x: 1, y: 0 });
  });
});

describe("directionOf", () => {
  it("picks the closest sprite direction", () => {
    expect(directionOf({ x: 0.2, y: -1 }, "down")).toBe("up");
    expect(directionOf({ x: -1, y: 0.4 }, "down")).toBe("left");
    expect(directionOf({ x: 1, y: 1 }, "down")).toBe("right");
  });

  it("keeps the fallback when the vector is zero", () => {
    expect(directionOf({ x: 0, y: 0 }, "left")).toBe("left");
  });
});
