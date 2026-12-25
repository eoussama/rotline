import type { TDriverAsks, TMotion, TRoad } from "../src/core/driving";

import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { driveCar, slowDown } from "../src/core/driving";
import { distance, shortestTurn } from "../src/core/vec";
import { CarReckoning } from "../src/net/course";



const FRAME = 1 / 60;
const CAR = 7;
/** How many orders the host's word on one is behind, and how often it comes, in orders */
const BEHIND = 9;
const EVERY = 3;
const OPEN: TRoad = { hold: 1, around: () => ({ blocks: [], gives: [], cars: [] }) };
const STILL: TMotion = { at: { x: 0, y: 0 }, heading: 0, velocity: { x: 0, y: 0 }, spin: 0, fuel: 1 };

/**
 * What the driver asks with an order: off to the right, a slide on the handbrake, then weaving.
 *
 * @param order The order's number
 * @returns It
 */
function asks(order: number): TDriverAsks {
  const time = order * FRAME;
  const way = time < 1 ? 0 : time < 2 ? 0.9 : time < 2.6 ? 1.6 : time < 4 ? 0.2 : Math.sin(time * 1.7) * 1.2;

  return { move: { x: Math.cos(way), y: Math.sin(way) }, keys: false, handbrake: time > 2.1 && time < 2.5 };
}

/**
 * Drives a car on its driver's device and on the host, where something else becomes of it.
 *
 * @param make The car's make
 * @param differs What becomes of it on the host after an order: how it moves then, by how it moved before and after it
 * @param count How many orders it's driven for
 * @param from How it moves at first
 * @returns How far it is from the host's after each order, its place and the way it points, and the farthest it jumped
 */
function drive(make: typeof VEHICLE_IDS[number], differs: (order: number, before: TMotion, after: TMotion) => TMotion, count = 360, from = STILL): { readonly off: readonly number[]; readonly turned: readonly number[]; readonly jumped: number } {
  const { build } = VEHICLES[make];
  const step = (motion: TMotion, order: number): TMotion => driveCar(motion, asks(order), build, OPEN, FRAME).motion;
  const host = Array.from({ length: count }).reduce<TMotion[]>((all, _, order) => [...all, differs(order, all.at(-1)!, step(all.at(-1)!, order))], [from]).slice(1);
  const reckoning = new CarReckoning();
  const [off, turned]: [number[], number[]] = [[], []];
  let now = from;
  let jumped = 0;

  for (let order = 0; order < count; order++) {
    const { [order - BEHIND]: told } = host;

    if (told && order % EVERY === 0) {
      now = reckoning.hear(order - BEHIND, CAR, told, now) ?? now;
    }

    const eased = reckoning.ease(now, FRAME);

    jumped = Math.max(jumped, distance(now.at, eased.at));
    now = step(eased, order);
    reckoning.note(order, CAR, now);
    off.push(distance(now.at, host[order]!.at));
    turned.push(Math.abs(shortestTurn(now.heading - host[order]!.heading)));
  }

  return { off, turned, jumped };
}

describe("keeping a car true to the host's word", () => {
  it.each(VEHICLE_IDS)("leaves a %s alone that goes there as it does here", (make) => {
    const { off, turned, jumped } = drive(make, (_, _before, after) => after);

    expect(Math.max(...off)).toBeLessThan(0.001);
    expect(Math.max(...turned)).toBeLessThan(0.0001);
    expect(jumped).toBeLessThan(0.001);
  });

  it.each(VEHICLE_IDS)("has a %s that lost speed only there back where it should be within half a second, for good", (make) => {
    for (const at of [80, 130, 150, 240]) {
      const { off, turned, jumped } = drive(make, (order, _, after) => (order === at ? slowDown(after, 0.35) : after));

      expect(Math.max(...off)).toBeGreaterThan(3);
      expect(Math.max(...off.slice(at + BEHIND + 30))).toBeLessThan(0.5);
      expect(Math.max(...turned.slice(at + BEHIND + 30))).toBeLessThan(0.002);
      expect(jumped).toBeLessThan(4);
    }
  });

  it.each(VEHICLE_IDS)("makes up for orders of a %s the host never got", (make) => {
    for (const at of [80, 130, 150, 240]) {
      const { off, turned } = drive(make, (order, before, after) => (order >= at && order < at + 3 ? before : after));

      expect(Math.max(...off)).toBeGreaterThan(3);
      expect(Math.max(...off.slice(at + BEHIND + 30))).toBeLessThan(0.5);
      expect(Math.max(...turned.slice(at + BEHIND + 30))).toBeLessThan(0.002);
    }
  });

  it("has a car filled up by someone else go on what it's got there", () => {
    const { off } = drive("pickup", (order, _, after) => (order === 130 ? { ...after, fuel: 1 } : after), 240, { ...STILL, fuel: 0.012 });

    expect(Math.max(...off)).toBeGreaterThan(3);
    expect(Math.max(...off.slice(130 + BEHIND + 30))).toBeLessThan(0.5);
  });

  it("puts a car at once where the host has it when that's far off", () => {
    const reckoning = new CarReckoning();

    reckoning.note(1, CAR, STILL);
    reckoning.hear(1, CAR, { ...STILL, at: { x: 900, y: 0 }, heading: 2 }, STILL);

    expect(reckoning.ease(STILL, FRAME)).toEqual({ ...STILL, at: { x: 900, y: 0 }, heading: 2 });
    expect(reckoning.owed).toEqual({ at: { x: 0, y: 0 }, heading: 0 });
  });

  it("turns it the short way round", () => {
    const reckoning = new CarReckoning();
    const [here, there] = [{ ...STILL, heading: 3.1 }, { ...STILL, heading: -3.1 }];

    reckoning.note(1, CAR, here);
    reckoning.hear(1, CAR, there, here);

    expect(reckoning.owed.heading).toBeCloseTo(Math.PI * 2 - 6.2);
  });

  it("goes by nothing but what was noted of the same car, and heeds no word that comes late", () => {
    const reckoning = new CarReckoning();
    const there = { ...STILL, at: { x: 40, y: 0 } };

    expect(reckoning.hear(1, CAR, there, STILL)).toBeNull();
    reckoning.note(2, CAR, STILL);
    expect(reckoning.hear(2, CAR + 1, there, STILL)).toBeNull();
    expect(reckoning.owed.at).toEqual({ x: 0, y: 0 });
    reckoning.note(3, CAR, STILL);
    reckoning.note(4, CAR, STILL);
    expect(reckoning.hear(4, CAR, there, STILL)).not.toBeNull();
    expect(reckoning.hear(3, CAR, STILL, STILL)).toBeNull();
    expect(reckoning.owed.at).toEqual({ x: 40, y: 0 });
    reckoning.forget();
    expect(reckoning.owed.at).toEqual({ x: 0, y: 0 });
    expect(reckoning.ease(STILL, FRAME)).toEqual(STILL);
  });
});
