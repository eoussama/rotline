import type { TNullable } from "@eoussama/core";
import type { TDevice } from "../input/player-input";

import { t } from "../core/words";
import { pressFor } from "../input/controls";
import { chip, element, icon, playButton, setText } from "./dom";
import "./crew-panel.css";



/**
 * A teammate as the panel shows them.
 */
export interface TMateView {
  readonly seat: number;
  readonly name: string;
  readonly picture: string;
  /** Their seat's color, as CSS */
  readonly color: string;
  readonly state: "up" | "down" | "out";
  /** The share of health they have left, or, down, of the time to help them */
  readonly share: number;
  /** Whether nothing has come from their device for a while */
  readonly silent: boolean;
}

/**
 * A teammate's row on the page.
 */
interface TRow {
  readonly root: HTMLElement;
  /** What it shows now, so a frame that changes nothing touches nothing */
  drawn: string;
}

/**
 * The player's team under their own health: everyone's face, name and health, who's down and who's out, and the
 * button that calls to them. Nothing of it shows in a run played alone.
 */
export class CrewPanel {
  readonly root = element("div", "crew");
  readonly #rows: TRow[] = [];
  readonly #key = element("span", "crew__key hud__key");
  /** Who's in it, whom it's built over for once they change */
  #who = "";

  /**
   * Builds the panel, empty.
   *
   * @param onCall Called as the player calls to their team
   */
  constructor(onCall: () => void) {
    const shout = playButton("crew__shout", t("Call to your team"), onCall);

    shout.tabIndex = -1;
    shout.append(this.#key);
    this.root.append(shout);
    this.root.hidden = true;
  }

  /**
   * Shows the player's team.
   *
   * @param mates Everyone but the player
   * @param device What the player plays with, for the key that calls
   */
  show(mates: readonly TMateView[], device: TNullable<TDevice>): void {
    const who = mates.map(({ seat, name, picture }) => `${seat}|${name}|${picture}`).join();

    this.root.hidden = mates.length === 0;

    if (mates.length === 0) {
      return;
    }

    if (who !== this.#who) {
      this.#who = who;
      this.#fill(mates);
    }

    setText(this.#key, device === "touch" ? "" : pressFor("call", device ?? "keyboard"));

    for (const [index, { state, share, silent }] of mates.entries()) {
      const { [index]: row } = this.#rows;
      const drawn = `${state}|${share.toFixed(3)}|${silent}`;

      if (row && row.drawn !== drawn) {
        row.drawn = drawn;
        row.root.dataset.state = state;
        row.root.toggleAttribute("data-silent", silent);
        row.root.toggleAttribute("data-low", state === "up" && share < 0.35);
        row.root.style.setProperty("--share", share.toFixed(3));
      }
    }
  }

  /**
   * Builds a row for each teammate, in place of those there.
   *
   * @param mates The teammates
   */
  #fill(mates: readonly TMateView[]): void {
    for (const { root } of this.#rows.splice(0)) {
      root.remove();
    }

    for (const { name, picture, color } of mates) {
      const root = element("div", "crew__mate");
      const face = element("span", "crew__face");
      const image = icon("crew__picture");

      image.src = picture;
      root.style.setProperty("--tone", color);
      face.append(image);
      root.append(face, chip("crew__name", name), element("span", "crew__bar"));
      this.#rows.push({ root, drawn: "" });
    }

    this.root.prepend(...this.#rows.map(({ root }) => root));
  }
}
