import type { TModeId } from "../src/content/modes";
import type { TSurvivorId } from "../src/content/survivors";
import type { TGathering } from "../src/net/session";

import { describe, expect, it } from "vitest";
import { USUAL_MATCH } from "../src/content/versus";
import { lacksRivals, sidesText } from "../src/core/room";



/**
 * Builds a room with players in it.
 *
 * @param survivors Whom each plays as, by seat
 * @param changed What's different about it
 * @returns The room
 */
function gatheringOf(survivors: readonly TSurvivorId[], changed: Partial<TGathering> & { readonly mode?: TModeId } = {}): TGathering {
  const { mode = "deathmatch", ...others } = changed;

  return {
    code: "ABCDE",
    strangers: null,
    members: survivors.map((survivor, seat) => ({ seat, survivor, rank: 1, peer: seat, aboard: false })),
    here: 0,
    host: 0,
    hosting: true,
    playing: null,
    startsIn: null,
    seeking: false,
    setup: { mode, threat: 0, seed: "", match: USUAL_MATCH, car: "pickup", off: [] },
    ...others,
  };
}

describe("sidesText", () => {
  it("names who's with whom, for each way to pair them up", () => {
    const { members } = gatheringOf(["sam", "lis", "matt", "vex"]);
    const pairs = [0, 1, 2].map(pairing => sidesText(members, pairing));

    expect(pairs[0]?.[0]).toBe("Sam + Lis");
    expect(new Set(pairs.map(([own]) => own)).size).toBe(3);
    expect(pairs.every(([own, other]) => own.startsWith("Sam + ") && other.split(" + ").length === 2)).toBe(true);
  });

  it("tells two of the same survivor apart", () => {
    const { members } = gatheringOf(["sam", "sam", "lis"]);

    expect(sidesText(members, 0)).toEqual(["Sam 1 + Sam 2", "Lis"]);
  });
});

describe("lacksRivals", () => {
  it("holds for a match with nobody else there, and for no run", () => {
    expect(lacksRivals(gatheringOf(["sam"]))).toBe(true);
    expect(lacksRivals(gatheringOf(["sam", "lis"]))).toBe(false);
    expect(lacksRivals(gatheringOf(["sam"], { mode: "survival" }))).toBe(false);
    expect(lacksRivals(null)).toBe(false);
  });
});
