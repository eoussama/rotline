import { describe, expect, it } from "vitest";

import { dragView, lookWithin } from "../src/core/looking";



describe("dragging the town about", () => {
  it("holds the spot under a finger, so the view goes the other way", () => {
    expect(dragView({ x: 100, y: 80 }, { x: 130, y: 60 }, null)).toEqual({ by: { x: -30, y: 20 }, closer: 1 });
  });

  it("is carried and spread by two fingers between them", () => {
    const { by, closer } = dragView({ x: 100, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 0 });

    expect(by.x).toBe(-50);
    expect(closer).toBe(2);
  });

  it("never blows up as the fingers meet", () => {
    expect(dragView({ x: 0, y: 0 }, { x: 240, y: 0 }, { x: 1, y: 0 }).closer).toBeLessThan(11);
    expect(dragView({ x: 240, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }).closer).toBeCloseTo(0.1);
  });
});

describe("where the view can go", () => {
  const edges = { left: 0, top: -100, right: 1000, bottom: 500 };

  it("stops with its side at the town's edge", () => {
    expect(lookWithin({ x: -400, y: 200 }, { width: 400, height: 200 }, edges)).toEqual({ x: 200, y: 200 });
    expect(lookWithin({ x: 2000, y: 2000 }, { width: 400, height: 200 }, edges)).toEqual({ x: 800, y: 400 });
    expect(lookWithin({ x: 500, y: 100 }, { width: 400, height: 200 }, edges)).toEqual({ x: 500, y: 100 });
  });

  it("stays in the middle of a town that's all in view", () => {
    expect(lookWithin({ x: 0, y: 0 }, { width: 3000, height: 200 }, edges)).toEqual({ x: 500, y: 0 });
  });
});
