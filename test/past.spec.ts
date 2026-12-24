import type { TMoving } from "../src/core/past";
import { describe, expect, it } from "vitest";
import { Past } from "../src/core/past";



/**
 * Something that moves.
 *
 * @param tag What tells it from the others
 * @param x Where it stands
 * @returns It
 */
function thingAt(tag: number, x: number): { tag: number; readonly pos: TMoving["pos"] } {
  const pos = {
    x,
    y: 0,
    setTo(toX: number, toY: number): void {
      pos.x = toX;
      pos.y = toY;
    },
  };

  return { tag, pos };
}

describe("where things stood", () => {
  it("puts everything back as it was then, and on again", () => {
    const past = new Past();
    const thing = thingAt(1, 0);

    past.remember([thing], 1000);
    thing.pos.setTo(10, 0);
    past.remember([thing], 1100);
    thing.pos.setTo(20, 0);

    const undo = past.goBack(150, [thing], 1200);

    expect(thing.pos.x).toBe(0);
    undo?.();
    expect(thing.pos.x).toBe(20);
  });

  it("leaves everything where it is for one who sees it as it happens, or with nothing remembered", () => {
    const past = new Past();
    const thing = thingAt(1, 5);

    expect(past.goBack(80, [thing], 1000)).toBeNull();
    past.remember([thing], 1000);
    expect(past.goBack(0, [thing], 1000)).toBeNull();
  });

  it("goes back as far as it remembers, and no further", () => {
    const past = new Past();
    const thing = thingAt(1, 0);

    past.remember([thing], 1000);
    thing.pos.setTo(10, 0);
    past.remember([thing], 1400);
    thing.pos.setTo(20, 0);
    past.remember([thing], 1500);
    past.goBack(400, [thing], 1500);

    expect(thing.pos.x).toBe(10);
  });

  it("keeps what moved it meanwhile", () => {
    const past = new Past();
    const thing = thingAt(1, 0);

    past.remember([thing], 1000);
    thing.pos.setTo(30, 0);

    const undo = past.goBack(100, [thing], 1100);

    thing.pos.setTo(thing.pos.x + 4, 2);
    undo?.();
    expect(thing.pos).toMatchObject({ x: 34, y: 2 });
  });

  it("leaves alone what wasn't there yet, and what has become another since", () => {
    const past = new Past();
    const [old, fresh] = [thingAt(1, 0), thingAt(2, 50)];

    past.remember([old], 1000);
    old.pos.setTo(10, 0);

    const undo = past.goBack(100, [old, fresh], 1100);

    expect(fresh.pos.x).toBe(50);
    old.tag = 3;
    old.pos.setTo(70, 0);
    undo?.();
    expect(old.pos.x).toBe(70);
  });

  it("forgets it all for a new run", () => {
    const past = new Past();
    const thing = thingAt(1, 0);

    past.remember([thing], 1000);
    past.forget();
    expect(past.goBack(100, [thing], 1100)).toBeNull();
  });
});
