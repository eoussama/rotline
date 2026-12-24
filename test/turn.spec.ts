import { describe, expect, it } from "vitest";

import { PerSeat, Turn } from "../src/core/turn";



describe("turn", () => {
  it("does something as another seat's doing, then hands the turn back", () => {
    const turn = new Turn();
    const seen = turn.as(2, () => [turn.seat, turn.as(1, () => turn.seat), turn.seat]);

    expect(seen).toEqual([2, 1, 2]);
    expect(turn.seat).toBe(0);
  });

  it("hands the turn back even when what's done fails", () => {
    const turn = new Turn();

    expect(() => turn.as(3, () => {
      throw new Error("no");
    })).toThrow("no");
    expect(turn.seat).toBe(0);
  });
});

describe("what each seat has its own of", () => {
  it("is read and changed for whoever's turn it is", () => {
    const turn = new Turn();
    const held = new PerSeat<string | null>(turn, () => null);

    held.now = "barrel";
    turn.as(1, () => {
      expect(held.now).toBeNull();
      held.now = "crate";
    });

    expect(held.now).toBe("barrel");
    expect(held.of(1)).toBe("crate");
    expect(held.all).toEqual(["barrel", "crate"]);
  });

  it("is forgotten for one of them alone", () => {
    const turn = new Turn();
    const held = new PerSeat<string | null>(turn, () => null);

    held.now = "barrel";
    turn.as(1, () => (held.now = "crate"));
    turn.as(1, () => held.forget());

    expect(held.all).toEqual(["barrel"]);
    expect(held.of(1)).toBeNull();
  });

  it("starts over once it's reset", () => {
    const turn = new Turn();
    const ranks = new PerSeat(turn, () => new Map<string, number>());

    ranks.now.set("toughSkin", 2);
    ranks.reset();

    expect(ranks.now.size).toBe(0);
  });
});

describe("who has the say", () => {
  it("counts what follows from a player's own order as foretold, and what it does to others as news", () => {
    const turn = new Turn();
    const seen = turn.foretell(() => [turn.foretold, turn.as(0, () => turn.foretold), turn.as(1, () => turn.foretold), turn.foretold]);

    expect(seen).toEqual([true, true, false, true]);
    expect(turn.foretold).toBe(false);
  });

  it("carries on from an order as it was given", () => {
    const turn = new Turn();

    expect(turn.foretell(() => turn.foretold, false)).toBe(false);
    expect(turn.foretell(() => turn.foretell(() => turn.foretold, false))).toBe(false);
  });

  it("leaves what has to be decided to whoever runs the game", () => {
    const turn = new Turn();
    const done: boolean[] = [];

    turn.foretell(() => turn.decide(() => done.push(turn.foretold)));
    turn.follows = true;
    turn.foretell(() => turn.decide(() => done.push(turn.foretold)));

    expect(done).toEqual([false]);
  });

  it("knows how far behind each player sees", () => {
    const turn = new Turn();

    turn.lags[2] = 120;

    expect(turn.lag).toBe(0);
    expect(turn.as(2, () => turn.lag)).toBe(120);
  });
});
