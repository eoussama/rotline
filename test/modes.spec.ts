import { describe, expect, it } from "vitest";

import { MODE_RULES } from "../src/content/modes";
import { modeOutcome, timeLeft } from "../src/core/modes";



describe("modeOutcome", () => {
  it("lets survival go on until the player falls", () => {
    expect(modeOutcome("survival", 99999, 99)).toBeNull();
  });

  it("ends a run against the clock once time is up", () => {
    expect(modeOutcome("clock", MODE_RULES.clockSeconds - 1, 3)).toBeNull();
    expect(modeOutcome("clock", MODE_RULES.clockSeconds, 3)).toBe("timeUp");
  });

  it("ends a target run once its round is cleared", () => {
    expect(modeOutcome("target", 600, MODE_RULES.targetRound - 1)).toBeNull();
    expect(modeOutcome("target", 600, MODE_RULES.targetRound)).toBe("held");
  });

  it("ends an escape only once the boat's away, and nothing else by it", () => {
    expect(modeOutcome("escape", 99999, 99)).toBeNull();
    expect(modeOutcome("escape", 600, 9, true)).toBe("escaped");
    expect(modeOutcome("survival", 600, 9, true)).toBeNull();
  });
});

describe("timeLeft", () => {
  it("counts down against the clock, never below nothing", () => {
    expect(timeLeft("clock", 20)).toBe(MODE_RULES.clockSeconds - 20);
    expect(timeLeft("clock", MODE_RULES.clockSeconds + 5)).toBe(0);
    expect(timeLeft("survival", 20)).toBeNull();
  });
});
