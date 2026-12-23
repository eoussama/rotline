import type { Engine } from "excalibur";

import { Actor } from "excalibur";



/**
 * Seconds a barricade takes to clear out of the way once bought open.
 */
const OPEN_SECONDS = 0.55;

/**
 * How high it jumps as it's thrown aside, in world units.
 */
const OPEN_JUMP = 12;

/**
 * Something standing in a barricade's line, thrown aside once its door is bought open.
 */
export class BarricadeView extends Actor {
  /** Seconds into clearing away once opened, or `null` while it stands */
  #opening: number | null = null;

  /**
   * Whether it is clearing away.
   *
   * @returns Whether it is opening
   */
  get opening(): boolean {
    return this.#opening !== null;
  }

  /**
   * Whether it has cleared away, so it can leave the town.
   *
   * @returns Whether it has
   */
  get cleared(): boolean {
    return this.#opening !== null && this.#opening >= OPEN_SECONDS;
  }

  /**
   * Starts clearing it away.
   */
  open(): void {
    this.#opening = 0;
  }

  /**
   * Plays it clearing away: it jumps, tips and fades.
   *
   * @param _engine The engine object
   * @param elapsed The frame time in milliseconds
   */
  override onPreUpdate(_engine: Engine, elapsed: number): void {
    if (this.#opening === null) {
      return;
    }

    this.#opening += elapsed / 1000;

    const progress = Math.min(1, this.#opening / OPEN_SECONDS);

    this.graphics.opacity = 1 - progress * progress;
    this.graphics.offset.setTo(0, -Math.sin(progress * Math.PI) * OPEN_JUMP);
    this.rotation = progress * 0.08;
  }
}
