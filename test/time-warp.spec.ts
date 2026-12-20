import { describe, expect, it } from "vitest";

import { stepWarps, warp, warpDepth, warpedSpeed, warpSpeed } from "../src/core/time-warp";



describe("time warps", () => {
  const slowMotion = { speed: 0.2, hold: 0.5, ease: 0.4 };
  const hitStop = { speed: 0.05, hold: 0.06, ease: 0 };

  it("holds at its speed, then eases smoothly back to full speed", () => {
    const start = warp(slowMotion);

    expect(warpSpeed(start)).toBe(0.2);
    expect(warpSpeed({ ...start, age: 0.49 })).toBe(0.2);
    expect(warpSpeed({ ...start, age: 0.7 })).toBeCloseTo(0.6);
    expect(warpSpeed({ ...start, age: 0.9 })).toBe(1);
  });

  it("snaps back at once without an ease", () => {
    expect(warpSpeed({ ...warp(hitStop), age: 0.06 })).toBe(1);
  });

  it("runs the world at the slowest warp, and at full speed with none", () => {
    expect(warpedSpeed([])).toBe(1);
    expect(warpedSpeed([warp(slowMotion), warp(hitStop)])).toBe(0.05);
  });

  it("never lets a later, shallower warp speed the world up", () => {
    const deep = { ...warp(slowMotion), age: 0.1 };

    expect(warpedSpeed([deep, warp({ speed: 0.6, hold: 1, ease: 0 })])).toBe(0.2);
  });

  it("ages on real time, so two hit-stops close together end when the later one does", () => {
    let warps = stepWarps([warp(hitStop)], 0.03);

    warps = [...warps, warp(hitStop)];
    warps = stepWarps(warps, 0.04);

    expect(warpedSpeed(warps)).toBe(0.05);
    warps = stepWarps(warps, 0.03);
    expect(warps).toEqual([]);
    expect(warpedSpeed(warps)).toBe(1);
  });

  it("drops a warp once it has eased back, even while the world stands still", () => {
    expect(stepWarps([warp(slowMotion)], 0.95)).toEqual([]);
  });

  it("deepens sounds only through slow-motion moments", () => {
    expect(warpDepth([warp(hitStop)])).toBe(0);
    expect(warpDepth([warp(slowMotion, true), warp(hitStop)])).toBeCloseTo(0.8);
    expect(warpDepth([])).toBe(0);
  });
});
