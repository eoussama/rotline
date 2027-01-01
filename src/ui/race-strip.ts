import type { TNullable } from "@eoussama/core";
import type { THudRace, TRacerView } from "./race-view";

import { isDefined } from "@eoussama/core";

import { clock } from "../core/format";
import { t } from "../core/words";
import { element, replay, setHidden, setText } from "./dom";
import "./race-strip.css";



/**
 * How much the clock must go up by at once for it to be said, in seconds.
 */
const GAINED = 2;

/**
 * How many places along the way a racer's dot can be: no more than shows, for it not to be moved every frame.
 */
const PLACES = 400;

/**
 * The strip over a race: its clock, with the time a checkpoint puts on it, and the way with its checkpoints and how far
 * along everyone is.
 */
export class RaceStrip {
  /** All of it, to put on the HUD */
  readonly root = element("div", "race");
  readonly #clock = element("span", "race__clock");
  readonly #gained = element("span", "race__gained stencil");
  readonly #way = element("span", "race__way");
  readonly #done = element("span", "race__done");
  readonly #dots = new Map<number, HTMLElement>();
  /** What was on the clock last, or `null` till they're off */
  #seconds: TNullable<number> = null;
  /** The checkpoints that are marked on it */
  #marked: TNullable<readonly number[]> = null;

  /**
   * Builds the strip.
   */
  constructor() {
    this.root.hidden = true;
    this.#gained.hidden = true;
    this.#way.append(this.#done, this.#gained);
    this.root.append(this.#clock, this.#way);
  }

  /**
   * Shows how the race stands.
   *
   * @param race How, or `null` in any other run
   */
  show(race: TNullable<THudRace>): void {
    setHidden(this.root, !race);

    if (!race) {
      this.#seconds = null;
      setHidden(this.#gained, true);

      return;
    }

    const { on, seconds, hurry, checkpoints, racers } = race;
    const gained = on && isDefined(this.#seconds) ? seconds - this.#seconds : 0;

    if (gained > GAINED) {
      setText(this.#gained, t("+{seconds} s", { seconds: Math.round(gained) }));
      this.#gained.hidden = false;
      replay(this.#gained, "race__gained--in");
    }

    // What it starts with isn't gained.
    this.#seconds = on ? seconds : null;
    setText(this.#clock, clock(Math.ceil(seconds)));
    this.root.classList.toggle("race--hurry", hurry);
    this.#mark(checkpoints, racers.find(({ own }) => own)?.share ?? 0);
    this.#place(racers);
  }

  /**
   * Marks the checkpoints along the way, and how much of it the player has behind them.
   *
   * @param checkpoints How far along each is, from 0 to 1, the same list all race
   * @param share How much of the way the player has behind them
   */
  #mark(checkpoints: readonly number[], share: number): void {
    if (this.#marked !== checkpoints) {
      this.#marked = checkpoints;
      this.#way.querySelectorAll(".race__gate").forEach(gate => gate.remove());
      this.#way.append(...checkpoints.map((at, index) => {
        const gate = element("span", index === checkpoints.length - 1 ? "race__gate race__gate--last" : "race__gate");

        gate.style.insetInlineStart = `${at * 100}%`;

        return gate;
      }));
      // Everyone's dot goes over them.
      this.#way.append(...this.#dots.values());
    }

    this.#move(this.#done, "inlineSize", share);
  }

  /**
   * Puts everyone's dot where they are along the way, the player's own over the others'.
   *
   * @param racers Everyone
   */
  #place(racers: readonly TRacerView[]): void {
    for (const [seat, dot] of this.#dots) {
      if (!racers.some(racer => racer.seat === seat)) {
        dot.remove();
        this.#dots.delete(seat);
      }
    }

    for (const { seat, own, color, share } of racers) {
      const dot = this.#dots.get(seat) ?? element("span", own ? "race__dot race__dot--own" : "race__dot");

      if (!this.#dots.has(seat)) {
        this.#dots.set(seat, dot);
        this.#way.append(dot);
      }

      if (dot.dataset.color !== color) {
        dot.dataset.color = color;
        dot.style.background = color;
      }

      this.#move(dot, "insetInlineStart", share);
    }
  }

  /**
   * Sets how far along the way something is, or reaches, only when it shows.
   *
   * @param target What
   * @param side What sets it
   * @param share How far, from 0 to 1
   */
  #move(target: HTMLElement, side: "inlineSize" | "insetInlineStart", share: number): void {
    const at = String(Math.round(share * PLACES));

    if (target.dataset.at !== at) {
      target.dataset.at = at;
      target.style[side] = `${(Number(at) / PLACES) * 100}%`;
    }
  }
}
