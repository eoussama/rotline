import type { TNullable } from "@eoussama/core";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { parseMap } from "../src/core/grid";
import { seededRandom } from "../src/core/random";
import { aimFrom, bendToward, bounceDirection, chainTargets, kickRecoil, rocketSpeed, settleRecoil, shellFlight, shellHeight, ShotPath, spinInterval, spreadShot, stepSpin, stepTrigger, traceBeam, traceShot } from "../src/core/shot";
import { distance } from "../src/core/vec";



describe("traceShot", () => {
  // A 10-tile corridor of 32-unit tiles, walled all around.
  const { grid } = parseMap([
    "############",
    "#P........S#",
    "############",
  ], 32);
  const start = { x: 48, y: 48 };
  const right = { x: 1, y: 0 };

  /**
   * Builds a target finder for circular targets.
   *
   * @param targets The target centers
   * @param radius The target radius
   * @returns A finder that returns the index of the target at a position
   */
  function circles(targets: readonly TVec[], radius: number) {
    return (position: TVec): TNullable<number> => {
      const index = targets.findIndex(target => distance(target, position) <= radius);

      return index === -1 ? null : index;
    };
  }

  it("flies the full distance through open floor", () => {
    const result = traceShot(grid, start, right, 100, 6, () => null);

    expect(result.position.x).toBeCloseTo(148);
    expect(result.hit).toBeUndefined();
    expect(result.blocked).toBe(false);
  });

  it("stops where something else blocks it, as at a wall, such as ground a tall prop hides", () => {
    const result = traceShot(grid, start, right, 200, 6, () => null, position => position.x >= 120);

    expect(result.blocked).toBe(true);
    expect(result.position.x).toBeGreaterThanOrEqual(120);
    expect(result.position.x).toBeLessThan(127);
  });

  it("stops at the first target on its path, even one thinner than a frame's travel", () => {
    const result = traceShot(grid, start, right, 200, 6, circles([{ x: 150, y: 48 }, { x: 100, y: 48 }], 4));

    expect(result.hit).toBe(1);
    expect(result.position.x).toBeLessThan(110);
  });

  it("is stopped by walls", () => {
    const result = traceShot(grid, start, right, 1000, 6, () => null);

    expect(result.blocked).toBe(true);
    expect(result.position.x).toBeGreaterThanOrEqual(11 * 32);
  });

  it("misses targets beside its path", () => {
    const result = traceShot(grid, start, right, 200, 6, circles([{ x: 100, y: 60 }], 8));

    expect(result.hit).toBeUndefined();
  });
});

describe("shotPath", () => {
  // A car: a base 40 deep and 100 long, and nothing else.
  const solid = ({ x, y }: TVec): boolean => x >= 0 && x <= 100 && y >= 0 && y <= 40;

  /**
   * Flies a shot in small steps until it's stopped.
   *
   * @param from Where it's fired from, as drawn
   * @param feet Where the shooter stands
   * @param way The way it's fired
   * @param stops Whether something stops shots at a point
   * @returns How far it flew, at most 200
   */
  function fly(from: TVec, feet: TVec, way: TVec, stops = solid): number {
    const path = new ShotPath(from, feet, stops);
    let flown = 0;

    while (flown < 200 && !path.reach({ x: from.x + way.x * (flown + 5), y: from.y + way.y * (flown + 5) })) {
      flown += 5;
    }

    return flown;
  }

  it("flies along a car it's fired from right beside, with its muzzle drawn over it", () => {
    expect(fly({ x: 50, y: 30 }, { x: 50, y: 50 }, { x: 1, y: 0 })).toBe(200);
    expect(fly({ x: 50, y: 30 }, { x: 50, y: 50 }, { x: 0, y: 1 })).toBe(200);
  });

  it("is still stopped by that car when it's fired into it", () => {
    expect(fly({ x: 50, y: 30 }, { x: 50, y: 50 }, { x: 0, y: -1 })).toBeLessThanOrEqual(10);
  });

  it("is stopped where it's drawn once it's clear of what it was fired over", () => {
    const next = (at: TVec): boolean => solid(at) || (at.x >= 160 && at.y <= 40);

    expect(fly({ x: 50, y: 30 }, { x: 50, y: 50 }, { x: 1, y: 0 }, next)).toBe(105);
  });

  it("never slips through a thin wall it's fired up into from right below it", () => {
    const wall = ({ y }: TVec): boolean => y >= 0 && y <= 32;

    expect(fly({ x: 0, y: 4 }, { x: 0, y: 42 }, { x: 0, y: -1 }, wall)).toBeLessThanOrEqual(10);
  });

  it("is stopped where it's drawn when it's fired in the open", () => {
    expect(fly({ x: -20, y: 30 }, { x: -20, y: 50 }, { x: 1, y: 0 })).toBe(15);
  });
});

