import type { TCarFace } from "../src/core/car-marks";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { CAR_SPOTS } from "../src/content/car-spots";
import { vehicleOf, VEHICLES } from "../src/content/vehicles";
import { holeMarks, isShot, shotThrough, showMark, wearMarks } from "../src/core/car-marks";
import { pictureFor, SLANT, UPRIGHT } from "../src/core/slant";
import { distance } from "../src/core/vec";
import { CAR_PROPS } from "../src/world/cars";



const STAGES = 3;
const CARS_ABOUT = [...CAR_PROPS.values()];
const MODELS = [...CAR_SPOTS].map(([model, spots]) => [model, spots, vehicleOf(CARS_ABOUT.find(car => car.model === model)!)] as const);
const PICKUP = CAR_SPOTS.get("car-pickup")!;
const { build: { size: SIZE } } = VEHICLES.pickup;
const RIGHT = 0;
// The way a bullet flies into the right side of a car that points right, and into its left.
const UP: TVec = { x: 0, y: -1 };
const DOWN: TVec = { x: 0, y: 1 };

/**
 * Lists the sides of a pickup some holes are in.
 *
 * @param holes The holes
 * @returns The sides, one for each
 */
function sidesShot(holes: number): TCarFace[] {
  return PICKUP.filter((_, index) => isShot(holes, index)).map(({ face }) => face);
}

describe("the spots on cars that marks go on", () => {
  it("are known for every car there is", () => {
    expect(new Set(CAR_SPOTS.keys())).toEqual(new Set(CARS_ABOUT.map(({ model }) => model)));
  });

  it.each(MODELS)("are on every side of a %s that shows much, few enough for their holes to count in one number", (_, spots) => {
    expect(spots.length).toBeLessThanOrEqual(32);

    for (const face of ["top", "right", "left"]) {
      expect(spots.filter(spot => spot.face === face).length, face).toBe(8);
    }
  });
});

describe("the marks a car gets as it wears", () => {
  it("are the same for the same dice, and others for others", () => {
    expect(wearMarks(PICKUP, STAGES, 7)).toEqual(wearMarks(PICKUP, STAGES, 7));
    expect(wearMarks(PICKUP, STAGES, 7)).not.toEqual(wearMarks(PICKUP, STAGES, 8));
  });

  it.each(MODELS)("add to those a %s has already, soot only once it's worse, and never a hole, which only bullets leave", (_, spots) => {
    const marks = wearMarks(spots, STAGES, 3);
    const counts = [1, 2, 3].map(stage => marks.filter(mark => mark.stage <= stage).length);

    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(counts[0]!);
    expect(counts[2]).toBeGreaterThan(counts[1]!);
    expect(marks.filter(({ kind, stage }) => kind === "soot" && stage === 1)).toEqual([]);
    expect(marks.some(({ kind }) => kind === "soot")).toBe(true);
    expect(marks.filter(({ kind }) => kind === "hole")).toEqual([]);
  });

  it.each(MODELS)("never reach past the panel they're on on a %s, and nor do holes", (_, spots) => {
    for (let seed = 0; seed < 40; seed++) {
      for (const { kind, at, up, out, reach } of [...wearMarks(spots, STAGES, seed), ...holeMarks(spots, seed)]) {
        const near = spots.filter(({ face }) => (face === "top") === (out === null)).filter((spot) => {
          const off = Math.hypot(distance(spot, at), spot.up - up);

          return off + reach <= spot.room + 0.01;
        });

        expect(near.length, `${kind} at ${at.x}, ${at.y}, ${up}`).toBeGreaterThan(0);
      }
    }
  });

  it("turn with it: on the side that faces the viewer, and never on the one that faces away", () => {
    const side = { kind: "dent", at: { x: 20, y: 27 }, up: 20, out: { x: 0, y: 1 }, reach: 6, shape: 0 } as const;

    // Pointing right, its right side faces the viewer, and pointing left, away.
    expect(showMark(side, 0)).toEqual({ at: { x: 20, y: 27 * SLANT - 20 * UPRIGHT }, width: 1, opacity: 1 });
    expect(showMark(side, Math.PI)).toBeNull();
    expect(showMark({ ...side, out: null }, Math.PI)?.at.x).toBeCloseTo(-20);
  });

  it("fade as their side turns away, before they're gone", () => {
    const side = { kind: "dent", at: { x: 0, y: 27 }, up: 20, out: { x: 0, y: 1 }, reach: 6, shape: 0 } as const;
    const solid = [0, 0.8, 1.2, 1.4].map(heading => showMark(side, heading)?.opacity ?? 0);

    expect(solid).toEqual([...solid].sort((a, b) => b - a));
    expect(solid[0]).toBe(1);
    expect(solid[3]).toBeLessThan(0.2);
  });
});

