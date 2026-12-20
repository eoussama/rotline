import { describe, expect, it } from "vitest";

import { middleOf, spreadZoom, strayed } from "../src/core/coop";



describe("strayed", () => {
  it("holds back a standing player who walked away past the leash", () => {
    expect(strayed([{ x: 0, y: 0 }, { x: 390, y: 0 }], [{ x: 0, y: 0 }, { x: 430, y: 0 }], [true, true], 400)).toEqual([false, true]);
  });

  it("lets a player walk back toward a partner, even past the leash", () => {
    expect(strayed([{ x: 0, y: 0 }, { x: 500, y: 0 }], [{ x: 0, y: 0 }, { x: 480, y: 0 }], [true, true], 400)).toEqual([false, false]);
  });

  it("lets the standing walk away from the downed and the out", () => {
    expect(strayed([{ x: 0, y: 0 }, { x: 390, y: 0 }], [{ x: 0, y: 0 }, { x: 600, y: 0 }], [false, true], 400)).toEqual([false, false]);
  });
});

describe("middleOf", () => {
  it("finds the middle of the group", () => {
    expect(middleOf([{ x: 0, y: 0 }, { x: 100, y: 40 }])).toEqual({ x: 50, y: 20 });
    expect(middleOf([{ x: 7, y: 9 }])).toEqual({ x: 7, y: 9 });
  });
});

describe("spreadZoom", () => {
  const zoom = { from: 160, span: 900, least: 0.62 };

  it("keeps the zoom up close, and zooms out as players spread, never past the least", () => {
    expect(spreadZoom(100, zoom)).toBe(1);
    expect(spreadZoom(400, zoom)).toBeLessThan(1);
    expect(spreadZoom(5000, zoom)).toBe(0.62);
  });
});
