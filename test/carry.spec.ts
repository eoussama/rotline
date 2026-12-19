import { describe, expect, it } from "vitest";

import { setDownSpots } from "../src/core/carry";



describe("setting a carried prop down", () => {
  it("tries straight ahead at arm's length first", () => {
    const [first] = setDownSpots({ x: 100, y: 100 }, { x: 1, y: 0 }, 20);

    expect(first?.x).toBeCloseTo(120);
    expect(first?.y).toBeCloseTo(100);
  });

  it("falls back to either side, closer in, then behind", () => {
    const spots = setDownSpots({ x: 0, y: 0 }, { x: 1, y: 0 }, 20);

    expect(spots[1]?.y).toBeGreaterThan(0);
    expect(spots[2]?.y).toBeLessThan(0);
    expect(Math.hypot(spots[5]?.x ?? 0, spots[5]?.y ?? 0)).toBeCloseTo(14);
    expect(spots.at(-1)?.x).toBeLessThan(0);
  });
});
