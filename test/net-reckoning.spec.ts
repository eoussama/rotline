import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { distance } from "../src/core/vec";
import { Reckoning } from "../src/net/reckoning";



/**
 * Walks a player to the right for some orders, each noted.
 *
 * @param reckoning What notes them
 * @param from The first order's number
 * @param count How many orders
 * @param start Where they start
 * @returns Where they end up
 */
function walk(reckoning: Reckoning, from: number, count: number, start: TVec): TVec {
  let at = start;

  for (let order = from; order < from + count; order++) {
    at = { x: at.x + 2, y: at.y };
    reckoning.note(order, at, [30 - order]);
  }

  return at;
}

describe("reckoning", () => {
  it("owes nothing when the host agrees, however many orders are on their way", () => {
    const reckoning = new Reckoning();

    walk(reckoning, 0, 10, { x: 0, y: 0 });

    expect(reckoning.hear(4, { x: 10, y: 0 }, [26])).toEqual([0]);
    expect(reckoning.owed).toEqual({ x: 0, y: 0 });
    expect(reckoning.waiting).toBe(6);
  });

  it("moves the player to where the host has them, a little each frame, and no farther", () => {
    const reckoning = new Reckoning();
    let at = walk(reckoning, 0, 10, { x: 0, y: 0 });

    // Something held them up there that this device didn't know of.
    reckoning.hear(9, { x: 14, y: 3 }, null);

    let largest = 0;

    for (let frame = 0; frame < 60; frame++) {
      const { by, leaps } = reckoning.ease(1 / 60);
      const to = { x: at.x + by.x, y: at.y + by.y };

      largest = Math.max(largest, distance(at, to));
      expect(leaps).toBe(false);
      reckoning.moved(at, to);
      at = to;
    }

    expect(distance(at, { x: 14, y: 3 })).toBeLessThan(0.1);
    expect(largest).toBeLessThan(2);
  });

  it("doesn't owe again what was already made up while the host's word was on its way", () => {
    const reckoning = new Reckoning();
    let at = walk(reckoning, 0, 5, { x: 0, y: 0 });

    at = walk(reckoning, 5, 5, at);
    reckoning.hear(4, { x: 10, y: 8 }, null);
    reckoning.moved(at, { x: at.x, y: at.y + 8 });
    // The host's next word has the same in it.
    reckoning.hear(9, { x: 20, y: 8 }, null);

    expect(reckoning.owed).toEqual({ x: 0, y: 0 });
  });

  it("puts a player who's far off right there", () => {
    const reckoning = new Reckoning();

    walk(reckoning, 0, 1, { x: 0, y: 0 });
    reckoning.hear(0, { x: 400, y: 0 }, null);

    expect(reckoning.ease(1 / 60)).toEqual({ by: { x: 398, y: 0 }, leaps: true });
  });

  it("puts right what they used up once, for everything since too", () => {
    const reckoning = new Reckoning();

    walk(reckoning, 0, 10, { x: 0, y: 0 });

    // The host has two rounds more, as they picked up some.
    expect(reckoning.hear(3, { x: 8, y: 0 }, [29])).toEqual([2]);
    expect(reckoning.hear(6, { x: 14, y: 0 }, [26])).toEqual([0]);
  });

  it("doesn't hold what they used up before against something new", () => {
    const reckoning = new Reckoning();

    walk(reckoning, 0, 5, { x: 0, y: 0 });
    reckoning.forget();
    reckoning.note(5, { x: 10, y: 0 }, [12, 3]);

    expect(reckoning.hear(4, { x: 10, y: 0 }, [26])).toBeNull();
    expect(reckoning.hear(5, { x: 10, y: 0 }, [11, 3])).toEqual([-1, 0]);
  });

  it("finds nothing off with what never runs out", () => {
    const reckoning = new Reckoning();

    reckoning.note(0, { x: 0, y: 0 }, [Infinity, 4]);

    expect(reckoning.hear(0, { x: 0, y: 0 }, [Infinity, 3])).toEqual([0, -1]);
  });

  it("pays no heed to word that comes late or on what it doesn't remember", () => {
    const reckoning = new Reckoning();

    walk(reckoning, 0, 5, { x: 0, y: 0 });
    reckoning.hear(3, { x: 8, y: 0 }, null);

    expect(reckoning.hear(1, { x: 90, y: 0 }, [1])).toBeNull();
    expect(reckoning.hear(60, { x: 90, y: 0 }, [1])).toBeNull();
    expect(reckoning.owed).toEqual({ x: 0, y: 0 });
  });
});
