import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "../content/perks";
import type { TLedger, TLedgerSection } from "../core/ledger";
import type { TCast } from "../core/roster";
import type { TRunStats } from "../core/run-stats";
import type { TScore } from "../core/scoring";
import type { Turn } from "../core/turn";
import type { Goals } from "./goals";
import type { PerkMachines } from "./perk-machines";
import type { TSentProfile } from "./profiles";
import type { TRun } from "./run";
import type { Seat, TProfile, TStint } from "./seat";
import type { TFittings, TRounds } from "./spent";

import { invariant } from "@eoussama/core";

import { soundTallies } from "../core/amounts";
import { ledgerSection } from "../core/ledger";
import { readProfile, sentProfile } from "./profiles";
import { apart, revise, together } from "./spent";



/**
 * How often what the run's clocks say is told again, in seconds, so none drifts from the host's.
 */
const BEAT = 4;

/**
 * How far a clock may drift before it's put right, in seconds: less isn't worth a jump on the screen.
 */
const DRIFT = 0.25;

/**
 * What a ledger of the run works with.
 */
export interface TRunLedgerNeeds {
  readonly turn: Turn;
  readonly run: () => TRun;
  readonly seats: readonly Seat[];
  readonly perks: () => PerkMachines;
  /** Called as the cards dealt to the player whose turn it is come, change or go */
  readonly dealt: () => void;
  /** Takes someone into the run, told by the host that they're in it, and says whether they are here too by now */
  readonly enroll: (seat: number, profile: TProfile) => boolean;
  /** Has someone be gone who the host tells is */
  readonly dismiss: (seat: number) => void;
}

/**
 * What's told of the run: to everyone, and to each player alone.
 */
export interface TRunLedger {
  readonly shared: TLedger;
  /** What the player whose turn it is has, which only they are told */
  readonly own: TLedger;
}

/**
 * What a run comes to, but for its clocks.
 */
type TRunWhat = Pick<TRun, "first" | "cleared" | "outcome" | "modifier" | "bounty" | "lost" | "over"> & Pick<TRun["rounds"], "round" | "phase"> & { readonly cast: Omit<TCast, "off">; readonly beat: number };

/**
 * What a run's clocks say: how long it has lasted, and how long ago or how soon what else is timed was or is.
 */
interface TRunWhen {
  readonly seconds: number;
  readonly timer: number;
  readonly toSpawn: number;
  readonly fought: number;
  readonly titled: number;
  readonly endless: number;
}

/**
 * Tells of the run itself: its round, its modifier and how it ends.
 *
 * @param run Gets the run under way
 * @returns The section
 */
function runSection(run: TRunLedgerNeeds["run"]): TLedgerSection {
  return ledgerSection<TRunWhat, TRunWhen>({
    list: () => {
      const { seconds, rounds: { round, phase, timer, toSpawn }, roundStartedAt, titledAt, endlessTimer, first, cast: { debuts, firstBoss }, cleared, outcome, modifier, bounty, lost, over } = run();

      return [[0, { round, phase, first, cast: { debuts, firstBoss }, cleared, outcome, modifier, bounty, lost, over, beat: Math.floor(seconds / BEAT) }, { seconds, timer, toSpawn, fought: seconds - roundStartedAt, titled: seconds - titledAt, endless: endlessTimer }]];
    },
    put: (_, { round, phase, first, cast, cleared, outcome, modifier, bounty, lost, over }, { seconds, timer, toSpawn, fought, titled, endless }) => {
      const own = run();
      const now = Math.abs(seconds - own.seconds) > DRIFT ? seconds : own.seconds;

      // What's left out of the run was settled before it, and read as it was.
      Object.assign(own, { first, cast: { ...cast, off: own.cast.off }, cleared, outcome, modifier, bounty, lost, over, seconds: now, rounds: { round, phase, timer, toSpawn }, roundStartedAt: now - fought, titledAt: now - titled, endlessTimer: endless });

      return true;
    },
  });
}

/**
 * Tells what everyone has made of the run so far, for the others to see.
 *
 * @param seats Everyone's seats
 * @param turn Whose turn it is
 * @returns The section
 */
function crewSection(seats: readonly Seat[], turn: Turn): TLedgerSection {
  return ledgerSection<Pick<TScore, "earned" | "kills"> & Pick<TRunStats, "helps"> & Pick<Seat, "eager">>({
    list: () => seats.flatMap(({ id, away, eager, stint: { score: { earned, kills }, stats: { helps } } }) => (away ? [] : [[id, { earned: Math.floor(earned), kills, helps, eager }] as const])),
    put: (id, { helps, eager, ...made }) => {
      const seat = seats[Number(id)];

      // They start over as they come in, so it waits for that.
      if (!seat || seat.away) {
        return false;
      }

      seat.eager = eager;

      // A player knows better of themselves.
      if (seat.id !== turn.here) {
        seat.stint.score = { ...seat.stint.score, ...made };
        seat.stint.stats = { ...seat.stint.stats, helps };
      }

      return true;
    },
    // Whoever isn't there anymore goes from the roster.
    undoes: () => true,
  });
}

/**
 * Tells a player what they carry.
 *
 * @param seat Gets their seat
 * @returns The section
 */
