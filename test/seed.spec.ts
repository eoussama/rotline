import { describe, expect, it } from "vitest";

import { valueNoise } from "../src/core/noise";
import { diceFor, isRolled, mixSeed, randomSeed, seedOf } from "../src/core/seed";



describe("seeds", () => {
  it("reads digits as the number itself, and anything else as the same hash whatever its case", () => {
    expect(seedOf("12345")?.value).toBe(12345);
    expect(seedOf("Rot")?.value).toBe(seedOf("rOT")?.value);
    expect(seedOf("rot")?.value).not.toBe(seedOf("rat")?.value);
    expect(seedOf("   ")).toBeNull();
  });

  it("rolls random seeds six letters long, with no look-alikes", () => {
    for (let index = 0; index < 50; index++) {
      expect(randomSeed().text).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
      expect(isRolled(randomSeed().text)).toBe(true);
    }

    expect(["rot", "ABCDE", "ABCDE1", "abcdef", "BUY MY THINGS", ""].map(isRolled)).toEqual([false, false, false, false, false, false]);
  });

  it("mixes the same inputs the same way, and nearby ones apart", () => {
    expect(mixSeed(7, 1, 2)).toBe(mixSeed(7, 1, 2));
    expect(mixSeed(7, 1, 2)).not.toBe(mixSeed(7, 2, 1));
    expect(diceFor(7, 3)()).toBe(diceFor(7, 3)());
  });
});

describe("value noise", () => {
  it("stays between 0 and 1, the same for the same seed and point", () => {
    for (let index = 0; index < 200; index++) {
      const value = valueNoise(9, 1, index * 0.37, index * 0.11);

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(valueNoise(9, 1, index * 0.37, index * 0.11)).toBe(value);
    }
  });

  it("changes smoothly: nearby points get nearby values", () => {
    for (let index = 0; index < 200; index++) {
      const x = index * 0.173;

      expect(Math.abs(valueNoise(4, 2, x + 0.01, 1.5) - valueNoise(4, 2, x, 1.5))).toBeLessThan(0.05);
    }
  });
});