describe("bullets going into a car", () => {
  /**
   * Shoots a pickup a number of times at the same place.
   *
   * @param times How often
   * @param at Where each is stopped, from its middle, with its front along x
   * @param way The way they fly
   * @param heading The way it points
   * @returns The holes, after each shot
   */
  function shoot(times: number, at: TVec, way: TVec, heading = RIGHT): number[] {
    const holes = [0];

    for (let shot = 0; shot < times; shot++) {
      holes.push(shotThrough(PICKUP, holes.at(-1)!, { at, way }, SIZE, heading));
    }

    return holes;
  }

  it("leave a hole each, near where they went in", () => {
    const [, first = 0, second = 0] = shoot(2, { x: 28, y: 27 }, UP);

    expect(sidesShot(first)).toEqual(["right"]);
    expect(PICKUP.filter((_, index) => isShot(first, index))[0]!.x).toBeCloseTo(28, -1);
    expect(sidesShot(second)).toEqual(["right", "right"]);
  });

  it("go into the side they came from, and now and then on top", () => {
    for (const [face, hit, way] of [["right", { x: 0, y: 27 }, UP], ["front", { x: 62, y: 4 }, { x: -1, y: 0 }]] as const) {
      const heading = face === "front" ? Math.PI / 2 : 0;
      const sides = sidesShot(shoot(4, hit, way, heading).at(-1)!);

      expect(new Set(sides)).toEqual(new Set([face, "top"]));
      expect(sides.filter(side => side === face).length).toBe(3);
    }
  });

  it("show on top more often than not when that side faces away", () => {
    const sides = sidesShot(shoot(3, { x: 0, y: -27 }, DOWN).at(-1)!);

    expect(sides.filter(side => side === "top").length).toBe(2);
    expect(sides).toContain("left");
  });

  it("riddle it in the end, and leave no more", () => {
    const holes = shoot(40, { x: 0, y: 27 }, UP);
    const all = sidesShot(holes.at(-1)!);

    expect(all.length).toBe(16);
    expect(holes.at(-1)).toBe(holes.at(-2));
    expect(Number.isSafeInteger(holes.at(-1))).toBe(true);
  });

  it("never leave any on another side", () => {
    expect(new Set(sidesShot(shoot(40, { x: 0, y: -27 }, DOWN).at(-1)!))).toEqual(new Set(["top", "left"]));
  });

  it("go into the side they came through, however near a corner they're stopped and however far in", () => {
    const side = Math.SQRT1_2;

    // Six units in from its right side and its front at once, and flying across the car, along it, and slanting in.
    expect(sidesShot(shoot(1, { x: 56, y: 21 }, UP).at(-1)!)).toEqual(["right"]);
    expect(sidesShot(shoot(1, { x: 56, y: 21 }, { x: -1, y: 0 }, Math.PI / 2).at(-1)!)).toEqual(["front"]);
    expect(sidesShot(shoot(1, { x: 50, y: 24 }, { x: -side, y: -side }).at(-1)!)).toEqual(["right"]);
    expect(sidesShot(shoot(1, { x: -56, y: 21 }, { x: 1, y: 0 }, -Math.PI / 2).at(-1)!)).toEqual(["back"]);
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
