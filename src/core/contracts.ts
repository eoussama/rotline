import type { TNullable } from "@eoussama/core";
import type { TContractId, TContractSpec } from "../content/contracts";
import type { TZombieKind } from "../content/zombies";
import type { TRandom } from "./random";
import type { TRunEvent } from "./run-stats";

import { CONTRACT_PAY, CONTRACTS } from "../content/contracts";
import { isSpecial } from "../content/zombies";
import { pickOne } from "./random";



/**
 * A round's goal under way.
 */
export interface TContract {
  readonly id: TContractId;
  readonly target: number;
  /** How far along it is, counted the way it counts */
  readonly done: number;
  readonly state: "open" | "met" | "missed";
}

/**
 * Picks a round's goal, never the last one again, nor one the round or the player has nothing for.
 *
 * @param round The round
 * @param previous The last round's, or `null`
 * @param random The random generator
 * @param kinds The only kinds of zombie the round sends, or `null` for the usual mix
 * @param blasts Whether the player carries anything that blows up
 * @returns The goal, or `null` with none to pick
 */
export function rollContract(round: number, previous: TNullable<TContractId>, random: TRandom, kinds: TNullable<readonly TZombieKind[]> = null, blasts = true): TNullable<TContract> {
  const hunting = kinds === null || kinds.some(isSpecial);
  const picked = pickOne(Object.values(CONTRACTS).filter(spec => spec.from <= round && spec.id !== previous && (hunting || spec.id !== "hunter") && (blasts || spec.id !== "demolition")), random);

  return picked ? { id: picked.id, target: picked.target(round), done: 0, state: "open" } : null;
}

/**
 * How far something in the run carries a goal, counted the way it counts.
 *
 * @param spec The goal
 * @param done How far along it was
 * @param event What happened
 * @returns How far along it is
 */
function counted(spec: TContractSpec, done: number, event: TRunEvent): number {
  switch (spec.id) {
    case "blades":
      return event.kind === "felled" ? done + event.count : done;

    case "precision":
      return event.kind === "critical" ? done + event.count : done;

    case "demolition":
      return event.kind === "blown" ? done + event.count : done;

    case "streak":
      return event.kind === "combo" ? Math.max(done, event.combo) : done;

    case "untouched":
      return event.kind === "hurt" ? done + event.amount : done;

    case "blitz":
      return event.kind === "kill" ? done + 1 : done;

    case "hunter":
      return event.kind === "kill" && isSpecial(event.zombie) ? done + 1 : done;

    case "coins":
      return event.kind === "coin" ? done + 1 : done;
  }
}

/**
 * Counts something that happened toward a goal.
 *
 * @param contract The goal
 * @param event What happened
 * @returns The goal, met or missed once that settles it
 */
export function countContract(contract: TContract, event: TRunEvent): TContract {
  if (contract.state !== "open") {
    return contract;
  }

  const spec = CONTRACTS[contract.id];
  const done = counted(spec, contract.done, event);

  if (done === contract.done) {
    return contract;
  }

  // One that lasts the round is missed by going over; every other is met by getting there.
  return { ...contract, done, state: done < contract.target ? "open" : spec.lasting ? "missed" : "met" };
}

/**
 * Lets time pass on a goal against the clock.
 *
 * @param contract The goal
 * @param seconds Seconds since its round started
 * @returns The goal, missed once its time is up
 */
export function ageContract(contract: TContract, seconds: number): TContract {
  return contract.state === "open" && seconds > (CONTRACTS[contract.id].within ?? Infinity) ? { ...contract, state: "missed" } : contract;
}

/**
 * Settles a goal as its round ends.
 *
 * @param contract The goal
 * @returns The goal, met or missed
 */
export function endContract(contract: TContract): TContract {
  return contract.state === "open" ? { ...contract, state: CONTRACTS[contract.id].lasting ? "met" : "missed" } : contract;
}

/**
 * What meeting a goal pays.
 *
 * @param contract The goal
 * @param round Its round
 * @param inRow How many goals were met in a row before it
 * @returns The points
 */
export function contractPay(contract: TContract, round: number, inRow: number): number {
  const { first, perRound, inRow: each, most } = CONTRACT_PAY;

  return Math.round((first + perRound * (round - 1)) * CONTRACTS[contract.id].pay * Math.min(most, 1 + each * inRow) / 10) * 10;
}
