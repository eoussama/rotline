import type { TGetawayEvent, TGetawayState } from "../src/core/getaway";

import { describe, expect, it } from "vitest";

import { GETAWAY, PART_IDS } from "../src/content/getaway";
import { castOff, fitPart, getawayGoal, lastStand, MOORED, sailedBy, startEngine, stepGetaway } from "../src/core/getaway";



/**
 * A boat with every part fitted.
 */
const READY = PART_IDS.reduce(fitPart, MOORED);

/**
 * Runs the getaway on for a while, a frame at a time.
 *
 * @param state How it stands
 * @param seconds How long
 * @param near Whether the player stays near
 * @returns How it stands after, and everything that happened
 */
function run(state: TGetawayState, seconds: number, near = true): { state: TGetawayState; events: TGetawayEvent[] } {
  const events: TGetawayEvent[] = [];
  let now = state;

  for (let frame = 0; frame < seconds * 20; frame++) {
    const step = stepGetaway(now, 1 / 20, near);

    now = step.state;
    events.push(...step.events);
  }

  return { state: now, events };
}

describe("getting away by boat", () => {
  it("needs every part once, in any order, before the engine starts", () => {
    expect(startEngine(MOORED)).toBe(MOORED);
    expect(fitPart(fitPart(MOORED, "fuel"), "fuel").fitted).toEqual(["fuel"]);
    expect([...PART_IDS].reverse().reduce(fitPart, MOORED).phase).toBe("ready");
    expect(startEngine(READY).phase).toBe("warming");
  });

  it("warms the engine only while the player is near, keeping what it has", () => {
    const half = run(startEngine(READY), GETAWAY.warmSeconds / 2).state;
    const away = run(half, 30, false).state;

    expect(half.warmth).toBeCloseTo(0.5, 1);
    expect(away.warmth).toBe(half.warmth);
    expect(away.minded).toBe(false);
    expect(getawayGoal(away)).toBe("Back to the boat!");
  });

  it("sends something big once on the way, and is warm once at the end", () => {
    const { state, events } = run(startEngine(READY), GETAWAY.warmSeconds + 5);

    expect(events).toEqual(["boss", "warm"]);
    expect(state.phase).toBe("boarding");
  });

  it("can't cast off before it's warm, then is gone once it's clear of the harbor", () => {
    expect(castOff(startEngine(READY)).phase).toBe("warming");

    const off = castOff(run(startEngine(READY), GETAWAY.warmSeconds + 1).state);
    const { state, events } = run(off, GETAWAY.sail.seconds + 1);

    expect(off.phase).toBe("sailing");
    expect(events).toEqual(["gone"]);
    expect(state.phase).toBe("gone");
  });

  it("is a last stand only from the engine's start to casting off", () => {
    const warm = run(startEngine(READY), GETAWAY.warmSeconds + 1).state;

    expect([MOORED, READY, startEngine(READY), warm, castOff(warm)].map(lastStand)).toEqual([false, false, true, true, false]);
  });

  it("says what's next at every step", () => {
    expect(getawayGoal(MOORED)).toBe("Parts 0/3");
    expect(getawayGoal(READY)).toBe("Start the engine");
    expect(getawayGoal(startEngine(READY))).toBe("Engine 0%");
  });
});

describe("sailedBy", () => {
  it("starts slowly and never goes back, faster than its best, or jumps", () => {
    const step = 0.05;

    for (let seconds = 0; seconds < GETAWAY.sail.seconds + 2; seconds += step) {
      const gone = sailedBy(seconds + step) - sailedBy(seconds);

      expect(gone).toBeGreaterThan(0);
      expect(gone).toBeLessThanOrEqual(GETAWAY.sail.speed * step + 1e-9);
    }

    expect(sailedBy(0)).toBe(0);
    expect(sailedBy(0.2)).toBeLessThan(3);
  });
});
