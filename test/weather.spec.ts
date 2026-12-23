import { describe, expect, it } from "vitest";

import { WEATHERS } from "../src/content/weather";
import { boltGlow, NO_LIGHTNING, stepLightning, weatherOf } from "../src/core/weather";



describe("weather", () => {
  it("is the same for the same town, and every kind comes up", () => {
    const seen = Array.from({ length: 400 }, (_, seed) => weatherOf(seed));

    expect(weatherOf(7)).toBe(weatherOf(7));
    expect(new Set(seen)).toEqual(new Set(Object.keys(WEATHERS)));
    expect(seen.filter(id => id === "clear").length).toBeGreaterThan(seen.filter(id => id === "storm").length);
  });

  it("strikes lightning every so often, each a double flash that fades", () => {
    let lightning = NO_LIGHTNING;
    let strikes = 0;

    for (let step = 0; step < 1000; step++) {
      lightning = stepLightning(lightning, 9, 0.1, () => 0.5);
      strikes += lightning.since === 0 ? 1 : 0;
    }

    // The first after 6 seconds, then one every 13.5.
    expect(strikes).toBeGreaterThanOrEqual(7);
    expect(strikes).toBeLessThanOrEqual(8);

    expect(boltGlow(0)).toBe(1);
    expect(boltGlow(0.16)).toBeLessThan(boltGlow(0.17));
    expect(boltGlow(2)).toBe(0);
    expect(boltGlow(NO_LIGHTNING.since)).toBe(0);
  });
});
