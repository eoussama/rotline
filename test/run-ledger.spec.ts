import type { TLedgerSection } from "../src/core/ledger";
import type { TRunLedgerNeeds } from "../src/systems/run-ledger";
import type { TStint } from "../src/systems/seat";

import { invariant } from "@eoussama/core";
import { describe, expect, it } from "vitest";

import { soundTallies } from "../src/core/amounts";
import { BARE_STOCK } from "../src/core/armory";
import { bankRun, NO_PROGRESS, readProgress } from "../src/core/progress";
import { createStats } from "../src/core/run-stats";
import { createScore } from "../src/core/scoring";
import { Turn } from "../src/core/turn";
import { LedgerKeeper, LedgerTeller } from "../src/net/ledger";
import { Goals } from "../src/systems/goals";
import { runLedger } from "../src/systems/run-ledger";
import { createStint } from "../src/systems/seat";



const SAVED = { ...NO_PROGRESS, bank: 480_000, mastery: { sam: 90_000 } };

/**
 * Someone following a run another player's device decides: only what the ledger touches of them.
 *
 * @returns How their run stands, and what the ledger puts in it
 */
function guest(): { readonly stint: TStint; readonly goals: Goals; readonly part: (name: string) => TLedgerSection } {
  const stint: TStint = { ...createStint(), score: { ...createScore(), earned: 1200 }, given: 500, highlighted: 2 };
  const goals = new Goals(Math.random, { met: () => {}, missed: () => {} });
  const needs = { turn: new Turn(), seats: [{ id: 0, stint, goals }], dealt: () => {} } as unknown as TRunLedgerNeeds;
  const { own } = runLedger(needs);

  return {
    stint,
    goals,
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

    part("score").put(0, { score: 900, earned: 4000, kills: 31, combo: 3, bestCombo: 12, lent: 250, skipped: 6 }, 1.5);
    part("stats").put(0, { ...createStats(), kills: 31, bosses: 2, shotsByGun: { pistol: 40 } }, null);

    expect(stint.score).toEqual({ score: 900, earned: 4000, kills: 31, combo: 3, bestCombo: 12, comboTimer: 1.5 });
    // What they were lent for coming late isn't theirs to bank.
    expect(stint).toMatchObject({ lent: 250, skipped: 6, given: 750 });
    expect(stint.stats).toMatchObject({ kills: 31, bosses: 2, shotsByGun: { pistol: 40 } });
    expect(kept(stint)).toMatchObject({ bank: 483_250, mastery: { sam: 93_250 } });
  });

  it.each([Infinity, -Infinity, Number.NaN, -5000, 1e300, null, "4000", undefined])("never costs them what they saved, as with %s points", (earned) => {
    const { stint, part } = guest();

    part("score").put(0, { score: 900, earned, kills: 31, combo: 0, bestCombo: 0, lent: 0 }, 0);

    expect(stint.score).toMatchObject({ earned: 1200, kills: 31 });
    expect(kept(stint)).toMatchObject({ bank: 480_700, mastery: { sam: 90_700 } });
  });

  it("only deals cards along with them, and nothing of what they banked", () => {
    const { stint, part } = guest();

    part("bench").put(0, { choices: ["card"], pickPrice: 1500, rerolls: 1, hand: 4, banked: { earned: 0, points: 0, rate: -480, rank: null }, given: -1e9 }, null);

    expect(stint).toMatchObject({ choices: ["card"], pickPrice: 1500, rerolls: 1, hand: 4, highlighted: 0, banked: null, given: 500 });
    expect(kept(stint).bank).toBe(480_700);
  });
});

describe("who's in a run", () => {
  it("is told of everyone who's gone too, for someone who came while they went", () => {
    const profile = { survivor: "sam", rank: 1, boons: new Set(), stock: BARE_STOCK } as const;
    const told: (readonly [string, number])[] = [];
    const roster = (away: readonly boolean[]): TLedgerSection => {
      const needs = {
        turn: new Turn(),
        seats: away.map((gone, id) => ({ id, away: gone, profile })),
        enroll: (seat: number) => told.push(["in", seat]) > 0,
        dismiss: (seat: number) => told.push(["gone", seat]),
      } as unknown as TRunLedgerNeeds;
      const section = runLedger(needs).shared.get("roster");

      invariant(section, "There's no roster");

      return section;
    };
    const keeper = new LedgerKeeper(new Map([["roster", roster([false, false, false])]]));

    keeper.take(new LedgerTeller(new Map([["roster", roster([false, true, false])]])).whole());

    expect(told).toEqual([["in", 0], ["gone", 1], ["in", 2]]);
    expect(keeper.early).toBe(0);
  });
});

describe("a run that's taken over", () => {
  it("is told which pugs fell, and which didn't after all", () => {
    const lost = new Set([0, 2]);
    const pack = {
      get lost() {
        return [...lost];
      },
      mourn: (slot: number, fell: boolean) => (fell ? lost.add(slot) : lost.delete(slot)),
    };
    const part = runLedger({ turn: new Turn(), seats: [{ id: 0, pack }] } as unknown as TRunLedgerNeeds).own.get("pack");

    invariant(part, "There's nothing about pugs");

    const own = new Map([["pack", part]]);
    const whole = new LedgerTeller(own).whole();

    lost.clear();
    lost.add(1);
    expect(new LedgerKeeper(own).settle(whole)).toBe(true);
    expect([...lost]).toEqual([0, 2]);
  });

  it.each([{ id: "blades", target: 20, done: 4, state: "open" } as const, null])("goes on from how many goals each player met in a row, with %o set", (contract) => {
    const [host, heir] = [guest(), guest()];

    host.goals.follow(contract, 3);
    for (const [key, what, when] of host.part("goal").list()) {
      heir.part("goal").put(key, what, when);
    }

    expect(heir.goals.contract).toEqual(host.goals.contract);
    expect(heir.goals.inRow).toBe(3);
  });
});

describe("tallies told by someone else", () => {
  it("are only those there are", () => {
    expect(soundTallies({ kills: 3, given: 9 } as { readonly kills: number }, { kills: 1 })).toEqual({ kills: 3 });
  });

  it("stay as they were where one couldn't be so, however deep", () => {
    const own = { shots: { pistol: 3 }, kinds: { runner: 2 }, levels: [1], kills: 4 };

    expect(soundTallies({ shots: { pistol: Infinity }, kinds: { runner: 3 }, levels: { brute: 1 } as never, kills: 5 }, own)).toEqual({ ...own, kinds: { runner: 3 }, kills: 5 });
  });

  it.each<unknown>(["Infinity", null, true, { valueOf: 1, toString: 1, more: "x" }, { deep: { deeper: Number.NaN } }])("never hold anything but amounts, such as %j", (odd) => {
    expect(soundTallies({ kinds: { runner: odd as never } }, { kinds: { runner: 2 } })).toEqual({ kinds: { runner: 2 } });
  });
});

describe("banking a run whose score went wrong", () => {
  it.each([Infinity, Number.NaN, -3000])("leaves the bank as it was, with %s points", (earned) => {
    expect(bankRun(SAVED, { earned, survivor: "sam", day: null, brought: [], threat: 0 }).progress).toMatchObject({ bank: 480_000, mastery: { sam: 90_000 } });
  });
});
