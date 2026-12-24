import { describe, expect, it } from "vitest";

import { readLink, shareText } from "../src/ui/share";



const RUN = { round: 14, score: 42_000, kills: 1234, mode: "Survival", day: null, threat: 0 };

describe("sharing a run", () => {
  it("says how it went, and dares a friend to the same town", () => {
    expect(shareText(RUN)).toBe("I scored 42,000 in Rotline.\nSurvival · Round 14 · 1,234 kills\nCan you beat it in the same town?");
  });

  it("names a daily run's day, and the threat it was played at", () => {
    expect(shareText({ ...RUN, day: "2026-12-23" })).toContain("daily run of 2026-12-23");
    expect(shareText({ ...RUN, threat: 3 })).toContain("Threat 3");
    expect(shareText({ ...RUN, round: null })).not.toContain("Round");
  });
});

describe("a link to a shared run", () => {
  it("names its town's seed, whatever the site it was shared on adds to it", () => {
    expect(readLink("?seed=rot")).toBe("rot");
    expect(readLink("?seed=rot&fbclid=IwAR0&utm_source=chat&toString=1")).toBe("rot");
  });

  it("names none without a seed, or with an empty one", () => {
    expect(readLink("")).toBeNull();
    expect(readLink("?seed=%20")).toBeNull();
    expect(readLink("?dev")).toBeNull();
  });
});
