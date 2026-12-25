import type { Actor } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TDrawn } from "../core/see-through";

import { BoxIndex } from "../core/box-index";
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
 * How wide the buckets props are filed in are, in world units: about a big prop.
 */
const BUCKET = 128;

/**
 * A prop and where it's drawn.
 */
interface TFadingProp {
  readonly prop: Actor;
  readonly drawn: TDrawn;
}

/**
 * Fades props out while the player is behind them, so they're never lost from view, and back in
 * once they step out. Only the props around the player, and those still fading back, are looked
 * at each frame, however big the town grows.
 */
export class SeeThrough {
  /** Props added since the last update, measured then: they don't move */
  readonly #added: Actor[] = [];
  /** Every prop, filed by where it's drawn */
  readonly #props = new BoxIndex<TFadingProp>(BUCKET);
  /** The props not fully back in, still fading */
  readonly #faded = new Set<TFadingProp>();

  /**
   * Adds props that can hide the player, as the town grows.
   *
   * @param props The props
   */
  add(props: readonly Actor[]): void {
    this.#added.push(...props);
  }

  /**
   * Fades each prop toward see-through while it hides the player, and back otherwise.
   *
   * @param player The player
   * @param seconds The frame time
   * @param roaming The cars that were driven, which can hide them too and don't stay put
   * @param aboard Whether they're in one: it isn't in their way then, it shows where they are
   */
  update(player: Player, seconds: number, roaming: readonly Actor[], aboard: boolean): void {
    for (const prop of this.#added.splice(0)) {
      const drawn = drawnOf(prop);

      this.#props.add(drawn.box, { prop, drawn });
    }

    const { x, y } = player.bodyCenter;
    const subject: TDrawn = { box: { left: x - BODY.halfWidth, top: y - BODY.halfHeight, right: x + BODY.halfWidth, bottom: y + BODY.halfHeight }, depth: player.z };
    const step = FADE_RATE * seconds;

    for (const entry of new Set([...this.#props.itemsNear(subject.box), ...this.#faded])) {
      if (this.#fade(entry.prop, hides(entry.drawn, subject, LEAST_COVER), step) < 1) {
        this.#faded.add(entry);
      }
      else {
        this.#faded.delete(entry);
      }
    }

    for (const prop of roaming) {
      this.#fade(prop, !aboard && hides(drawnOf(prop), subject, LEAST_COVER), step);
    }
  }

  /**
   * Fades a prop a step toward see-through, or back.
   *
   * @param prop The prop
   * @param hiding Whether it hides the player
   * @param step The most its opacity changes
   * @returns Its opacity now
   */
  #fade(prop: Actor, hiding: boolean, step: number): number {
    const { graphics } = prop;
    const target = hiding ? BEHIND_OPACITY : 1;

    if (graphics.opacity !== target) {
      graphics.opacity = fadeToward(graphics.opacity, target, step);
    }

    return graphics.opacity;
  }
}
