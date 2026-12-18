import { describe, expect, it } from "vitest";

import { ZOMBIES } from "../src/content/zombies";
import { seededRandom } from "../src/core/random";
import { armoredDamage, kindHealth, kindsFor, pickKind, specialRound } from "../src/core/roster";



describe("specialRound", () => {
  it("sends hounds every fifth round and the boss every tenth", () => {
    expect([1, 4, 5, 9, 10, 15, 20].map(specialRound)).toEqual([null, null, "hounds", null, "boss", "hounds", "boss"]);
  });
});

describe("kindsFor", () => {
  it("brings in new kinds as the rounds go on, never the special ones", () => {
    expect(kindsFor(1).map(spec => spec.kind)).toEqual(["walker"]);
    expect(kindsFor(7).map(spec => spec.kind)).toEqual(["walker", "runner", "crawler", "bloater", "brute"]);
    expect(kindsFor(99).map(spec => spec.kind)).not.toContain("hound");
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
