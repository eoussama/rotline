import type { Color } from "excalibur";
import type { TShade } from "../src/core/shade";
import type { TLamp } from "../src/fx/lamps";

import { describe, expect, it } from "vitest";

import { inBox } from "../src/core/vec";
import { LAMPS, Lamps } from "../src/fx/lamps";



const VIEW = { left: -400, top: -400, right: 400, bottom: 400 };
const WARM = {} as Color;
const lampAt = (x: number, more: Partial<TLamp> = {}): TLamp => ({ at: { x, y: 0 }, reach: 100, color: WARM, strength: 0.5, seconds: 1, way: null, ...more });

/**
 * Lights some lamps with nothing in their way.
 *
 * @param lamps The lamps
 * @returns Them, burning
 */
function lit(...lamps: TLamp[]): Lamps {
  const all = new Lamps((): TShade => "open");

  lamps.forEach(lamp => all.light(lamp));

  return all;
}

describe("the lamps the shader lights the town by", () => {
  it("counts a fire's flickers on one spot as one lamp, as bright as they are together", () => {
    const burning = lit(lampAt(0), lampAt(0, { strength: 0.3 }), lampAt(50)).brightest(VIEW);

    expect(burning).toHaveLength(2);
    expect(burning[0]?.glow).toBeCloseTo(0.8);
    expect(burning[0]?.flare).toBeCloseTo(0.5);
  });

  it("keeps lamps apart that light another way, another color or somewhere else", () => {
    expect(lit(lampAt(0), lampAt(0, { way: 0 }), lampAt(0, { way: 1 }), lampAt(0, { color: {} as Color }), lampAt(0, { reach: 90 }), lampAt(1)).brightest(VIEW)).toHaveLength(6);
  });

  it("leaves room for a muzzle flash beside a crowd of fires", () => {
    const fires = [0, 40, 80].flatMap(x => Array.from({ length: 4 }, () => lampAt(x)));
    const burning = lit(...fires, lampAt(120, { strength: 0.2, way: 0 })).brightest(VIEW);

    expect(burning.length).toBeLessThanOrEqual(LAMPS);
    expect(burning.some(({ lamp }) => lamp.way === 0)).toBe(true);
  });

  it("lights a fire out of the car it burns in, whatever else flared up on the same spot", () => {
    const car = { left: -50, top: -20, right: 50, bottom: 20 };
    const lamps = new Lamps((at): TShade => (inBox(at, car) ? "solid" : "open"));

    lamps.light(lampAt(0, { reach: 120 }));
    lamps.brightest(VIEW);
    lamps.light(lampAt(0, { within: car, strength: 2 }));

    const [fire, blast] = lamps.brightest(VIEW);

    expect(fire?.walls.every(far => far === 100)).toBe(true);
    expect(blast?.walls.every(far => far < 20)).toBe(true);
  });

  it("leaves out what's out of view or burned down", () => {
    const lamps = lit(lampAt(0), lampAt(900), lampAt(50, { seconds: 0.1 }));

    lamps.update(0.2);

    expect(lamps.brightest(VIEW)).toHaveLength(1);
  });
});
