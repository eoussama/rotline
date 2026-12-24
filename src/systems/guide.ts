import type { TDeed, TTipId, TTipScene } from "../content/tips";
import type { TTipGate, TTips } from "../core/tips";

import { TIPS } from "../content/tips";
import { NO_TIPS, stepTips } from "../core/tips";



/**
 * Shows a new player around: a tip as each thing first matters, one at a time, until each is learned.
 */
export class Guide {
  readonly #learn: (tips: readonly TTipId[]) => void;
  #tips: TTips = NO_TIPS;
  /** Whether tips show, as the settings ask */
  on = true;

  /**
   * Creates the guide.
   *
   * @param learn Told every tip learned so far, whenever there's another
   */
  constructor(learn: (tips: readonly TTipId[]) => void) {
    this.#learn = learn;
  }

  /**
   * The tip that's up.
   *
   * @returns It, or `null` with none
   */
  get up(): TTips["up"] {
    return this.on ? this.#tips.up : null;
  }

  /**
   * Whether there's anything left to show.
   *
   * @returns Whether there is
   */
  get busy(): boolean {
    return this.on && this.#tips.learned.size < TIPS.length;
  }

  /**
   * Whether any of the basics is left to show.
   *
   * @returns Whether one is
   */
  get basics(): boolean {
    return TIPS.some(({ id, basic }) => basic && this.teaches(id));
  }

  /**
   * Whether the player has yet to learn something.
   *
   * @param tip What
   * @returns Whether they have, and tips are on to teach it
   */
  teaches(tip: TTipId): boolean {
    return this.on && !this.#tips.learned.has(tip);
  }

  /**
   * Sets what the player has learned, such as from earlier runs.
   *
   * @param tips What
   */
  recall(tips: readonly TTipId[]): void {
    this.#tips = { ...this.#tips, learned: new Set(tips) };
  }

  /**
   * Lets time pass on the tips.
   *
   * @param scene What goes on around the player
   * @param did What the player did this frame
   * @param seconds Seconds since the last frame
   * @param gate What keeps tips back
   */
  update(scene: TTipScene, did: ReadonlySet<TDeed>, seconds: number, gate: TTipGate): void {
    const { learned } = this.#tips;

    this.#tips = stepTips(this.#tips, scene, did, seconds, gate);

    if (this.#tips.learned !== learned) {
      this.#learn([...this.#tips.learned]);
    }
  }

  /**
   * Takes down the tip that's up, for a fresh run.
   */
  reset(): void {
    this.#tips = { ...this.#tips, up: null, rest: 0 };
  }
}
