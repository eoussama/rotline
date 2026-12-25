import type { TCarWorks } from "../src/core/car-parts";

import { describe, expect, it } from "vitest";

import { fitted, lackText, rollWorks, WHOLE_WORKS } from "../src/core/car-parts";
import { seededRandom } from "../src/core/random";



const GUTTED: TCarWorks = { flats: 0, engine: false, fuel: 0.4 };
const STUCK: TCarWorks = { flats: 2, engine: true, fuel: 0 };

describe("what a car has of all it takes to go", () => {
  const random = seededRandom(7);
  const left = Array.from({ length: 4000 }, () => rollWorks(random));

  it("leaves few cars about town ready to go, and none short of everything", () => {
    const ready = left.filter(works => lackText(works) === null).length / left.length;

    expect(ready).toBeGreaterThan(0.12);
    expect(ready).toBeLessThan(0.2);
    expect(left.every(({ flats, engine, fuel }) => engine || (flats === 0 && fuel > 0))).toBe(true);
    expect(Math.max(...left.map(({ fuel }) => fuel))).toBeLessThan(0.8);
  });

  it("takes as many rolls whatever comes of them", () => {
    const [one, other] = [seededRandom(3), seededRandom(3)];

    for (let roll = 0; roll < 50; roll++) {
      rollWorks(one);
      [0, 1, 2].forEach(() => other());
      expect(one()).toBe(other());
    }
  });

  it("says what it's short of", () => {
    expect(lackText(WHOLE_WORKS)).toBeNull();
    expect(lackText(GUTTED)).toBe("Needs an engine");
    expect(lackText(STUCK)).toBe("Needs two tires and gas");
    expect(lackText({ ...STUCK, flats: 1 })).toBe("Needs a tire and gas");
    expect(lackText({ ...STUCK, flats: 0 })).toBe("Needs gas");
    expect(lackText({ ...STUCK, fuel: 0.1 })).toBe("Needs two tires");
  });

  it("goes once it has got it all, and takes nothing it has no room for", () => {
    const tired = fitted(STUCK, { part: "tire", count: 1 })!;

    expect(tired).toEqual({ ...STUCK, flats: 1 });

    const shod = fitted(tired, { part: "tire", count: 2 })!;

    expect(shod).toEqual({ ...STUCK, flats: 0 });
    expect(fitted(shod, { part: "tire", count: 1 })).toBeNull();
    expect(lackText(fitted(shod, { part: "fuel", count: 1 })!)).toBeNull();
    expect(lackText(fitted(GUTTED, { part: "engine", count: 1 })!)).toBeNull();
    expect(fitted(WHOLE_WORKS, { part: "engine", count: 1 })).toBeNull();
    expect(fitted(WHOLE_WORKS, { part: "fuel", count: 1 })).toBeNull();
    // Never more than a tank, however little room is left in it.
    expect(fitted({ ...WHOLE_WORKS, fuel: 0.9 }, { part: "fuel", count: 1 })?.fuel).toBe(1);
  });
});
