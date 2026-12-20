import { describe, expect, it } from "vitest";

import { flyStep, launch, restingPoint, stepDebris } from "../src/core/debris";
import { addPush, shove, stepPush } from "../src/core/knockback";



const RULES = { gravity: 900, bounce: 0.4, friction: 0.6, drag: 6, rest: 8 };

/**
 * Steps a piece until it rests or time runs out.
 *
 * @param piece The piece
 * @param most The most seconds to run
 * @returns The seconds it took
 */
function settle(piece: ReturnType<typeof launch>, most = 10): number {
  let time = 0;

  while (!piece.resting && time < most) {
    stepDebris(piece, 1 / 60, RULES);
    time += 1 / 60;
  }

  return time;
}

describe("debris", () => {
  it("flies up, falls back and comes to rest on the ground", () => {
    const piece = launch(0, 0, 0, 120, 200, 10);

    stepDebris(piece, 0.05, RULES);
    expect(piece.height).toBeGreaterThan(0);

    const time = settle(piece);

    expect(piece.resting).toBe(true);
    expect(piece.height).toBe(0);
    expect(piece.x).toBeGreaterThan(0);
    expect(time).toBeLessThan(5);
  });

  it("bounces lower each time", () => {
    const piece = launch(0, 0, 0, 0, 300, 0);
    const peaks: number[] = [];
    let peak = 0;
    let rising = true;

    for (let frame = 0; frame < 600 && !piece.resting; frame++) {
      stepDebris(piece, 1 / 240, RULES);
      peak = Math.max(peak, piece.height);

      if (rising && piece.vz < 0) {
        peaks.push(peak);
        peak = 0;
      }

      rising = piece.vz > 0;
    }

    expect(peaks.length).toBeGreaterThan(1);
    expect(peaks[1]).toBeLessThan(peaks[0] ?? 0);
  });

  it("slides to a stop when thrown along the ground", () => {
    const piece = launch(0, 0, Math.PI / 2, 200, 0, 0);

    settle(piece);
    expect(piece.resting).toBe(true);
    expect(piece.y).toBeGreaterThan(0);
    expect(piece.x).toBeCloseTo(0);
  });

  it("leaves a resting piece alone", () => {
    const piece = { ...launch(5, 5, 0, 0, 0, 0), resting: true };

    stepDebris(piece, 1, RULES);
    expect(piece.x).toBe(5);
  });
});

describe("throws", () => {
  const rules = { gravity: 950, bounce: 0.42, friction: 0.6, drag: 7, rest: 14 };
  const open = (): boolean => false;

  it("lands a throw where flying it frame by frame brings it to rest", () => {
    const thrown = launch(0, 0, 0, 300, 170, 0, 20);
    const landing = restingPoint(thrown, rules, open, 0.25);
    const flying = { ...thrown };

    for (let frame = 0; frame < 600 && !flying.resting; frame++) {
      flyStep(flying, 1 / 60, rules, open, 0.25);
    }

    expect(landing.x).toBeCloseTo(flying.x);
    expect(landing.x).toBeGreaterThan(60);
    expect(thrown.x).toBe(0);
  });

  it("drops a throw back off a wall in its way", () => {
    const wall = (point: { readonly x: number }): boolean => point.x >= 40;
    const landing = restingPoint(launch(0, 0, 0, 300, 170, 0, 20), rules, wall, 0.25);

    expect(landing.x).toBeLessThan(40);
  });
});

describe("knockback", () => {
  it("shoves light zombies harder than heavy ones", () => {
    expect(shove(100, 1, 0.5)).toBe(200);
    expect(shove(100, 2, 4)).toBe(50);
    expect(shove(100, 1, 0)).toBe(0);
  });

  it("caps stacked pushes", () => {
    const push = { x: 0, y: 0 };

    addPush(push, { x: 1, y: 0 }, 300, 400);
    addPush(push, { x: 1, y: 0 }, 300, 400);
    expect(push.x).toBeCloseTo(400);
  });

  it("moves along the push and lets it die down", () => {
    const push = { x: 100, y: 0 };
    const moved = stepPush(push, 0.1, 0.1);

    expect(moved.x).toBeCloseTo(10);
    expect(push.x).toBeCloseTo(100 * Math.exp(-1));
  });

  it("drops a push too weak to see", () => {
    const push = { x: 1.2, y: 0 };

    stepPush(push, 0.1, 0.1);
    expect(push.x).toBe(0);
  });
});
