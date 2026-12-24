import type { TNullable } from "@eoussama/core";
import type { TZombieKind } from "../content/zombies";
import type { TContract } from "../core/contracts";
import type { TRandom } from "../core/random";
import type { TRunEvent } from "../core/run-stats";

import { CONTRACTS } from "../content/contracts";
import { ageContract, contractPay, countContract, endContract, rollContract } from "../core/contracts";
import { inOrder } from "../core/words";



/**
 * What the rounds' goals tell the rest of the game.
 */
export interface TGoalsListeners {
  /** A goal was met: which, what it pays, and how many were met in a row with it */
  readonly met: (contract: TContract, points: number, inRow: number) => void;
  /** A goal was missed */
  readonly missed: () => void;
}

/**
 * A goal as the HUD shows it.
 */
export interface TGoalView {
  readonly text: string;
  /** How far along it is, such as `3 / 8`, or `null` for one that only has to last */
  readonly count: TNullable<string>;
  readonly state: TContract["state"];
}

/**
 * The goal each round sets, which pays points when met, more for each met in a row.
 */
export class Goals {
  readonly #random: TRandom;
  readonly #on: TGoalsListeners;
  #contract: TNullable<TContract> = null;
  #round = 1;
  #inRow = 0;

  /**
   * Creates the goals.
   *
   * @param random The random generator
   * @param on Told when a goal is met or missed
   */
  constructor(random: TRandom, on: TGoalsListeners) {
    this.#random = random;
    this.#on = on;
  }

  /**
   * Sets a round's goal.
   *
   * @param round The round that started
   * @param kinds The only kinds of zombie it sends, or `null` for the usual mix
   * @param blasts Whether the player carries anything that blows up
   */
  start(round: number, kinds: TNullable<readonly TZombieKind[]>, blasts: boolean): void {
    this.#round = round;
    this.#contract = rollContract(round, this.#contract?.id ?? null, this.#random, kinds, blasts);
  }

  /**
   * Counts something that happened toward the goal.
   *
   * @param event What happened
   */
  count(event: TRunEvent): void {
    if (this.#contract) {
      this.#settle(countContract(this.#contract, event));
    }
  }

  /**
   * Lets time pass on a goal against the clock.
   *
   * @param seconds Seconds since the round started
   */
  update(seconds: number): void {
    if (this.#contract) {
      this.#settle(ageContract(this.#contract, seconds));
    }
  }

  /**
   * Settles the goal as its round ends.
   */
  end(): void {
    if (this.#contract) {
      this.#settle(endContract(this.#contract));
    }
  }

  /**
   * Forgets every goal, for a fresh run.
   */
  reset(): void {
    this.#contract = null;
    this.#inRow = 0;
  }

  /**
   * How the goal stands, for another device to show.
   *
   * @returns It, or `null` before the first round
   */
  get contract(): TNullable<TContract> {
    return this.#contract;
  }

  /**
   * How many goals were met in a row, which the next one pays more for.
   *
   * @returns How many
   */
  get inRow(): number {
    return this.#inRow;
  }

  /**
   * Has goals settled here from now on, which another device did so far.
   *
   * @param round The round it is, which what they pay goes by
   */
  lead(round: number): void {
    this.#round = round;
  }

  /**
   * Shows a goal as another device tells it stands, which settles it there and not here.
   *
   * @param contract How it stands, or `null` for none
   * @param inRow How many were met in a row before it
   */
  follow(contract: TNullable<TContract>, inRow: number): void {
    this.#contract = contract;
    this.#inRow = inRow;
  }

  /**
   * The goal under way.
   *
   * @returns What the HUD shows of it, or `null` before the first round
   */
  get view(): TNullable<TGoalView> {
    const contract = this.#contract;

    if (!contract) {
      return null;
    }

    const spec = CONTRACTS[contract.id];
    const done = Math.min(contract.target, Math.floor(contract.done));

    return { text: spec.goal(contract.target), count: contract.state === "open" && !spec.lasting ? inOrder(`${done} / ${contract.target}`) : null, state: contract.state };
  }

  /**
   * Takes how the goal stands now, and pays it or lets it go once it's settled.
   *
   * @param contract How it stands
   */
  #settle(contract: TContract): void {
    const was = this.#contract;

    this.#contract = contract;

    if (was?.state !== "open" || contract.state === "open") {
      return;
    }

    if (contract.state === "met") {
      const pay = contractPay(contract, this.#round, this.#inRow);

      this.#inRow += 1;
      this.#on.met(contract, pay, this.#inRow);

      return;
    }

    this.#inRow = 0;
    this.#on.missed();
  }
}
