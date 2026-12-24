import { describe, expect, it } from "vitest";
import { isVersus } from "../src/content/modes";
import { quickSetup, quickWait } from "../src/core/quick";



describe("quickSetup", () => {
  it("has those who came to play together do so, run after run", () => {
    expect([0, 1, 2, 3].map(played => quickSetup("coop", 3, played).mode)).toEqual(Array.from<string>({ length: 4 }).fill("survival"));
  });

  it("goes through the matches there are for as many, always on equal footing", () => {
    const modesFor = (players: number): ReadonlySet<string> => new Set(Array.from({ length: 12 }, (_, played) => quickSetup("versus", players, played).mode));

    expect([...modesFor(3)].every(mode => isVersus(mode as "deathmatch"))).toBe(true);
    expect(modesFor(3).size).toBeGreaterThan(1);
    // Two against one is no match.
    expect(modesFor(3).has("teams")).toBe(false);
    expect(modesFor(4).has("teams")).toBe(true);
    expect(quickSetup("versus", 4, 5)).toMatchObject({ threat: 0, seed: "", match: { even: true } });
  });
});

describe("quickWait", () => {
  it("waits longest after a run, for its results to be read, and hardly at all once everyone's in", () => {
    expect(quickWait(4, false)).toBeLessThan(quickWait(2, false));
    expect(quickWait(2, false)).toBeLessThan(quickWait(4, true));
  });
});
