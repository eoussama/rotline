import type { TPropSpec } from "../src/core/props";

import { describe, expect, it } from "vitest";

import { baseParts, propCatalog, propFrame, tileCover, turnedProp, writeSteps } from "../src/core/props";
import { frontSteps } from "../tools/sprite-baker/steps";



/**
 * A 64 by 32 pixel prop, its base the lower half of its image, with a shadow baked 4 pixels left of
 * it and 2 down.
 */
const BLOCK: TPropSpec = {
  name: "block",
  image: "block.png",
  width: 64,
  height: 32,
  solid: true,
  low: true,
  flat: false,
  foot: { x: 0, y: 0.5, w: 1, h: 0.5 },
  steps: [],
  shadowOffset: { x: -4, y: 2 },
  shadow: "block-shadow.png",
};

describe("props", () => {
  it("stands a prop with its base's middle on a point", () => {
    const frame = propFrame(BLOCK, { x: 100, y: 200 }, 32);

    expect(frame?.base).toEqual({ left: 84, top: 196, right: 116, bottom: 204 });
    expect(frame?.body).toEqual({ left: 84, top: 188, right: 116, bottom: 204 });
    expect(frame?.image).toEqual({ x: 84, y: 204 });
    expect(frame?.shadow).toEqual({ x: 82, y: 189 });
  });

  it("can't stand a prop without a base", () => {
    expect(propFrame({ ...BLOCK, foot: null }, { x: 0, y: 0 }, 32)).toBeNull();
  });

  it("turns a prop baked more than one way to its next turn, and back round to the first", () => {
    const baked = new Set(["barrier-0", "barrier-1"]);
    const has = (name: string): boolean => baked.has(name);

    expect(turnedProp("barrier-0", has)).toBe("barrier-1");
    expect(turnedProp("barrier-1", has)).toBe("barrier-0");
  });

  it("doesn't turn a prop baked only one way", () => {
    expect(turnedProp("cinder-block", () => true)).toBeNull();
    expect(turnedProp("pipes-1", name => name === "pipes-1")).toBeNull();
  });
});

describe("a building's stepped front", () => {
  // A front 400 pixels wide and 200 deep, standing on row 300: its right half stands 80 back.
  const row = (column: number): number => (column < 200 ? 300 : 220);
  const lowest = Array.from({ length: 400 }, (_, column) => row(column));
  const base = { left: 10, top: 20, right: 16, bottom: 23 };

  it("is found from how low its picture reaches", () => {
    expect(frontSteps(lowest, 300, 200)).toEqual([{ from: 0.5, to: 1, back: 0.4 }]);
    expect(frontSteps(lowest.map(() => 300), 300, 200)).toEqual([]);
  });

  it("leaves out steps too shallow to tell, and gaps between walls too narrow for a body", () => {
    expect(frontSteps(lowest.map(at => (at === 220 ? 290 : at)), 300, 200)).toEqual([]);
    expect(frontSteps(lowest.map((_, column) => (column > 180 && column < 220 ? 220 : 300)), 300, 200)).toEqual([]);
    expect(frontSteps(lowest.map((_, column) => (column > 150 && column < 250 ? 220 : 300)), 300, 200)).toHaveLength(1);
  });

  it("splits its base into boxes, each as deep as its part of the building", () => {
    expect(baseParts({ steps: [] }, base)).toEqual([base]);
    expect(baseParts({ steps: [{ from: 0.5, to: 1, back: 0.5 }] }, base)).toEqual([{ ...base, right: 13 }, { ...base, left: 13, bottom: 21.5 }]);
    expect(baseParts({ steps: [{ from: 0, to: 0.25, back: 0.5 }, { from: 0.25, to: 0.5, back: 0.25 }] }, base).map(({ left, right }) => right - left)).toEqual([1.5, 1.5, 3]);
  });

  it("covers each tile by the parts over it together", () => {
    const parts = baseParts({ steps: [{ from: 0.75, to: 1, back: 0.5 }] }, base);

    expect(tileCover(parts, { x: 10, y: 20 })).toBe(1);
    // Half of it stands to the front, and half stands back.
    expect(tileCover(parts, { x: 14, y: 22 })).toBe(0.5);
    expect(tileCover(parts, { x: 15, y: 22 })).toBe(0);
    expect(tileCover([base], { x: 20, y: 20 })).toBe(0);
  });

  it("is written down in the tileset and read back the same", () => {
    const steps = [{ from: 0, to: 0.13, back: 0.62 }, { from: 0.5, to: 1, back: 0.4 }];
    const catalog = propCatalog([{ id: 0, image: "house.png", properties: [{ name: "prop", value: "house" }, { name: "steps", value: writeSteps(steps) }] }]);

    expect(catalog.get("house")?.steps).toEqual(steps);
    expect(propCatalog([{ id: 0, image: "box.png", properties: [{ name: "prop", value: "box" }] }]).get("box")?.steps).toEqual([]);
  });
});
