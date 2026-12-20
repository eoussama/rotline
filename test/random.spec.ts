import { describe, expect, it } from "vitest";

import { pickDistinct, pickWeighted, seededRandom } from "../src/core/random";



describe("seededRandom", () => {
  it("repeats the same numbers for the same seed", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);

    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("gives different numbers for different seeds", () => {
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it("stays between 0 and 1", () => {
    const random = seededRandom(7);

    for (let draw = 0; draw < 1000; draw++) {
      const value = random();

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("pickDistinct", () => {
  it("picks the requested number of distinct items", () => {
    const picked = pickDistinct(["a", "b", "c", "d", "e"], 3, seededRandom(3));

    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
  });

  it("returns all items when asked for more than there are", () => {
    expect(pickDistinct(["a", "b"], 5, seededRandom(3)).sort()).toEqual(["a", "b"]);
  });
});

describe("pickWeighted", () => {
  it("picks each index as often as its weight", () => {
    const random = seededRandom(9);
    const counts = [0, 0, 0];

    for (let roll = 0; roll < 4000; roll++) {
      counts[pickWeighted([1, 3, 0], random) ?? 0]!++;
    }

    expect(counts[2]).toBe(0);
    expect(counts[1]! / counts[0]!).toBeGreaterThan(2.5);
    expect(counts[1]! / counts[0]!).toBeLessThan(3.5);
  });

  it("never picks a weight of nothing or less, even at the very end of the roll", () => {
    expect(pickWeighted([2, 1, -4], () => 0.999999)).toBe(1);
    expect(pickWeighted([0, 5, 0], () => 0)).toBe(1);
  });

  it("picks nothing when no weight is above nothing", () => {
    expect(pickWeighted([], () => 0.5)).toBeNull();
    expect(pickWeighted([0, -1], () => 0.5)).toBeNull();
  });
});
