import type { TNullable } from "@eoussama/core";

import { element, replay, setHidden, setText, setTicking } from "./dom";
import "./special-card.css";



/**
 * The player's own ability since they let it go, as the HUD shows it.
 */
export interface TSpecialView {
  readonly name: string;
  readonly description: string;
  readonly color: string;
  /** The survivor's face */
  readonly portrait: string;
  /** Whether its name is up, and on its way out again */
  readonly titled: boolean;
  readonly leaving: boolean;
  /** How long it still lasts, in seconds, and how much of it that is, or `null` for one over too soon to follow */
  readonly left: TNullable<{ readonly seconds: number; readonly share: number }>;
}

/**
 * How many letters an ability's name fits its band with, past which it's written smaller.
 */
const FITTING = 13;

/**
 * The share of its time from which on an ability is running out.
 */
const LAST_OF_IT = 0.25;

/**
 * Says what the player's ability is as they let it go, across the side of the screen with the survivor's face by it, and
 * counts down for as long as it lasts, under the score.
 */
export class SpecialCard {
  readonly title = element("div", "special");
  readonly timer = element("div", "special-timer");
  readonly #face = element("img", "special__face");
  readonly #name = element("div", "special__name stencil");
  readonly #line = element("div", "special__line");
  readonly #counted = element("span", "special-timer__name");
  readonly #seconds = element("span", "special-timer__seconds");
  readonly #bar = element("span", "special-timer__bar");
  /** What it last showed, so the page is only touched as that changes */
  #shown = "";
  #share = "";

  /**
   * Builds both, out of sight.
   */
  constructor() {
    const words = element("div", "special__words");

    this.#face.alt = "";
    this.#face.draggable = false;
    words.append(this.#name, this.#line);
    this.title.append(element("span", "special__band"), this.#face, words);
    this.title.hidden = true;
    this.timer.append(this.#counted, this.#seconds, this.#bar);
    this.timer.hidden = true;
  }

  /**
   * Shows how the ability stands, or nothing of it.
   *
   * @param special The ability, or `null` with none going on
   */
  show(special: TNullable<TSpecialView>): void {
    const titled = special?.titled === true;

    if (special && titled && this.title.hidden) {
      const { name, description, portrait } = special;

      setText(this.#name, name);
      setText(this.#line, description);
      this.title.style.setProperty("--long", String(Math.max(1, name.length / FITTING)));
      this.#face.src = portrait;
      replay(this.title, "special--in");
    }

    setHidden(this.title, !titled);
    this.title.classList.toggle("special--leaving", special?.leaving === true);

    const left = special?.left ?? null;

    setHidden(this.timer, !left);

    if (!special || !left) {
      this.#paint(special);

      return;
    }

    const { seconds, share } = left;
    const shown = share.toFixed(3);

    this.#paint(special);
    setText(this.#counted, special.name);
    setTicking(this.#seconds, Math.ceil(seconds), String);
    this.timer.classList.toggle("special-timer--last", share <= LAST_OF_IT);

    if (shown !== this.#share) {
      this.#share = shown;
      this.#bar.style.setProperty("--left", shown);
    }
  }

  /**
   * Gives both the ability's color.
   *
   * @param special The ability, or `null` with none going on
   */
  #paint(special: TNullable<TSpecialView>): void {
    const color = special?.color ?? "";

    if (color !== "" && color !== this.#shown) {
      this.#shown = color;
      this.title.style.setProperty("--special", color);
      this.timer.style.setProperty("--special", color);
    }
  }
}
