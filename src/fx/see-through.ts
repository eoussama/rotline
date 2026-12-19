import type { Actor } from "excalibur";
import type { Character } from "../actors/characters/character";
import type { TDrawn } from "../core/see-through";

import { fadeToward, hides } from "../core/see-through";



/**
 * How see-through a prop gets while the player is behind it.
 */
const BEHIND_OPACITY = 0.4;

/**
 * How fast a prop fades, in opacity per second.
 */
const FADE_RATE = 5;

/**
 * The share of the player's body a prop must cover before it fades: over just the feet, it stays.
 */
const LEAST_COVER = 0.35;

/**
 * How far the player's body reaches out from its middle, in world units.
 */
const BODY = { halfWidth: 9, halfHeight: 16 };

/**
 * Where an actor's image covers, and how far forward it's drawn.
 *
 * @param actor The actor
 * @returns Its drawn area
 */
function drawnOf(actor: Actor): TDrawn {
  const { left, top, right, bottom } = actor.graphics.bounds;

  return { box: { left, top, right, bottom }, depth: actor.z };
}

/**
 * Fades props out while the player is behind them, so they're never lost from view, and back in
 * once they step out.
 */
export class SeeThrough {
  readonly #props: readonly Actor[];
  /** Where each prop is drawn, measured once on the first update: props don't move */
  #drawn: readonly TDrawn[] = [];

  /**
   * Creates the fader.
   *
   * @param props The props that can hide the player
   */
  constructor(props: readonly Actor[]) {
    this.#props = props;
  }

  /**
   * Fades each prop toward see-through while it hides the player, and back otherwise.
   *
   * @param player The player
   * @param seconds The frame time
   */
  update(player: Character, seconds: number): void {
    if (this.#drawn.length !== this.#props.length) {
      this.#drawn = this.#props.map(drawnOf);
    }

    const { x, y } = player.bodyCenter;
    const subject: TDrawn = { box: { left: x - BODY.halfWidth, top: y - BODY.halfHeight, right: x + BODY.halfWidth, bottom: y + BODY.halfHeight }, depth: player.z };
    const step = FADE_RATE * seconds;

    this.#props.forEach((prop, index) => {
      const drawn = this.#drawn[index];
      const target = drawn && hides(drawn, subject, LEAST_COVER) ? BEHIND_OPACITY : 1;

      if (prop.graphics.opacity !== target) {
        prop.graphics.opacity = fadeToward(prop.graphics.opacity, target, step);
      }
    });
  }

  /**
   * Shows every prop fully again.
   */
  reset(): void {
    for (const prop of this.#props) {
      prop.graphics.opacity = 1;
    }
  }
}