function loadoutSection(seat: () => Seat): TLedgerSection {
  return ledgerSection<{ readonly rev: number; readonly fittings: TFittings }, TRounds>({
    list: () => {
      const own = seat();
      const { fittings, rounds } = apart(own.arsenal.loadout);

      // As long as it's the same one, so are the fittings, which are quick to compare then.
      return [[0, { rev: revise(own), fittings: own.fittings ?? fittings }, rounds]];
    },
    put: (_, { rev, fittings }, rounds) => {
      const own = seat();
      const loadout = together(fittings, rounds);

      if (loadout) {
        own.arsenal.loadout = loadout;
        own.fittings = fittings;
        own.rev = rev;
      }

      return true;
    },
  });
}

/**
 * Tells a player which perks they have, and how high each is ranked.
 *
 * @param seat Gets their seat
 * @param perks Gets the machines that sold them
 * @returns The section
 */
function perkSection(seat: () => Seat, perks: TRunLedgerNeeds["perks"]): TLedgerSection {
  return ledgerSection<number>({
    list: () => [...perks().owned].map(perk => [perk, perks().rank(perk)]),
    put: (key, rank) => {
      const perk = key as TPerkId;
      const { arsenal, perks: kit } = seat();
      const { loadout } = arsenal;

      while (perks().rank(perk) < rank) {
        const before = perks().rank(perk);

        perks().buy(perk);
        invariant(perks().rank(perk) > before, "A perk is told of at a rank there isn't");
      }

      kit.apply(perk);
      // What it does to what they carry is told of on its own.
      arsenal.loadout = loadout;

      return true;
    },
  });
}

/**
 * Tells of what each player has made of the run and what they carry, and of the run itself.
 *
 * @param needs What it works with
 * @returns What's told to everyone, and what to each player alone
 */
export function runLedger(needs: TRunLedgerNeeds): TRunLedger {
  const { turn, run, seats, perks, dealt, enroll, dismiss } = needs;
  const seat = (): Seat => {
    const { [turn.seat]: own } = seats;

    invariant(own, `Nobody sits in seat ${turn.seat}`);

    return own;
  };

  return {
    shared: new Map([
      ["run", runSection(run)],
      ["roster", ledgerSection<TNullable<TSentProfile>>({
        // Seats no one's in are told of too: whoever was in one may have gone while someone else was still coming.
        list: () => seats.map(({ id, away, profile }) => [id, away ? null : sentProfile(profile)] as const),
        put: (id, profile) => {
          if (profile) {
            return enroll(Number(id), readProfile(profile));
          }

          dismiss(Number(id));

          return true;
        },
        drop: id => dismiss(Number(id)),
      })],
      ["crew", crewSection(seats, turn)],
    ]),
    own: new Map([
      ["perks", perkSection(seat, perks)],
      ["loadout", loadoutSection(seat)],
      // Which of those that came along with them fell, as no one sees that anymore once they're gone from where they lay.
      ["pack", ledgerSection<true>({
        list: () => seat().pack.lost.map(slot => [slot, true]),
        put: (slot) => {
          seat().pack.mourn(Number(slot), true);

          return true;
        },
        drop: slot => seat().pack.mourn(Number(slot), false),
      })],
      ["score", ledgerSection<Omit<TScore, "comboTimer"> & Pick<TStint, "lent" | "skipped">, number>({
        list: () => {
          const { score: { comboTimer, ...score }, lent, skipped } = seat().stint;

          return [[0, { ...score, lent, skipped }, comboTimer]];
        },
        put: (_, told, comboTimer) => {
          const { stint } = seat();
          // It's banked from on this device, so it isn't taken at anyone's word.
          const { lent, skipped, ...score } = soundTallies({ ...told, comboTimer }, { ...stint.score, lent: stint.lent, skipped: stint.skipped });

          // What they're lent isn't earned.
          Object.assign(stint, { lent, skipped, given: stint.given + lent - stint.lent, score });

          return true;
        },
      })],
      ["goal", ledgerSection<Pick<Goals, "contract" | "inRow">>({
        list: () => {
          const { contract, inRow } = seat().goals;

          return [[0, { contract, inRow }]];
        },
        put: (_, { contract, inRow }) => {
          seat().goals.follow(contract, inRow);

          return true;
        },
      })],
      ["bench", ledgerSection<Pick<TStint, "choices" | "pickPrice" | "rerolls" | "hand">>({
        list: () => {
          const { choices, pickPrice, rerolls, hand } = seat().stint;

          return choices.length > 0 ? [[0, { choices, pickPrice, rerolls, hand }]] : [];
        },
        put: (_, { choices, pickPrice, rerolls, hand }) => {
          Object.assign(seat().stint, { choices, pickPrice, rerolls, hand, highlighted: 0 });
          dealt();

          return true;
        },
        drop: () => {
          seat().stint.choices = [];
          dealt();
        },
      })],
      ["stats", ledgerSection<TRunStats>({
        list: () => [[0, seat().stint.stats]],
        put: (_, stats) => {
          const { stint } = seat();

          stint.stats = soundTallies(stats, stint.stats);

          return true;
        },
      })],
    ]),
  };
}
