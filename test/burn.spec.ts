import { describe, expect, it } from "vitest";

import { ignite, stepBurn, UNBURNT } from "../src/core/burn";



describe("burning", () => {
  it("catches fire, and fresh flames keep the longer and hotter of the two", () => {
    const lit = ignite(UNBURNT, 3, 2);

    expect(lit).toEqual({ seconds: 3, perSecond: 2 });
    expect(ignite(lit, 1, 5)).toEqual({ seconds: 3, perSecond: 5 });
    expect(ignite(lit, 4, 1)).toEqual({ seconds: 4, perSecond: 2 });
  });

  it("takes damage each frame until the fire is out, never past its end", () => {
    let burn = ignite(UNBURNT, 1, 4);
    let total = 0;

    for (let frame = 0; frame < 30; frame++) {
      const step = stepBurn(burn, 0.1);

      burn = step.burn;
      total += step.damage;
    }

    expect(total).toBeCloseTo(4);
    expect(burn).toEqual(UNBURNT);
  });

  it("does nothing while not burning", () => {
    expect(stepBurn(UNBURNT, 0.5)).toEqual({ burn: UNBURNT, damage: 0 });
  });
});

describe("wildfire", () => {
  it("keeps spreading once any flames that spread have caught", () => {
    expect(ignite(UNBURNT, 2, 1, true).spreads).toBe(true);
    expect(ignite(ignite(UNBURNT, 2, 1, true), 1, 1).spreads).toBe(true);
    expect(ignite(UNBURNT, 2, 1).spreads).toBeUndefined();
  });
});
