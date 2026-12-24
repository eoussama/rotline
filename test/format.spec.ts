import { describe, expect, it } from "vitest";

import { clock, ordinal, points } from "../src/core/format";



describe("clock", () => {
  it("shows minutes and padded seconds, dropping fractions", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(65.9)).toBe("1:05");
    expect(clock(3600)).toBe("60:00");
  });
});

describe("ordinal", () => {
  it("names the places after first", () => {
    expect([2, 3, 4].map(ordinal)).toEqual(["2nd", "3rd", "4th"]);
  });
});

describe("points", () => {
  it("groups thousands and drops fractions", () => {
    expect(points(950)).toBe("950");
    expect(points(12480.7)).toBe("12,480");
  });
});
