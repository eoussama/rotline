import { describe, expect, it } from "vitest";

import { isBoss, ZOMBIES } from "../src/content/zombies";
import { seededRandom } from "../src/core/random";
import { armoredDamage, bossFor, kindHealth, kindsFor, pickKind, rollElite, specialRound } from "../src/core/roster";



describe("specialRound", () => {
  it("sends hounds every fifth round and the boss every tenth", () => {
    expect([1, 4, 5, 9, 10, 15, 20].map(specialRound)).toEqual([null, null, "hounds", null, "boss", "hounds", "boss"]);
  });
});

describe("kindsFor", () => {
  it("brings in new kinds as the rounds go on, never the special ones", () => {
    expect(kindsFor(1).map(spec => spec.kind)).toEqual(["walker"]);
    expect(kindsFor(6).map(spec => spec.kind)).toEqual(["walker", "runner", "crawler", "bloater", "spitter"]);
    expect(kindsFor(9).map(spec => spec.kind)).toEqual(expect.arrayContaining(["brute", "screamer"]));
    expect(kindsFor(99).map(spec => spec.kind)).not.toEqual(expect.arrayContaining(["hound"]));

    for (const special of ["hound", "butcher", "boss", "matriarch"]) {
      expect(kindsFor(99).map(spec => spec.kind)).not.toContain(special);
    }
  });

  it("brings in one new kind a round at most, and only in regular rounds", () => {
    const rounds = Object.values(ZOMBIES).map(spec => spec.firstRound).filter(round => round !== null);

    expect(new Set(rounds).size).toBe(rounds.length);
    expect(rounds.map(specialRound).every(special => special === null)).toBe(true);
  });
});

describe("pickKind", () => {
  it("only sends walkers at first", () => {
    const random = seededRandom(3);

    expect(Array.from({ length: 50 }, () => pickKind(1, random)).every(kind => kind === "walker")).toBe(true);
  });

  it("mixes kinds by weight later, walkers most of all", () => {
    const random = seededRandom(7);
    const picks = Array.from({ length: 2000 }, () => pickKind(8, random));
    const count = (kind: string): number => picks.filter(pick => pick === kind).length;

    expect(count("walker")).toBeGreaterThan(count("runner"));
    expect(count("runner")).toBeGreaterThan(count("brute"));
    expect(count("brute")).toBeGreaterThan(0);
  });

  it("sends only hounds in hound rounds", () => {
    expect(pickKind(5, seededRandom(1))).toBe("hound");
  });
});

describe("kindHealth", () => {
  it("scales the round's health by kind, never below one hit", () => {
    expect(kindHealth("brute", 2)).toBe(12);
    expect(kindHealth("runner", 1)).toBe(1);
  });
});

describe("armoredDamage", () => {
  const facingRight = { x: 1, y: 0 };

  it("softens hits to a brute's front", () => {
    expect(armoredDamage("brute", facingRight, { x: -1, y: 0 }, 10)).toBeCloseTo(10 * ZOMBIES.brute.frontArmor);
  });

  it("lets hits from the side and back through in full", () => {
    expect(armoredDamage("brute", facingRight, { x: 0, y: 1 }, 10)).toBe(10);
    expect(armoredDamage("brute", facingRight, { x: 1, y: 0 }, 10)).toBe(10);
  });

  it("leaves unarmored kinds alone", () => {
    expect(armoredDamage("walker", facingRight, { x: -1, y: 0 }, 10)).toBe(10);
  });
});

describe("special rounds", () => {
  it("brings the Butcher on the 7th of every ten, and the bosses in turn on every 10th", () => {
    expect([7, 17, 27].map(specialRound)).toEqual(["butcher", "butcher", "butcher"]);
    expect([10, 20, 30, 40].map(bossFor)).toEqual(["boss", "matriarch", "boss", "matriarch"]);
  });
});

describe("rollElite", () => {
  it("never makes an elite in the early rounds", () => {
    expect(rollElite(5, () => 0)).toBeNull();
  });

  it("makes elites more often as the rounds go on, up to a limit", () => {
    const random = seededRandom(5);
    const share = (round: number): number => Array.from({ length: 4000 }, () => rollElite(round, random)).filter(elite => elite !== null).length / 4000;

    expect(share(8)).toBeLessThan(share(16));
    expect(share(60)).toBeLessThanOrEqual(0.3);
  });

  it("makes a round that calls for more elites full of them from its start, up to a limit", () => {
    const random = seededRandom(7);
    const share = (round: number): number => Array.from({ length: 4000 }, () => rollElite(round, random, 3)).filter(elite => elite !== null).length / 4000;

    expect(share(4)).toBeGreaterThan(0.3);
    expect(share(60)).toBeLessThanOrEqual(0.62);
  });

  it("picks every kind of elite", () => {
    const random = seededRandom(9);
    const kinds = new Set(Array.from({ length: 2000 }, () => rollElite(40, random)).filter(elite => elite !== null));

    expect(kinds.size).toBe(4);
  });
});

describe("isBoss", () => {
  it("counts the Butcher and both bosses, and no one else", () => {
    expect((Object.keys(ZOMBIES) as (keyof typeof ZOMBIES)[]).filter(isBoss).sort()).toEqual(["boss", "butcher", "matriarch"]);
  });
});