describe("spreadShot", () => {
  const right = { x: 1, y: 0 };

  it("fires one direction per pellet, each a unit vector", () => {
    const pellets = spreadShot(right, 6, 0.3, seededRandom(1));

    expect(pellets).toHaveLength(6);

    for (const pellet of pellets) {
      expect(Math.hypot(pellet.x, pellet.y)).toBeCloseTo(1);
    }
  });

  it("keeps every pellet within the spread, plus a little jitter", () => {
    for (const pellet of spreadShot(right, 6, 0.3, seededRandom(2))) {
      expect(Math.abs(Math.atan2(pellet.y, pellet.x))).toBeLessThanOrEqual(0.3 + 0.3 / 6 + 1e-9);
    }
  });

  it("fans several pellets out across the spread", () => {
    const angles = spreadShot(right, 5, 0.4, () => 0.5).map(pellet => Math.atan2(pellet.y, pellet.x));

    expect(angles[0]).toBeCloseTo(-0.4);
    expect(angles[4]).toBeCloseTo(0.4);
  });

  it("aims a single pellet straight with no spread", () => {
    const [pellet] = spreadShot(right, 1, 0, seededRandom(3));

    expect(pellet?.x).toBeCloseTo(1);
  });
});

describe("stepTrigger", () => {
  /**
   * Holds the trigger for a number of equal frames.
   *
   * @param frames How many frames
   * @param interval Seconds between shots
   * @param seconds Each frame's length
   * @returns How many shots went off
   */
  function holdFor(frames: number, interval: number, seconds: number): number {
    let cooldown = 0;
    let shots = 0;

    for (let frame = 0; frame < frames; frame++) {
      cooldown = stepTrigger(cooldown, true, interval, seconds, () => {
        shots++;

        return true;
      });
    }

    return shots;
  }

  it("fires at the gun's rate on average, even between frame lengths", () => {
    // One second at 60 fps: 0.051 s between shots is about 19.6 shots, not the 15 of every fourth frame.
    expect(holdFor(60, 0.051, 1 / 60)).toBeGreaterThanOrEqual(19);
    expect(holdFor(60, 0.064, 1 / 60)).toBe(16);
  });

  it("is ready at once after the trigger is released", () => {
    expect(stepTrigger(0.3, false, 0.5, 0.1, () => true)).toBeCloseTo(0.2);
    expect(stepTrigger(-0.2, false, 0.5, 0.1, () => true)).toBe(0);
  });

  it("stays ready when a shot can't go off", () => {
    expect(stepTrigger(0, true, 0.5, 0.1, () => false)).toBe(0);
  });
});

describe("aiming", () => {
  const right = { x: 1, y: 0 };

  it("turns a shot from the muzzle toward the point aimed at", () => {
    const direction = aimFrom({ x: 0, y: 10 }, right, { x: 100, y: 0 }, 24);

    expect(direction.x).toBeCloseTo(100 / Math.hypot(100, 10));
    expect(direction.y).toBeCloseTo(-10 / Math.hypot(100, 10));
  });

  it("keeps the aim's direction without a point, or with one too close or behind the muzzle", () => {
    expect(aimFrom({ x: 0, y: 10 }, right, null, 24)).toEqual(right);
    expect(aimFrom({ x: 0, y: 10 }, right, { x: 10, y: 0 }, 24)).toEqual(right);
    expect(aimFrom({ x: 50, y: 0 }, right, { x: 0, y: 0 }, 24)).toEqual(right);
  });
});

describe("recoil", () => {
  it("widens with each shot up to its limit", () => {
    expect(kickRecoil(0, 0.03, 0.09)).toBeCloseTo(0.03);
    expect(kickRecoil(0.08, 0.03, 0.09)).toBeCloseTo(0.09);
  });

  it("settles back once firing stops", () => {
    expect(settleRecoil(0.09, 1, 6)).toBeLessThan(0.001);
    expect(settleRecoil(0.09, 0, 6)).toBe(0.09);
  });
});

describe("bounceDirection", () => {
  // A wall along x = 100, and a floor along y = 100.
  const wallAt = (point: TVec): boolean => point.x >= 100;
  const floorAt = (point: TVec): boolean => point.y >= 100;

  it("turns back across the axis it ran into, keeping the other", () => {
    expect(bounceDirection({ x: 0.6, y: 0.8 }, { x: 98, y: 50 }, { x: 102, y: 54 }, wallAt)).toEqual({ x: -0.6, y: 0.8 });
    expect(bounceDirection({ x: 0.6, y: 0.8 }, { x: 50, y: 98 }, { x: 54, y: 102 }, floorAt)).toEqual({ x: 0.6, y: -0.8 });
  });

  it("comes straight back off a corner", () => {
    const corner = (point: TVec): boolean => point.x >= 100 && point.y >= 100;

    expect(bounceDirection({ x: 0.6, y: 0.8 }, { x: 98, y: 98 }, { x: 102, y: 102 }, corner)).toEqual({ x: -0.6, y: -0.8 });
  });
});

