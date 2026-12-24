import type { TNullable } from "@eoussama/core";

import { chip, element, icon } from "./dom";

import "./kill-feed.css";



/**
 * One end of a line: a player, as everything in a match shows them.
 */
export interface TFeedPlayer {
  readonly name: string;
  readonly picture: string;
  readonly color: string;
}

/**
 * One line of the feed as it's shown.
 */
export interface TFeedView {
  readonly id: number;
  /** Whoever did it, or `null` for nobody */
  readonly by: TNullable<TFeedPlayer>;
  readonly to: TFeedPlayer;
  /** What did it */
  readonly picture: string;
  /** Whether that's a weapon, which points at whoever it hit */
  readonly aimed: boolean;
  /** Whether the player had a part in it */
  readonly own: boolean;
  /** Whether it's about to go */
  readonly leaving: boolean;
}

/**
 * Shows a player at one end of a line.
 *
 * @param player The player
 * @returns Their face and name
 */
function whoIn(player: TFeedPlayer): HTMLElement {
  const { name, picture, color } = player;
  const who = element("span", "feed__who");
  const face = icon("feed__face");

  face.src = picture;
  who.style.setProperty("--tone", color);
  who.append(face, chip("feed__name", name));

  return who;
}

/**
 * Who took out whom in a match, for a while each.
 */
export class KillFeed {
  readonly root = element("div", "feed");
  readonly #lines = new Map<number, HTMLElement>();

  /**
   * Shows the lines that are up.
   *
   * @param lines The lines, oldest first
   */
  show(lines: readonly TFeedView[]): void {
    for (const [id, line] of this.#lines) {
      if (!lines.some(shown => shown.id === id)) {
        line.remove();
        this.#lines.delete(id);
      }
    }

    for (const line of lines) {
      const row = this.#lines.get(line.id) ?? this.#add(line);

      row.classList.toggle("feed__line--leaving", line.leaving);
    }
  }

  /**
   * Adds a line under the rest.
   *
   * @param line The line
   * @returns What shows it
   */
  #add(line: TFeedView): HTMLElement {
    const { id, by, to, picture, aimed, own } = line;
    const row = element("div", own ? "feed__line feed__line--own" : "feed__line");
    const means = icon(aimed ? "feed__means feed__means--aimed" : "feed__means");

    means.src = picture;
    row.append(...(by ? [whoIn(by)] : []), means, whoIn(to));
    this.#lines.set(id, row);
    this.root.append(row);

    return row;
  }
}
