import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { carMarks, showMark } from "../src/core/car-marks";
import { pictureFor, SLANT, UPRIGHT } from "../src/core/slant";



const STAGES = 3;
const MAKES = VEHICLE_IDS.map(id => [id, VEHICLES[id]] as const);
const { body: PICKUP, build: { size: SIZE } } = VEHICLES.pickup;

describe("the marks a car gets as it wears", () => {
  it("are the same for the same dice, and others for others", () => {
    expect(carMarks(PICKUP, SIZE, STAGES, 7)).toEqual(carMarks(PICKUP, SIZE, STAGES, 7));
    expect(carMarks(PICKUP, SIZE, STAGES, 7)).not.toEqual(carMarks(PICKUP, SIZE, STAGES, 8));
  });

  it.each(MAKES)("add to those a %s has already, and soot only spreads once it's worse", (_, { body, build: { size } }) => {
    const marks = carMarks(body, size, STAGES, 3);
    const counts = [1, 2, 3].map(stage => marks.filter(mark => mark.stage <= stage).length);

    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]!);
    expect(counts[2]).toBeGreaterThan(counts[1]!);
    expect(marks.filter(({ kind, stage }) => kind === "soot" && stage === 1)).toEqual([]);
    expect(marks.some(({ kind }) => kind === "soot")).toBe(true);
  });

  it.each(MAKES)("stay on a %s, and none hangs over an edge it needn't", (_, { body, build: { size } }) => {
    for (const { at, up, out, reach } of carMarks(body, size, STAGES, 11)) {
      expect(Math.abs(at.x)).toBeLessThanOrEqual(size.length / 2);
      expect(Math.abs(at.y)).toBeLessThanOrEqual(size.width / 2);
      expect(up).toBeGreaterThan(0);

      if (!out) {
        expect(body.tops.some(({ from, to, aside }) => at.x - reach >= Math.min(from, (from + to) / 2 - reach) && at.x + reach <= Math.max(to, (from + to) / 2 + reach) && Math.abs(at.y) <= aside)).toBe(true);
      }
    }
  });

  it("turn with it: on the side that faces the viewer, and never on the one that faces away", () => {
    const side = { kind: "dent", stage: 1, at: { x: 20, y: 27 }, up: 20, out: { x: 0, y: 1 }, reach: 6, shape: 0 } as const;

    // Pointing right, its right side faces the viewer, and pointing left, away.
    expect(showMark(side, 0)).toEqual({ at: { x: 20, y: 27 * SLANT - 20 * UPRIGHT }, width: 1, opacity: 1 });
    expect(showMark(side, Math.PI)).toBeNull();
    expect(showMark({ ...side, out: null }, Math.PI)?.at.x).toBeCloseTo(-20);
  });

  it("fade as their side turns away, before they're gone", () => {
    const side = { kind: "dent", stage: 1, at: { x: 0, y: 27 }, up: 20, out: { x: 0, y: 1 }, reach: 6, shape: 0 } as const;
    const solid = [0, 0.8, 1.2, 1.4].map(heading => showMark(side, heading)?.opacity ?? 0);

    expect(solid).toEqual([...solid].sort((a, b) => b - a));
    expect(solid[0]).toBe(1);
    expect(solid[3]).toBeLessThan(0.2);
  });
});

describe("picking the picture of something that points any way", () => {
  it("takes the one that points so, not turned", () => {
    for (let index = 0; index < 32; index++) {
      const picture = pictureFor((index / 32) * Math.PI * 2, 32);

      expect(picture.index).toBe(index);
      expect(picture.turn).toBeCloseTo(0);
    }
  });

  it("goes round either way", () => {
    expect(pictureFor(-Math.PI / 2, 32).index).toBe(24);
    expect(pictureFor(Math.PI * 2 - 0.01, 32).index).toBe(0);
    expect(pictureFor(-0.01, 32).index).toBe(0);
  });

  it("turns the nearest a little toward the way it points, never by more than half a picture's worth on the ground", () => {
    for (let heading = -4; heading < 4; heading += 0.037) {
      const { heading: drawn, turn } = pictureFor(heading, 32);

      expect(Math.sign(Math.round(turn * 1e6)) * Math.sign(Math.round((heading - drawn) * 1e6))).toBeGreaterThanOrEqual(0);
      expect(Math.abs(turn)).toBeLessThan((Math.PI / 32) / SLANT);
    }
  });
});
