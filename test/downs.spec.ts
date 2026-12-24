import type { TStanding } from "../src/core/downs";
import type { Seat } from "../src/systems/seat";

import { describe, expect, it } from "vitest";

import { goDown, stepDown, UP } from "../src/core/downs";
import { Turn } from "../src/core/turn";
import { Downs } from "../src/systems/downs";



const RULES = { bleed: 30, help: 3, keep: 0.5, guard: 2 };

/**
 * Someone in a run with others: only what downs look at.
 *
 * @param id Their seat
 * @param standing Where they stand
 * @returns Their seat
 */
function someone(id: number, standing: TStanding): Seat {
  const player = {
    dead: standing.state !== "up",
    revive: () => {
      player.dead = false;
    },
  };

  return { id, standing, player, helping: null, grateful: 0, triggerSpent: false } as unknown as Seat;
}

describe("a round that brings back who's out", () => {
  const nothing = (): void => {};
  const listeners = { down: nothing, up: nothing, out: nothing, helped: nothing, beside: nothing };

  it("does so at once with someone standing", () => {
    const downs = new Downs(new Turn(), listeners, () => "");
    const seats = [someone(0, UP), someone(1, { state: "out" }), someone(2, goDown(RULES))];

    downs.bringBack(seats);
    expect(seats.map(({ standing }) => standing.state)).toEqual(["up", "up", "down"]);
  });

  it("waits for someone to stand when everyone's down, and brings back no one who only bled out since", () => {
    const beside: number[] = [];
    const downs = new Downs(new Turn(), { ...listeners, beside: mate => beside.push(mate.id) }, () => "");
    const seats = [someone(0, goDown(RULES)), someone(1, { state: "out" }), someone(2, { state: "down", bleed: 1, helped: 0 })];

    downs.bringBack(seats);
    downs.update(seats, 2);
    expect(seats.map(({ standing }) => standing.state)).toEqual(["down", "out", "out"]);
    seats[0]?.player.revive(1, 0);
    downs.update(seats, 1);
    expect(seats.map(({ standing }) => standing.state)).toEqual(["up", "up", "out"]);
    expect(beside).toEqual([0]);
    downs.bringBack(seats);
    expect(seats.map(({ standing }) => standing.state)).toEqual(["up", "up", "up"]);
  });
});

describe("downs", () => {
  it("bleeds out when no one comes", () => {
    const down = goDown(RULES);

    expect(stepDown(down, 29, false, RULES).standing.state).toBe("down");
    expect(stepDown(down, 30, false, RULES).standing.state).toBe("out");
  });

  it("gets up with a teammate who holds on long enough, the bleeding waiting meanwhile", () => {
    let standing = goDown(RULES);
    let up = false;

    for (let step = 0; step < 4 && !up; step++) {
      ({ standing, up } = stepDown(standing, 1, true, RULES));
    }

    expect(up).toBe(true);
    expect(standing).toEqual(UP);
  });

  it("starts being helped up over when the teammate lets go", () => {
    const half = stepDown(goDown(RULES), 2, true, RULES).standing;
    const dropped = stepDown(half, 0.1, false, RULES).standing;

    expect(dropped).toMatchObject({ state: "down", helped: 0 });
  });

  it("leaves those who are up, or out, as they are", () => {
    expect(stepDown(UP, 5, false, RULES)).toEqual({ standing: UP, up: false });
    expect(stepDown({ state: "out" }, 5, true, RULES)).toEqual({ standing: { state: "out" }, up: false });
  });
});
