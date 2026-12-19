import { describe, expect, it } from "vitest";

import { revealOpacity } from "../src/core/reveal";



describe("revealOpacity", () => {
  it("shows a label fully up close", () => {
    expect(revealOpacity(0, 64, 128)).toBe(1);
    expect(revealOpacity(64, 64, 128)).toBe(1);
  });

  it("fades it between near and far", () => {
    expect(revealOpacity(96, 64, 128)).toBeCloseTo(0.5);
  });

  it("hides it far away", () => {
    expect(revealOpacity(128, 64, 128)).toBe(0);
    expect(revealOpacity(500, 64, 128)).toBe(0);
  });
});
