import { describe, expect, it } from "vitest";

import { isBoss, ZOMBIES } from "../src/content/zombies";
import { seededRandom } from "../src/core/random";
import { armoredDamage, bossBetween, bossFor, castRun, hasDebuted, kindHealth, kindsFor, newcomer, pickKind, putOff, rollElite, specialRound } from "../src/core/roster";



describe("specialRound", () => {
  it("sends hounds every fifth round and the boss every tenth", () => {
    expect([1, 4, 5, 9, 10, 15, 20].map(round => specialRound(round))).toEqual([null, null, "hounds", null, "boss", "hounds", "boss"]);
  });
});

describe("kindsFor", () => {
  it("brings in new kinds as the rounds go on, never the special ones", () => {
    expect(kindsFor(1).map(spec => spec.kind)).toEqual(["walker"]);
    expect(kindsFor(6).map(spec => spec.kind)).toEqual(expect.arrayContaining(["walker", "runner", "crawler", "bloater", "spitter"]));
    expect(kindsFor(9).map(spec => spec.kind)).toEqual(expect.arrayContaining(["brute", "screamer"]));
    expect(kindsFor(99).map(spec => spec.kind)).not.toEqual(expect.arrayContaining(["hound"]));

    for (const special of ["hound", "butcher", "boss", "matriarch", "sawyer"]) {
      expect(kindsFor(99).map(spec => spec.kind)).not.toContain(special);
    }
  });

  it("casts each run its own order of new kinds, one a round at most, only in regular rounds", () => {
    const orders = new Set<string>();

    for (let seed = 0; seed < 40; seed++) {
      const cast = castRun(seededRandom(seed));
      const debuts = Object.entries(cast.debuts);
      const rounds = debuts.map(([, round]) => round);

      // Every kind there is to warn of comes in by round 14, each in a round of its own.
      expect(debuts.map(([kind]) => kind).sort()).toEqual(Object.values(ZOMBIES).filter(spec => spec.tip !== undefined && spec.firstRound !== null).map(spec => spec.kind).sort());
      expect(new Set(rounds).size).toBe(rounds.length);
      expect(Math.max(...rounds)).toBeLessThanOrEqual(14);
      expect(rounds.filter(round => round === 4 || round === 6 || specialRound(round) === null)).toHaveLength(rounds.length);
      orders.add(debuts.toSorted(([, a], [, b]) => a - b).map(([kind]) => kind).join());
    }

    expect(orders.size).toBeGreaterThan(20);
  });

  it("warns of a kind in the round it first comes in, and never before it's there", () => {
    const cast = castRun(seededRandom(4));

    for (const [kind, round] of Object.entries(cast.debuts)) {
      expect(newcomer(round, cast)?.kind).toBe(kind);
      expect(kindsFor(round, cast).map(spec => spec.kind)).toContain(kind);
      expect(kindsFor(round - 1, cast).map(spec => spec.kind)).not.toContain(kind);
    }

    expect(newcomer(1, cast)).toBeNull();
  });

  it("puts a new kind off to the next one's round, and that one to the next, so none is skipped", () => {
    const cast = castRun(seededRandom(4));
    const order = [4, 6, 8, 9, 11, 12, 13, 14].map(round => newcomer(round, cast)?.kind);
    const later = putOff(6, cast);

    expect(newcomer(6, later)).toBeNull();
    // The one before keeps its round, and the last goes past the boss rounds to a regular one.
    expect([4, 8, 9, 11, 12, 13, 14, 16].map(round => newcomer(round, later)?.kind)).toEqual(order);
    expect(later.firstBoss).toBe(cast.firstBoss);
    // Put off again and again, each still comes, in a regular round of its own.
    const last = [4, 6, 8, 9, 11].reduce((moved, round) => putOff(round, moved), cast);
    const rounds = Object.values(last.debuts);

    expect(new Set(rounds).size).toBe(order.length);
    expect(rounds.every(round => specialRound(round) === null)).toBe(true);
    // A round with nothing new to put off leaves the cast be.
    expect(putOff(16, cast)).toBe(cast);
  });

  it("knows which kinds have turned up by a round", () => {
    const cast = castRun(seededRandom(4));

    expect(hasDebuted("runner", 1, cast)).toBe(false);
    expect(hasDebuted("runner", 2, cast)).toBe(true);
    expect(hasDebuted("leaper", (cast.debuts.leaper ?? 0) - 1, cast)).toBe(false);
    expect(hasDebuted("leaper", cast.debuts.leaper ?? 0, cast)).toBe(true);
    expect(hasDebuted("hound", 99, cast)).toBe(false);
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
    expect([7, 17, 27].map(round => specialRound(round))).toEqual(["butcher", "butcher", "butcher"]);
    expect([10, 20, 30, 40].map(round => bossFor(round))).toEqual(["boss", "matriarch", "sawyer", "boss"]);
    expect([10, 20, 30].map(round => bossFor(round, { debuts: {}, firstBoss: 2, off: [] }))).toEqual(["sawyer", "boss", "matriarch"]);
  });

  it("sends a boss between their rounds that neither came last nor comes next", () => {
    for (const firstBoss of [0, 1, 2]) {
      for (let round = 0; round < 60; round++) {
        const cast = { debuts: {}, firstBoss, off: [] };
        const last = Math.floor(round / 10) * 10;
        const between = bossBetween(round, cast);

        expect(between).not.toBe(bossFor(last + 10, cast));

        if (last > 0) {
          expect(between).not.toBe(bossFor(last, cast));
        }
      }
    }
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
  it("counts the Butcher and the bosses, and no one else", () => {
    expect((Object.keys(ZOMBIES) as (keyof typeof ZOMBIES)[]).filter(isBoss).sort()).toEqual(["boss", "butcher", "matriarch", "sawyer"]);
  });
});
