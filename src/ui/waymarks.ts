import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "../core/vec";

import { markIn } from "../core/view";
import { element, icon } from "./dom";



/**
 * How far over something in sight its mark hovers, in pixels, so it never covers what it marks.
 */
const HOVER = 46;

/**
 * Somewhere to go, marked on the screen.
 */
export interface TWaymark {
  readonly id: string;
  /** Its picture, as an image address, and its color, as CSS */
  readonly picture: string;
  readonly color: string;
  /** Where it is, in pixels on the page */
  readonly at: TVec;
  /** How far along something there is, from 0 to 1, shown round it, or `null` */
  readonly share: TNullable<number>;
  /** Whether the player is wanted there now */
  readonly urgent: boolean;
  /** Whether it goes while its place is in sight, for what's plain to see there */
  readonly quiet?: boolean;
}

/**
 * A mark on the page, and what it last showed, so the page is touched only when that changes.
 */
interface TPin {
  readonly root: HTMLElement;
  drawn: string;
}

/**
 * Small marks for where to go next: over a place in sight, or at the screen's edge the way it lies, with an
 * arrow. The stylesheet gives them the room the rest of the HUD leaves.
 */
export class Waymarks {
  readonly root = element("div", "hud__waymarks");
  readonly #pins = new Map<string, TPin>();
  #room: TBox = { left: 0, top: 0, right: 0, bottom: 0 };

  /**
   * Keeps the room up with the page's size.
   */
  constructor() {
    new ResizeObserver(() => this.#measure()).observe(this.root);
    window.addEventListener("resize", () => this.#measure());
  }

  /**
   * Shows where to go.
   *
   * @param marks The places, none to show nothing
   */
  show(marks: readonly TWaymark[]): void {
    for (const [id, { root }] of this.#pins) {
      if (!marks.some(mark => mark.id === id)) {
        root.remove();
        this.#pins.delete(id);
      }
    }

    for (const mark of marks) {
      this.#place(mark, this.#pins.get(mark.id) ?? this.#pin(mark));
    }
  }

  /**
   * Adds a mark to the page.
   *
   * @param mark What it marks
   * @param mark.id Its name
   * @param mark.picture Its picture
   * @param mark.color Its color
   * @returns It
   */
  #pin({ id, picture, color }: TWaymark): TPin {
    const root = element("div", "waymark");
    const face = element("span", "waymark__face");
    const image = icon("waymark__picture");
    const pin = { root, drawn: "" };

    image.src = picture;
    root.style.setProperty("--tone", color);
    face.append(image);
    root.append(element("span", "waymark__arrow"), face);
    this.root.append(root);
    this.#pins.set(id, pin);

    return pin;
  }

  /**
   * Puts a mark where it goes, pointing to what it marks.
   *
   * @param mark What it marks
   * @param mark.at Where that is on the page
   * @param mark.share How far along something there is
   * @param mark.urgent Whether the player is wanted there now
   * @param mark.quiet Whether it goes while that's in sight
   * @param pin It
   */
  #place({ at: thing, share, urgent, quiet = false }: TWaymark, pin: TPin): void {
    const { at, turn } = markIn(this.#room, { x: thing.x, y: thing.y - HOVER });
    // In sight, it points down at the thing right under it.
    const drawn = `${at.x.toFixed(1)}|${at.y.toFixed(1)}|${(turn ?? Math.PI / 2).toFixed(2)}|${(share ?? 0).toFixed(3)}`;

    pin.root.classList.toggle("waymark--there", turn === null);
    pin.root.classList.toggle("waymark--urgent", urgent);
    pin.root.classList.toggle("waymark--quiet", quiet);
    pin.root.classList.toggle("waymark--shared", share !== null);

    if (drawn === pin.drawn) {
      return;
    }

    pin.drawn = drawn;
    pin.root.style.transform = `translate(${(at.x - this.#room.left).toFixed(1)}px, ${(at.y - this.#room.top).toFixed(1)}px)`;
    pin.root.style.setProperty("--turn", `${(turn ?? Math.PI / 2).toFixed(2)}rad`);
    pin.root.style.setProperty("--share", (share ?? 0).toFixed(3));
  }

  /**
   * Reads the room the marks have off the page.
   */
  #measure(): void {
    const { left, top, right, bottom } = this.root.getBoundingClientRect();

    this.#room = { left, top, right, bottom };
  }
}
