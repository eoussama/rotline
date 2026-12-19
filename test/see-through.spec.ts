import { describe, expect, it } from "vitest";

import { coverage, fadeToward, hides, shownDownTo } from "../src/core/see-through";



describe("seeing through props", () => {
  const player = { box: { left: 10, top: 10, right: 20, bottom: 30 }, depth: 1.03 };

  it("measures how much of a box another covers", () => {
    expect(coverage({ left: 0, top: 0, right: 40, bottom: 20 }, player.box)).toBe(0.5);
    expect(coverage({ left: 20, top: 0, right: 40, bottom: 40 }, player.box)).toBe(0);
  });

  it("hides what's drawn behind an image covering enough of it", () => {
    expect(hides({ box: { left: 0, top: 0, right: 40, bottom: 25 }, depth: 1.04 }, player, 0.35)).toBe(true);
  });

  it("doesn't hide what stands in front, off to the side, or with only its feet covered", () => {
    expect(hides({ box: { left: 0, top: 0, right: 40, bottom: 25 }, depth: 1.02 }, player, 0.35)).toBe(false);
    expect(hides({ box: { left: 20, top: 0, right: 40, bottom: 25 }, depth: 1.04 }, player, 0.35)).toBe(false);
    expect(hides({ box: { left: 0, top: 0, right: 40, bottom: 14 }, depth: 1.04 }, player, 0.35)).toBe(false);
  });

  it("fades toward a target without passing it", () => {
    expect(fadeToward(1, 0.4, 0.25)).toBe(0.75);
    expect(fadeToward(0.5, 0.4, 0.25)).toBe(0.4);
    expect(fadeToward(0.4, 1, 0.25)).toBe(0.65);
  });
});

describe("what shows of a gap", () => {
  const gap = { left: 0, top: 0, right: 64, bottom: 96 };

  it("shows down to the roof of whatever stands in front of it", () => {
    expect(shownDownTo([{ left: 0, top: 45, right: 64, bottom: 90 }], gap)).toBe(45);
  });

  it("shows whole with nothing in front, or only covers off to the side or above", () => {
    expect(shownDownTo([], gap)).toBe(96);
    expect(shownDownTo([{ left: 70, top: 45, right: 90, bottom: 90 }, { left: 0, top: -40, right: 64, bottom: 0 }], gap)).toBe(96);
  });
});