describe("traceBeam", () => {
  it("passes through everything along it, once each, in order, until something stops it", () => {
    const targets = [{ id: "near", x: 40 }, { id: "far", x: 120 }, { id: "behind the wall", x: 220 }];
    const result = traceBeam({ x: 0, y: 0 }, { x: 1, y: 0 }, 300, 6, position => targets.filter(target => Math.abs(target.x - position.x) < 10).map(target => target.id), position => position.x >= 200);

    expect(result.hits).toEqual(["near", "far"]);
    expect(result.end.x).toBeLessThan(200);
  });

  it("reaches its full length with nothing in the way", () => {
    expect(traceBeam({ x: 0, y: 0 }, { x: 0, y: 1 }, 90, 6, () => [], () => false).end.y).toBeCloseTo(90);
  });
});

describe("spinning up", () => {
  it("spins up while held and down twice as fast when let go", () => {
    expect(stepSpin(0, true, 0.5, 1)).toBeCloseTo(0.5);
    expect(stepSpin(1, true, 0.5, 1)).toBe(1);
    expect(stepSpin(1, false, 0.25, 1)).toBeCloseTo(0.5);
    expect(stepSpin(0.1, false, 1, 1)).toBe(0);
  });

  it("fires slowly as it starts and at its full rate once spun up", () => {
    expect(spinInterval(0.05, 1)).toBeCloseTo(0.05);
    expect(spinInterval(0.05, 0)).toBeGreaterThan(0.15);
  });
});

describe("lobbed shells", () => {
  const range = { least: 40, most: 200 };

  it("lands on the point aimed at, within its range", () => {
    expect(shellFlight({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 120, y: 0 }, range, 240)).toEqual({ to: { x: 120, y: 0 }, seconds: 0.5 });
    expect(shellFlight({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 900, y: 0 }, range, 200).to.x).toBe(200);
    expect(shellFlight({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0 }, range, 200).to.x).toBe(40);
    expect(shellFlight({ x: 0, y: 0 }, { x: 0, y: 1 }, null, range, 200).to.y).toBe(200);
  });

  it("arcs off the ground and back, highest halfway", () => {
    expect(shellHeight(0, 30)).toBe(0);
    expect(shellHeight(0.5, 30)).toBe(30);
    expect(shellHeight(1, 30)).toBe(0);
  });
});

describe("bendToward", () => {
  it("turns a shot toward what it seeks, only so sharply, either way", () => {
    const right = { x: 1, y: 0 };

    expect(bendToward(right, { x: 0, y: 1 }, 0.2).y).toBeCloseTo(Math.sin(0.2));
    expect(bendToward(right, { x: 0, y: -1 }, 0.2).y).toBeCloseTo(-Math.sin(0.2));
    expect(bendToward(right, { x: Math.cos(0.1), y: Math.sin(0.1) }, 0.2)).toEqual({ x: Math.cos(0.1), y: Math.sin(0.1) });
  });
});

describe("rocketSpeed", () => {
  it("leaves the tube slowly, gathers speed and never flies past its fastest", () => {
    const speeds = [rocketSpeed(0, 700, 0)];

    for (let frame = 0; frame < 60; frame++) {
      speeds.push(rocketSpeed(speeds.at(-1) ?? 0, 700, 1 / 60));
    }

    expect(speeds[0]).toBeGreaterThan(0);
    expect(speeds[0]).toBeLessThan(350);
    expect(speeds.every((speed, index) => index === 0 || speed >= (speeds[index - 1] ?? 0))).toBe(true);
    expect(speeds[12]).toBeLessThan(700);
    expect(speeds.at(-1)).toBe(700);
  });
});

describe("chainTargets", () => {
  const at = (x: number, y: number): { bodyCenter: { x: number; y: number } } => ({ bodyCenter: { x, y } });

  it("arcs to the nearest within reach, nearest first", () => {
    const near = at(10, 0);
    const nearer = at(0, 5);
    const far = at(200, 0);

    expect(chainTargets({ x: 0, y: 0 }, [near, far, nearer], 2, 50)).toEqual([nearer, near]);
  });

  it("arcs to fewer when fewer are in reach", () => {
    expect(chainTargets({ x: 0, y: 0 }, [at(60, 0), at(5, 0)], 3, 50)).toHaveLength(1);
  });
});
