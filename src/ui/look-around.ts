import type { TNullable } from "@eoussama/core";
import type { TDrag } from "../core/looking";
import type { TVec } from "../core/vec";
import type { TDevice } from "../input/player-input";

import { dragView } from "../core/looking";
import { add, ZERO } from "../core/vec";
import { t } from "../core/words";
import { CANCEL_KEYS, moveKeys } from "../input/controls";
import { scrolledUp } from "../input/player-input";
import { element, playButton, setHidden, setText } from "./dom";
import "./look-around.css";



/**
 * How far the town was dragged, in pixels, and how much closer it was pinched, since it was last asked.
 */
export interface TLook extends TDrag {
  /** How far the wheel scrolled up, in pixels */
  readonly scrolled: number;
  /** Whether the player is done looking */
  readonly done: boolean;
}

/**
 * Nothing done at all.
 */
const NOTHING: TLook = { by: ZERO, closer: 1, scrolled: 0, done: false };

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
  readonly #key = element("span", "hud__key");
  /** Where each finger down is, or the mouse, by pointer */
  readonly #down = new Map<number, TVec>();
  #look = NOTHING;

  /**
   * Builds it, out of sight.
   *
   * @param container The element it covers
   */
  constructor(container: HTMLElement) {
    const foot = element("div", "look__foot");
    const back = playButton("look__back plate--steel", t("Back"), () => {
      this.#look = { ...this.#look, done: true };
    });

    back.append(t("Back"), this.#key);
    foot.append(this.#hint, back);
    this.#root.append(foot);
    this.#root.hidden = true;
    container.append(this.#root);

    this.#root.addEventListener("pointerdown", (event) => {
      if (event.target === this.#root) {
        this.#root.setPointerCapture(event.pointerId);
        this.#down.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
    });
    this.#root.addEventListener("pointermove", event => this.#drag(event));
    // However a finger comes off it, the town's let go of then.
    this.#root.addEventListener("lostpointercapture", event => this.#down.delete(event.pointerId));
    this.#root.addEventListener("wheel", (event) => {
      // Kept from the page, which would zoom itself or scroll.
      event.preventDefault();
      this.#look = { ...this.#look, scrolled: this.#look.scrolled + scrolledUp(event) };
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
    this.#look = NOTHING;
  }

  /**
   * Tells what was done since the last time, and says how to with the device in use.
   *
   * @param device The device
   * @returns It
   */
  take(device: TDevice): TLook {
    const look = this.#look;

    this.#look = NOTHING;
    setText(this.#hint, hintFor(device));
    setText(this.#key, CANCEL_KEYS[device]);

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
    this.#look = { ...this.#look, by: add(this.#look.by, by), closer: this.#look.closer * closer };
  }
}
