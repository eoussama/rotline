import type { TGetawayEvent, TGetawayState } from "../src/core/getaway";

import { describe, expect, it } from "vitest";

import { GETAWAY, PART_IDS } from "../src/content/getaway";
import { fitPart, getawayGoal, getOff, getOn, lastStand, MOORED, riderOf, sailedBy, startEngine, stepGetaway } from "../src/core/getaway";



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
 * @param ashore How many could still get on
 * @returns How it stands after, and everything that happened
 */
function run(state: TGetawayState, seconds: number, near = true, ashore = 1): { state: TGetawayState; events: TGetawayEvent[] } {
  const events: TGetawayEvent[] = [];
  let now = state;

  for (let frame = 0; frame < seconds * 20; frame++) {
    const step = stepGetaway(now, 1 / 20, near, ashore);

    now = step.state;
    events.push(...step.events);
  }

  return { state: now, events };
}

/**
 * A boat with its engine warm, and a spot on the pier by it.
 */
const WARM = run(startEngine(READY), GETAWAY.warmSeconds + 1).state;
const PIER = { x: 10, y: 20 };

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
    expect(getOn(startEngine(READY), 0, PIER, 0).phase).toBe("warming");

    const off = getOn(WARM, 0, PIER, 0);
    const { state } = run(off, GETAWAY.sail.seconds + 1);

    expect(off.phase).toBe("sailing");
    expect(state.phase).toBe("gone");
  });

  it("is a last stand only from the engine's start to casting off", () => {
    expect([MOORED, READY, startEngine(READY), WARM, getOn(WARM, 0, PIER, 0)].map(lastStand)).toEqual([false, false, true, true, false]);
  });

  it("waits for who's still ashore, and goes with the last of them", () => {
    const one = getOn(WARM, 2, PIER, 1);
    const both = getOn(run(one, 3).state, 0, PIER, 0);

    expect(one.phase).toBe("boarding");
    expect(getOn(one, 2, PIER, 1)).toBe(one);
    expect(both.phase).toBe("sailing");
    expect(both.riders.map(({ seat, place }) => [seat, place])).toEqual([[2, 0], [0, 1]]);
    expect(riderOf(both, 2)?.on).toBeCloseTo(3);
    expect(riderOf(both, 1)).toBeNull();
  });

  it("waits only so long in all, on and off, and not at all for who can't make it", () => {
    const most = GETAWAY.waitSeconds;
    const first = run(getOn(WARM, 0, PIER, 1), most - 5).state;
    const ashore = run(getOff(first, 0), most).state;

    expect(first.phase).toBe("boarding");
    expect(ashore.phase).toBe("boarding");
    expect(ashore.riders).toEqual([]);

    const { state, events } = run(getOn(ashore, 0, PIER, 1), 5.1);

    expect(state.phase).toBe("sailing");
    expect(events).toEqual(["off"]);
    expect(getOff(state, 0)).toBe(state);
    expect(run(getOn(WARM, 0, PIER, 1), 0.05, true, 0).state.phase).toBe("sailing");
  });

  it("gives a place someone left to the next to get on", () => {
    const two = getOn(getOn(WARM, 0, PIER, 3), 1, PIER, 2);

    expect(getOn(getOff(two, 0), 3, PIER, 1).riders.map(({ seat, place }) => [seat, place])).toEqual([[1, 1], [3, 0]]);
  });

  it("says what's next at every step", () => {
    expect(getawayGoal(MOORED)).toBe("Parts 0/3");
    expect(getawayGoal(READY)).toBe("Start the engine");
    expect(getawayGoal(startEngine(READY))).toBe("Engine 0%");
    expect(getawayGoal(WARM)).toBe("Get on board!");

    const waiting = getOn(WARM, 0, PIER, 1);

    expect(getawayGoal(waiting)).toBe(`Leaving in ${GETAWAY.waitSeconds}`);
    expect(getawayGoal(waiting, 1)).toBe(`Get on board! ${GETAWAY.waitSeconds}`);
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
