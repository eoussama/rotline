import type { TCarBuild, TDriverAsks, TGiving, TMotion, TRammed, TRoad } from "../src/core/driving";
import type { TBox, TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { carCovers, carGround, driveCar, onCar, slideOf, wayFromCar } from "../src/core/driving";
import { imageForBase, inWorld, propBase } from "../src/core/props";
import { fromGround, SLANT, toGround } from "../src/core/slant";
import { boxAroundAll, boxesOverlap, boxMiddle, inBox, length, shortestTurn, wayOf } from "../src/core/vec";
import { CARS } from "../src/world/cars";
import { CATALOG } from "./open-ground";



const FRAME = 1 / 60;
const OPEN: TRoad = { hold: 1, around: () => ({ blocks: [], gives: [] }) };
const RIGHT: TDriverAsks = { move: { x: 1, y: 0 }, handbrake: false };
const NOTHING: TDriverAsks = { move: { x: 0, y: 0 }, handbrake: false };
const BUILDS = VEHICLE_IDS.map(id => [id, VEHICLES[id].build] as const);

/**
 * Stands a car still.
 *
 * @param heading The way it points
 * @param at Where
 * @returns How it moves
 */
function still(heading = 0, at: TVec = { x: 0, y: 0 }): TMotion {
  return { at, heading, velocity: { x: 0, y: 0 }, spin: 0 };
}

/**
 * Has a car go at some speed the way it points.
 *
 * @param speed How fast
 * @param heading The way it points
 * @param at Where it is
 * @returns How it moves
 */
function going(speed: number, heading = 0, at: TVec = { x: 0, y: 0 }): TMotion {
  const { x, y } = wayOf(heading);

  return { at, heading, velocity: { x: x * speed, y: y * speed }, spin: 0 };
}

/**
 * Drives a car for a while, a frame at a time.
 *
 * @param from How it moves at first
 * @param asked What its driver asks all along
 * @param build How it drives
 * @param seconds How long
 * @param road What it drives over and into
 * @param frame How long each frame is
 * @returns How it moves after each frame
 */
function run(from: TMotion, asked: TDriverAsks, build: TCarBuild, seconds: number, road = OPEN, frame = FRAME): TMotion[] {
  const moves = [from];

  for (let index = 0; index < Math.round(seconds / frame); index++) {
    moves.push(driveCar(moves.at(-1)!, asked, build, road, frame).motion);
  }

  return moves;
}

/**
 * Checks whether a car is in something, but for its very corners, which are rounded off.
 *
 * @param motion Where it is
 * @param build How big it is
 * @param box What it may be in
 * @returns Whether it is
 */
function isIn(motion: TMotion, build: TCarBuild, box: TBox): boolean {
  const { length: long, width: wide } = build.size;

  return carGround(motion, { length: long - 14, width: wide - 14 }).some(part => boxesOverlap(part, box));
}

/**
 * Stops cars with some boxes.
 *
 * @param boxes The boxes
 * @returns The road
 */
function among(boxes: readonly TBox[]): TRoad {
  return { ...OPEN, around: area => ({ blocks: boxes.filter(box => boxesOverlap(box, area)), gives: [] }) };
}

describe("driving a car", () => {
  it.each(BUILDS)("gets a %s up to speed, and never past its top", (_, build) => {
    const speeds = run(still(), RIGHT, build, 6).map(({ velocity }) => length(velocity));

    expect(speeds[60]).toBeGreaterThan(build.top * 0.4);
    expect(speeds.at(-1)).toBeGreaterThan(build.top * 0.97);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(build.top);
  });

  it.each(BUILDS)("turns a %s to go where the stick points, whichever way that is", (_, build) => {
    for (let way = 0; way < 16; way++) {
      const angle = (way / 16) * Math.PI * 2;
      const move = wayOf(angle);
      const end = run(still(0.3), { move, handbrake: false }, build, 7).at(-1)!;
      const { x, y } = fromGround(end.velocity);

      expect(Math.abs(shortestTurn(Math.atan2(y, x) - angle)), `${way}`).toBeLessThan(0.05);
    }
  });

  it("brakes before it backs up, and backs up slower than it goes", () => {
    const { build } = VEHICLES.pickup;
    const moves = run(going(300), { move: { x: -1, y: 0 }, handbrake: false }, build, 3);
    const speeds = moves.map(({ velocity }) => velocity.x);

    expect(speeds[15]).toBeGreaterThan(0);
    expect(speeds[15]).toBeLessThan(200);
    expect(speeds.at(-1)).toBeLessThan(-build.reverse * 0.8);
    expect(speeds.at(-1)).toBeGreaterThanOrEqual(-build.reverse);
    expect(Math.abs(moves.at(-1)!.heading)).toBeLessThan(0.01);
  });

  it.each(BUILDS)("only comes round slowly in a %s that barely moves, and not at all with nothing asked of it", (_, build) => {
    const across = { move: { x: 0, y: 1 }, handbrake: false };
    const turned = (speed: number): number => Math.abs(run(going(speed), across, build, 0.15).at(-1)!.heading);

    expect(turned(0)).toBeLessThan(turned(200) * 0.6);
    expect(run(still(0.4), NOTHING, build, 1).at(-1)!.heading).toBe(0.4);
  });

  it("rolls to a stop with nothing asked of it", () => {
    const [first, last] = [run(going(300), NOTHING, VEHICLES.pickup.build, 1).at(-1)!, run(going(300), NOTHING, VEHICLES.pickup.build, 8).at(-1)!];

    expect(length(first.velocity)).toBeGreaterThan(80);
    expect(length(last.velocity)).toBeLessThan(1);
  });

  it("slides with the handbrake on, more in the wet, and holds again without", () => {
    const { build } = VEHICLES.sports;
    const turning = { move: { x: 0, y: 1 }, handbrake: false };
    const slides = (asked: TDriverAsks, hold: number): number => {
      let motion = going(420);
      let most = 0;

      for (let frame = 0; frame < 40; frame++) {
        motion = driveCar(motion, asked, build, { ...OPEN, hold }, FRAME).motion;
        most = Math.max(most, slideOf(motion));
      }

      return most;
    };

    expect(slides({ ...turning, handbrake: true }, 1)).toBeGreaterThan(slides(turning, 1) * 1.5);
    expect(slides(turning, 0.7)).toBeGreaterThan(slides(turning, 1));

    const drifting = run(going(420), { ...turning, handbrake: true }, build, 0.5).at(-1)!;

    expect(slideOf(drifting)).toBeGreaterThan(60);
    expect(slideOf(run(drifting, turning, build, 1.5).at(-1)!)).toBeLessThan(10);
  });

  it("goes much the same however long the frames are, and just the same for the same ones", () => {
    const { build } = VEHICLES.pickup;
    const asked = { move: { x: 0.6, y: 0.8 }, handbrake: false };
    const [fast, slow, again] = [1 / 120, 0.1, 0.1].map(frame => run(going(200), asked, build, 2, OPEN, frame).at(-1)!);

    expect(length({ x: fast!.at.x - slow!.at.x, y: fast!.at.y - slow!.at.y })).toBeLessThan(12);
    expect(Math.abs(shortestTurn(fast!.heading - slow!.heading))).toBeLessThan(0.05);
    expect(again).toEqual(slow);
  });
});

describe("a car running into things", () => {
  it.each(BUILDS)("never takes a %s through a thin wall, however fast it goes and long the frame", (_, build) => {
    for (let way = 0; way < 24; way++) {
      const heading = (way / 24) * Math.PI * 2;
      const { x, y } = fromGround(wayOf(heading));
      const middle = { x: x * 150, y: y * 150 };
      // As thin as the thinnest wall a player builds, square across its way or as near as it gets.
      const box = Math.abs(x) > Math.abs(y) ? { left: middle.x - 2, top: -400, right: middle.x + 2, bottom: 400 } : { left: -400, top: middle.y - 2, right: 400, bottom: middle.y + 2 };
      const side = Math.sign(Math.abs(x) > Math.abs(y) ? middle.x : middle.y);

      for (const frame of [FRAME, 0.1]) {
        for (const motion of run(going(build.top, heading), { move: { x, y }, handbrake: false }, build, 1.5, among([box]), frame)) {
          expect(isIn(motion, build, box), `${way} at ${frame}`).toBe(false);
          expect((Math.abs(x) > Math.abs(y) ? motion.at.x - middle.x : motion.at.y - middle.y) * side).toBeLessThan(0);
        }
      }
    }
  });

  it("knocks harder the faster it goes in, and bounces off", () => {
    const { build } = VEHICLES.pickup;
    const wall = among([{ left: 100, top: -200, right: 140, bottom: 200 }]);
    const knock = (speed: number): number => {
      let motion = going(speed);

      for (let frame = 0; frame < 120; frame++) {
        const driven = driveCar(motion, NOTHING, build, wall, FRAME);

        if (driven.knock) {
          expect(driven.motion.velocity.x).toBeLessThan(0);
          expect(driven.knock.at.x).toBeCloseTo(100, 0);

          return driven.knock.speed;
        }

        motion = driven.motion;
      }

      return 0;
    };

    expect(knock(100)).toBeGreaterThan(0);
    expect(knock(360)).toBeGreaterThan(knock(200) * 1.5);
  });

  it.each(BUILDS)("lets a %s run along a row of tiles without catching on any", (_, build) => {
    const tiles = Array.from({ length: 60 }, (__, index) => ({ left: index * 32, top: 0, right: (index + 1) * 32, bottom: 32 }));
    const heading = 0.15;
    const from = going(build.top * 0.8, heading, { x: 120, y: -build.size.width * SLANT });
    const moves = run(from, { move: { x: 1, y: 0.1 }, handbrake: false }, build, 1.6, among(tiles));
    const slowest = Math.min(...moves.slice(1).map(({ velocity }) => velocity.x));

    expect(slowest).toBeGreaterThan(build.top * 0.6);
    expect(moves.every(motion => tiles.every(tile => !isIn(motion, build, tile)))).toBe(true);
  });

  it.each(BUILDS)("swings a %s off a rock its nose is against, for it to go round", (_, build) => {
    const rock = among([{ left: 100, top: -30, right: 160, bottom: 30 }]);
    const stuck = run(still(), RIGHT, build, 1, rock).at(-1)!;
    const out = run(stuck, { move: { x: 0.3, y: 1 }, handbrake: false }, build, 2.4, rock).at(-1)!;

    expect(out.at.y).toBeGreaterThan(80);
  });

  it("gets out of a corner by backing up", () => {
    const { build } = VEHICLES.truck;
    const corner = among([{ left: 100, top: -300, right: 132, bottom: 300 }, { left: -300, top: 60, right: 100, bottom: 92 }]);
    const stuck = run(going(250, 0.4), { move: { x: 1, y: 0.5 }, handbrake: false }, build, 2, corner).at(-1)!;

    expect(length(stuck.velocity)).toBeLessThan(80);

    const out = run(stuck, { move: { x: -1, y: -0.4 }, handbrake: false }, build, 3, corner).at(-1)!;

    expect(out.at.x).toBeLessThan(stuck.at.x - 100);
  });

  it("stays put in a gap it has no room in, and still drives out of it", () => {
    const { build } = VEHICLES.pickup;
    // Set down on it from both sides: closer together than it's wide.
    const gap = among([{ left: -100, top: -40, right: 100, bottom: -12 }, { left: -100, top: 12, right: 100, bottom: 40 }]);
    const out = run(still(), RIGHT, build, 4, gap).at(-1)!;

    expect(out.at.x).toBeGreaterThan(100);
  });
});

describe("a car running into what gives", () => {
  /**
   * Drives a pickup at something for a while, which is gone once it gives.
   *
   * @param from How the pickup moves at first
   * @param like How the thing takes it, by default as a cone does
   * @param like.holds How fast the pickup must go
   * @param like.costs What it costs it
   * @param build How it drives, by default as a pickup does
   * @returns How the car ended up, and what came of the thing each time it gave
   */
  function drive(from: TMotion, like: { readonly holds?: number; readonly costs?: number }, build = VEHICLES.pickup.build): { readonly end: TMotion; readonly gave: readonly TRammed[] } {
    const gave: TRammed[] = [];
    const thing: TGiving = { what: {}, box: { left: 95, top: -6, right: 107, bottom: 6 }, holds: 0, costs: 0.02, give: () => {}, ...like };
    const road: TRoad = { ...OPEN, around: () => ({ blocks: [], gives: gave.length > 0 ? [] : [thing] }) };
    let end = from;

    for (let time = 0; time < 1; time += FRAME) {
      const { motion, rammed } = driveCar(end, RIGHT, build, road, FRAME);

      gave.push(...rammed);
      end = motion;
    }

    return { end, gave };
  }

  it("sends off what holds against nothing at the lightest touch, ahead of it", () => {
    const { end, gave: [cone, ...more] } = drive(still(), {});

    expect(more).toEqual([]);
    expect(cone!.sent.x).toBeGreaterThan(80);
    expect(Math.abs(cone!.sent.y)).toBeLessThan(cone!.sent.x / 4);
    expect(cone!.at.x).toBeCloseTo(95, 0);
    expect(end.at.x).toBeGreaterThan(107);
  });

  it("stops at what holds against it when it's slow, and breaks through it fast", () => {
    const slow = drive(still(0, { x: 28, y: 0 }), { holds: 130 });

    expect(slow.gave).toEqual([]);
    expect(slow.end.at.x + VEHICLES.pickup.build.size.length / 2).toBeCloseTo(95, 0);
    expect(drive(going(200), { holds: 130 }).gave).toHaveLength(1);
  });

  it("loses the share of its speed that takes, less the heavier it is", () => {
    const [light, heavy] = [VEHICLES.pickup.build, VEHICLES.truck.build].map(build => drive(going(300), { holds: 130, costs: 0.2 }, build).gave[0]!.lost);

    expect(light! / 300).toBeCloseTo(0.2, 1);
    expect(heavy! / 300).toBeCloseTo(0.2 / VEHICLES.truck.build.heft, 1);
  });

  it("sends things off with its tail as it swings round", () => {
    const { size } = VEHICLES.pickup.build;
    const box = { left: -size.length / 2 - 2, top: fromGround({ x: 0, y: size.width / 2 + 1 }).y, right: -size.length / 2 + 10, bottom: fromGround({ x: 0, y: size.width / 2 + 13 }).y };
    const { rammed: [met] } = driveCar({ ...still(), spin: -3 }, NOTHING, VEHICLES.pickup.build, { ...OPEN, around: () => ({ blocks: [], gives: [{ what: {}, box, holds: 0, costs: 0, give: () => {} }] }) }, 0.1);

    expect(met!.sent.y).toBeGreaterThan(100);
  });
});

describe("the ground a car takes up", () => {
  it.each(BUILDS)("is what a %s left in town stands on, lying either way", (id, build) => {
    for (const [lies, heading] of [["across", 0], ["down", Math.PI / 2]] as const) {
      const { prop } = CARS[lies].find(({ make }) => make === id)!;
      const spec = CATALOG.get(prop)!;
      const base = inWorld(propBase(spec, imageForBase(spec, 8, 8))!, 32);
      const [box, ...others] = carGround(still(heading, boxMiddle(base)), build.size);

      expect(others).toEqual([]);

      for (const side of ["left", "top", "right", "bottom"] as const) {
        expect(Math.abs(box![side] - base[side]), `${prop} ${side}`).toBeLessThan(1.5);
      }
    }
  });

  it.each(VEHICLE_IDS)("is drawn over the ground behind it as far as a %s left in town is, lying either way", (id) => {
    for (const [lies, heading] of [["across", 0], ["down", Math.PI / 2]] as const) {
      const spec = CATALOG.get(CARS[lies].find(({ make }) => make === id)!.prop)!;
      const image = imageForBase(spec, 8, 8);
      const base = inWorld(propBase(spec, image)!, 32);
      const pose = still(heading, boxMiddle(base));
      const covers = boxAroundAll(carCovers(pose, VEHICLES[id].body));

      expect(covers.top - image.top * 32, `${id} ${lies}`).toBeGreaterThan(-2);
      expect(covers.top - image.top * 32, `${id} ${lies}`).toBeLessThan(8);
      expect(covers.left, `${id} ${lies}`).toBeGreaterThanOrEqual(base.left - 1);
      expect(covers.right, `${id} ${lies}`).toBeLessThanOrEqual(base.right + 1);
    }
  });

  it.each(VEHICLE_IDS)("is drawn over nothing in the open above the near end of a %s that stands slanting", (id) => {
    const { body, build: { size } } = VEHICLES[id];
    const pose = still(-Math.PI / 4);
    const covers = carCovers(pose, body);
    const over = (x: number, up: number): boolean => {
      const { x: across, y } = onCar(pose, { x, y: -size.width / 2 });

      return covers.some(box => inBox({ x: across, y: y - up }, box));
    };

    for (const x of [-0.35, 0, 0.35].map(share => share * size.length)) {
      expect(over(x, 6), `${x}`).toBe(true);
      expect(over(x, 90), `${x}`).toBe(false);
    }
  });

  it("is a stack of slices once it's turned, as large as it is, with no part twice", () => {
    const { size } = VEHICLES.pickup.build;

    for (let way = 1; way < 24; way++) {
      const boxes = carGround(still((way / 24) * Math.PI), size);
      const area = boxes.reduce((sum, { left, top, right, bottom }) => sum + (right - left) * (bottom - top), 0);

      expect(Math.abs(area / (size.length * size.width * SLANT) - 1), `${way}`).toBeLessThan(0.05);
      expect(boxes.every((box, index) => boxes.slice(index + 1).every(other => !boxesOverlap(box, { ...other, top: other.top + 0.001 })))).toBe(true);
    }
  });

  it("tells how far off a point is, and which way", () => {
    const { size } = VEHICLES.pickup.build;
    const pose = still(0.7, { x: 400, y: 300 });

    expect(wayFromCar(pose, size, pose.at)).toEqual({ x: expect.closeTo(0) as number, y: expect.closeTo(0) as number });

    for (let way = 0; way < 12; way++) {
      const out = wayOf((way / 12) * Math.PI * 2);
      const spot = onCar(pose, { x: Math.max(-size.length / 2, Math.min(out.x * 500, size.length / 2)), y: Math.max(-size.width / 2, Math.min(out.y * 500, size.width / 2)) });

      expect(length(wayFromCar(pose, size, spot))).toBeLessThan(0.001);
    }

    const beside = onCar(pose, { x: 10, y: size.width / 2 + 25 });

    expect(length(wayFromCar(pose, size, beside))).toBeCloseTo(25);
    expect(carGround(pose, size).some(box => inBox(beside, box))).toBe(false);
    expect(toGround(fromGround(beside))).toEqual({ x: expect.closeTo(beside.x) as number, y: expect.closeTo(beside.y) as number });
  });
});
