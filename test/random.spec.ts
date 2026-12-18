import { describe, expect, it } from "vitest";

import { pickDistinct, seededRandom } from "../src/core/random";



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
