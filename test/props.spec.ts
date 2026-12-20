import type { TPropSpec } from "../src/core/props";

import { describe, expect, it } from "vitest";

import { propFrame, turnedProp } from "../src/core/props";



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
