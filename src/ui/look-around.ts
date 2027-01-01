import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";
import type { TDevice } from "../input/player-input";

import { dragView } from "../core/looking";
import { add, ZERO } from "../core/vec";
import { t } from "../core/words";
import { moveKeys } from "../input/controls";
import { chip, element, playButton, setHidden, setText } from "./dom";
import "./look-around.css";



/**
 * How far the town was dragged, in pixels, and how much closer it was brought, since it was last asked.
 */
export interface TLook {
  readonly by: TVec;
  readonly closer: number;
  /** Whether the player is done looking */
  readonly done: boolean;
}

/**
 * How much a pixel scrolled brings the town closer, and how many pixels a line counts as, for wheels that scroll by lines.
 */
const WHEEL = { perPixel: 0.0015, line: 16 } as const;

/**
 * What to do to look around, with each device.
 *
 * @param device The device
 * @returns It, in words
 */
function hintFor(device: TDevice): string {
  switch (device) {
    case "touch":
      return t("Drag to look around, pinch to zoom");

    case "gamepad":
      return t("Left stick looks around, right stick zooms");

    case "keyboard":
      return t("Drag or press {keys} to look around, scroll to zoom", { keys: moveKeys() });
  }
}

/**
 * The town with nothing in front of it, once a run is over, for the player to drag about and see one last time.
 */
export class LookAround {
  readonly #root = element("div", "look");
  readonly #hint = element("div", "look__hint legible");
  readonly #key = element("span", "look__key");
  /** Where each finger down is, or the mouse, by pointer */
  readonly #down = new Map<number, TVec>();
  #by = ZERO;
  #closer = 1;
  #done = false;

  /**
   * Builds it, out of sight.
   *
   * @param container The element it covers
   */
  constructor(container: HTMLElement) {
    const foot = element("div", "look__foot");
    const back = playButton("look__back plate--steel", t("Back"), () => {
      this.#done = true;
    });

    back.append(chip("look__word", t("Back")), this.#key);
    foot.append(this.#hint, back);
    this.#root.append(foot);
    this.#root.hidden = true;
    container.append(this.#root);

    this.#root.addEventListener("pointerdown", (event) => {
      if (event.target === this.#root) {
        this.#root.setPointerCapture(event.pointerId);
        this.#down.set(event.pointerId, { x: event.clientX, y: event.clientY });
        this.#root.toggleAttribute("data-held", true);
      }
    });
    this.#root.addEventListener("pointermove", event => this.#drag(event));

    for (const release of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      this.#root.addEventListener(release, event => this.#letGo(event.pointerId));
    }

    this.#root.addEventListener("wheel", (event) => {
      // Kept from the page, which would zoom itself or scroll.
      event.preventDefault();
      this.#closer *= Math.exp(-event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL.line : 1) * WHEEL.perPixel);
    }, { passive: false });
    this.#root.addEventListener("contextmenu", event => event.preventDefault());
  }

  /**
   * Whether the player is looking around.
   *
   * @returns Whether they are
   */
  get open(): boolean {
    return !this.#root.hidden;
  }

  /**
   * Starts or stops looking around.
   *
   * @param open Whether to
   */
  set open(open: boolean) {
    setHidden(this.#root, !open);
    this.#down.clear();
    this.#root.toggleAttribute("data-held", false);
    this.#by = ZERO;
    this.#closer = 1;
    this.#done = false;
  }

  /**
   * Tells what was done since the last time, and says how to with the device in use.
   *
   * @param device The device
   * @returns It
   */
  take(device: TDevice): TLook {
    const look = { by: this.#by, closer: this.#closer, done: this.#done };

    this.#by = ZERO;
    this.#closer = 1;
    this.#done = false;
    setText(this.#hint, hintFor(device));
    setText(this.#key, device === "keyboard" ? t("Esc") : "B");
    setHidden(this.#key, device === "touch");

    return look;
  }

  /**
   * Follows a finger that's down.
   *
   * @param event Where it went
   */
  #drag(event: PointerEvent): void {
    const from = this.#down.get(event.pointerId);

    if (!from) {
      return;
    }

    const to = { x: event.clientX, y: event.clientY };
    const other: TNullable<TVec> = [...this.#down].find(([id]) => id !== event.pointerId)?.[1] ?? null;
    const { by, closer } = dragView(from, to, other);

    this.#down.set(event.pointerId, to);
    this.#by = add(this.#by, by);
    this.#closer *= closer;
  }

  /**
   * Lets go of the town with a finger.
   *
   * @param id Which
   */
  #letGo(id: number): void {
    this.#down.delete(id);
    this.#root.toggleAttribute("data-held", this.#down.size > 0);
  }
}
