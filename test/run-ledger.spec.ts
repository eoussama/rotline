import type { TLedgerSection } from "../src/core/ledger";
import type { TRunLedgerNeeds } from "../src/systems/run-ledger";
import type { TStint } from "../src/systems/seat";

import { invariant } from "@eoussama/core";
import { describe, expect, it } from "vitest";

import { soundTallies } from "../src/core/amounts";
import { bankRun, NO_PROGRESS, readProgress } from "../src/core/progress";
import { createStats } from "../src/core/run-stats";
import { createScore } from "../src/core/scoring";
import { Turn } from "../src/core/turn";
import { runLedger } from "../src/systems/run-ledger";



const SAVED = { ...NO_PROGRESS, bank: 480_000, mastery: { sam: 90_000 } };

/**
 * Someone following a run another player's device decides: only what the ledger touches of them.
 *
 * @returns How their run stands, and what the ledger puts in it
 */
function guest(): { readonly stint: TStint; readonly part: (name: string) => TLedgerSection } {
  const stint = { score: { ...createScore(), earned: 1200 }, lent: 0, stats: createStats(), banked: null, given: 500, choices: [], pickPrice: null, rerolls: 0, highlighted: 2 } as unknown as TStint;
  const needs = { turn: new Turn(), seats: [{ id: 0, stint }], dealt: () => {} } as unknown as TRunLedgerNeeds;
  const { own } = runLedger(needs);

  return {
    stint,
    part: (name) => {
      const section = own.get(name);

      invariant(section, `There's no part called ${name}`);

      return section;
    },
  };
}

/**
 * Banks what a guest's run came to, saves it, and reads it again.
 *
 * @param stint How their run stands
 * @returns What they have then
 */
function kept(stint: TStint): ReturnType<typeof readProgress> {
  const { progress } = bankRun(SAVED, { earned: stint.score.earned - stint.given, survivor: "sam", day: null, brought: [], threat: 0 }, stint.banked);

  return readProgress(JSON.parse(JSON.stringify(progress)));
}

describe("what a host tells of a guest's run", () => {
  it("is taken in as it's told", () => {
    const { stint, part } = guest();

    part("score").put(0, { score: 900, earned: 4000, kills: 31, combo: 3, bestCombo: 12, lent: 250 }, 1.5);
    part("stats").put(0, { ...createStats(), kills: 31, bosses: ["brute"], shotsByGun: { pistol: 40 } }, null);

    expect(stint.score).toEqual({ score: 900, earned: 4000, kills: 31, combo: 3, bestCombo: 12, comboTimer: 1.5 });
    expect(stint.lent).toBe(250);
    expect(stint.stats).toMatchObject({ kills: 31, bosses: ["brute"], shotsByGun: { pistol: 40 } });
    expect(kept(stint)).toMatchObject({ bank: 483_500, mastery: { sam: 93_500 } });
  });

  it.each([Infinity, -Infinity, Number.NaN, -5000, 1e300, null, "4000", undefined])("never costs them what they saved, as with %s points", (earned) => {
    const { stint, part } = guest();

    part("score").put(0, { score: 900, earned, kills: 31, combo: 0, bestCombo: 0, lent: 0 }, 0);

    expect(stint.score).toMatchObject({ earned: 1200, kills: 31 });
    expect(kept(stint)).toMatchObject({ bank: 480_700, mastery: { sam: 90_700 } });
  });

  it("only deals cards along with them, and nothing of what they banked", () => {
    const { stint, part } = guest();

    part("bench").put(0, { choices: ["card"], pickPrice: 1500, rerolls: 1, banked: { earned: 0, points: 0, rate: -480, rank: null }, given: -1e9 }, null);

    expect(stint).toMatchObject({ choices: ["card"], pickPrice: 1500, rerolls: 1, highlighted: 0, banked: null, given: 500 });
    expect(kept(stint).bank).toBe(480_700);
  });
});

describe("tallies told by someone else", () => {
  it("are only those there are", () => {
    expect(soundTallies({ kills: 3, given: 9 } as { readonly kills: number }, { kills: 1 })).toEqual({ kills: 3 });
  });

  it("stay as they were where one couldn't be so, however deep", () => {
    const own = { shots: { pistol: 3 }, bosses: ["brute"], kills: 4 };

    expect(soundTallies({ shots: { pistol: Infinity }, bosses: { brute: 1 } as never, kills: 5 }, own)).toEqual({ ...own, kills: 5 });
  });
});

describe("banking a run whose score went wrong", () => {
  it.each([Infinity, Number.NaN, -3000])("leaves the bank as it was, with %s points", (earned) => {
    expect(bankRun(SAVED, { earned, survivor: "sam", day: null, brought: [], threat: 0 }).progress).toMatchObject({ bank: 480_000, mastery: { sam: 90_000 } });
  });
});
