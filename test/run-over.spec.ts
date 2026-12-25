import type { TCarBuild, TMotion } from "../src/core/driving";
import type { TBody } from "../src/core/run-over";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { VEHICLES } from "../src/content/vehicles";
import { driveCar, onCar } from "../src/core/driving";
import { runOver } from "../src/core/run-over";
import { length } from "../src/core/vec";



const FRAME = 1 / 60;
const ALL = (): boolean => true;
const { pickup: { build: PICKUP }, truck: { build: TRUCK } } = VEHICLES;

/**
 * Has a car go right at some speed.
 *
 * @param speed How fast
 * @param spin How fast it turns
 * @returns How it moves
 */
function going(speed: number, spin = 0): TMotion {
  return { at: { x: 400, y: 300 }, heading: 0, velocity: { x: speed, y: 0 }, spin, fuel: 1 };
}

/**
 * Stands someone somewhere about a car that points right.
 *
 * @param spot Where, over the ground from its middle
 * @param like What else is so of them, by default a walker's
 * @returns Them
 */
function body(spot: TVec, like: Partial<TBody> = {}): TBody {
  return { at: onCar(going(0), spot), radius: 9, mass: 1, ...like };
}

/**
 * Has a car push on through a crowd that keeps pressing against its nose.
 *
 * @param build How it drives
 * @param count How many
 * @returns How fast it goes after a while
 */
function press(build: TCarBuild, count: number): number {
  let motion = going(40);

  for (let time = 0; time < 3; time += FRAME) {
    const { at } = motion;
    const crowd = Array.from({ length: count }, (_, index) => ({ ...body({ x: build.size.length / 2 + 4, y: (index - count / 2) * 5 }), at: { x: at.x + build.size.length / 2 + 4, y: at.y + (index - count / 2) * 5 } }));

    motion = runOver(driveCar(motion, { move: { x: 1, y: 0 }, keys: false, handbrake: false }, build, { hold: 1, around: () => ({ blocks: [], gives: [], cars: [] }) }, FRAME).motion, build, crowd, ALL, FRAME).motion;
  }

  return length(motion.velocity);
}

describe("driving into zombies", () => {
  const ahead = PICKUP.size.length / 2 + 4;

  it("strikes whoever is right ahead, and sends them the way it goes", () => {
    const walker = body({ x: ahead, y: 0 });
    const { motion, struck: [hit, ...more] } = runOver(going(300), PICKUP, [walker, body({ x: ahead + 40, y: 0 }), body({ x: 0, y: PICKUP.size.width / 2 + 30 })], ALL, FRAME);

    expect(more).toEqual([]);
    expect(hit!.body).toBe(walker);
    expect(hit!.speed).toBeCloseTo(300, 0);
    expect(hit!.way.x).toBeCloseTo(1);
    expect(motion.velocity.x).toBeLessThan(300);
    expect(motion.velocity.x).toBeGreaterThan(260);
  });

  it("sends whoever it clips off to that side", () => {
    const { struck: [left, right] } = runOver(going(300), PICKUP, [body({ x: ahead - 2, y: -PICKUP.size.width / 2 - 2 }), body({ x: ahead - 2, y: PICKUP.size.width / 2 + 2 })], ALL, FRAME);

    expect(left!.way.y).toBeLessThan(-0.05);
    expect(right!.way.y).toBeGreaterThan(0.05);
  });

  it("does no harm to those it only passes, that press against it as it stands, or that it just struck", () => {
    const beside = body({ x: 0, y: PICKUP.size.width / 2 + 4 });

    expect(runOver(going(300), PICKUP, [beside], ALL, FRAME)).toEqual({ motion: going(300), struck: [] });
    expect(runOver(going(0), PICKUP, [body({ x: ahead, y: 0 })], ALL, FRAME)).toEqual({ motion: going(0), struck: [] });
    expect(runOver(going(300), PICKUP, [body({ x: ahead, y: 0 })], () => false, FRAME).struck).toEqual([]);
  });

  it("strikes with its tail as it swings round", () => {
    const { struck: [hit] } = runOver(going(0, -4), PICKUP, [body({ x: -PICKUP.size.length / 2 + 4, y: PICKUP.size.width / 2 + 4 })], ALL, FRAME);

    expect(hit!.speed).toBeGreaterThan(100);
    expect(hit!.way.y).toBeGreaterThan(0.5);
  });

  it("loses more of its speed to heavier ones, and less in a heavier car", () => {
    const left = (build: TCarBuild, mass: number): number => runOver(going(300), build, [body({ x: build.size.length / 2 + 4, y: 0 }, { mass })], ALL, FRAME).motion.velocity.x;

    expect(left(PICKUP, 3.5)).toBeLessThan(left(PICKUP, 1));
    expect(left(PICKUP, 10)).toBeLessThan(180);
    expect(left(TRUCK, 3.5)).toBeGreaterThan(left(PICKUP, 3.5));
  });

  it("is all but stopped by a crowd it hasn't the speed for, sooner in a lighter car", () => {
    expect(press(PICKUP, 1)).toBeGreaterThan(70);
    expect(press(PICKUP, 8)).toBeLessThan(60);
    expect(press(PICKUP, 8)).toBeGreaterThan(5);
    expect(press(TRUCK, 8)).toBeGreaterThan(press(PICKUP, 8) * 0.9);
  });
});
