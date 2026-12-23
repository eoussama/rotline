import { describe, expect, it } from "vitest";

import { colorShift } from "../src/core/color-vision";



/**
 * Shifts a color.
 *
 * @param vision How the player sees
 * @param color The color
 * @returns The color shown
 */
function shown(vision: Parameters<typeof colorShift>[0], color: readonly [number, number, number]): number[] {
  return colorShift(vision).map(([red, green, blue]) => red * color[0] + green * color[1] + blue * color[2]);
}

describe("colors shifted for how the player sees them", () => {
  it("stay as they are for those who see them all", () => {
    expect(shown("full", [0.2, 0.5, 0.9])).toEqual([0.2, 0.5, 0.9]);
  });

  it("leave grays gray", () => {
    for (const vision of ["protan", "deutan", "tritan"] as const) {
      shown(vision, [0.4, 0.4, 0.4]).forEach(part => expect(part).toBeCloseTo(0.4, 3));
    }
  });

  it("set red and green apart in blue, which those who take one for the other still see", () => {
    for (const vision of ["protan", "deutan"] as const) {
      const [, , red = 0] = shown(vision, [0.8, 0.2, 0.2]);
      const [, , green = 0] = shown(vision, [0.2, 0.8, 0.2]);

      expect(red - green).toBeGreaterThan(0.3);
    }
  });
});
