import type { ExcaliburGraphicsContext } from "excalibur";
import type { TVec } from "../core/vec";

import { Color } from "excalibur";

import { Resources } from "../resources";
import { stamp } from "./draw-layer";



/**
 * How long a swipe shows, in seconds: a stab is a quick jab, a slash a little longer.
 */
const SECONDS = { slash: 0.2, stab: 0.15 } as const;

/**
 * Where the crescent's bulge sits from the middle of its image, and how tall it is, as shares of
 * the image's width.
 */
const CRESCENT = { bulge: 0.28, height: 0.8 } as const;

/**
 * How long the thrust's streak is, as a share of its image's width.
 */
const STREAK = 0.55;

/**
 * Swipes are a warm white, like light catching the blade.
 */
const TINT = Color.fromHex("#fff3d6");

/**
 * One swing's swipe.
 */
interface TSwipe {
  readonly origin: TVec;
  readonly angle: number;
  readonly reach: number;
  readonly arc: number;
  readonly stab: boolean;
  readonly duration: number;
  life: number;
}

/**
 * The swipes melee weapons leave in the air: a crescent sweeping across a slash's arc, or a streak
 * thrusting out to a stab's reach, each as long as the weapon reaches so it shows what it hits.
 */
export class Swipes {
  readonly #swipes: TSwipe[] = [];

  /**
   * Starts a swipe.
   *
   * @param origin Where the swing comes from
   * @param angle The way it swings, in radians
   * @param reach How far it reaches
   * @param arc How wide it sweeps, in radians
   * @param stab Whether it's a stab rather than a slash
   */
  add(origin: TVec, angle: number, reach: number, arc: number, stab: boolean): void {
    const duration = stab ? SECONDS.stab : SECONDS.slash;

    this.#swipes.push({ origin: { x: origin.x, y: origin.y }, angle, reach, arc, stab, duration, life: duration });
  }

  /**
   * Ages the swipes.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    let kept = 0;

    for (const swipe of this.#swipes) {
      swipe.life -= seconds;

      if (swipe.life > 0) {
        this.#swipes[kept++] = swipe;
      }
    }

    this.#swipes.length = kept;
  }

  /**
   * Draws the swipes.
   *
   * @param context The graphics context
   */
  draw(context: ExcaliburGraphicsContext): void {
    for (const swipe of this.#swipes) {
      const progress = 1 - swipe.life / swipe.duration;
      const eased = 1 - (1 - progress) ** 3;
      // In fast, out slowly.
      const opacity = Math.min(1, progress * 8) * (1 - progress) ** 0.7;

      if (swipe.stab) {
        this.#thrust(context, swipe, eased, opacity);
      }
      else {
        this.#slash(context, swipe, eased, opacity);
      }
    }
  }

  /**
   * Clears every swipe.
   */
  reset(): void {
    this.#swipes.length = 0;
  }

  /**
   * Draws a slash: the crescent swept from one side of the arc to the other, with a fainter one
   * trailing behind it.
   *
   * @param context The graphics context
   * @param swipe The swipe
   * @param eased How far along it is, eased
   * @param opacity How strongly it shows
   */
  #slash(context: ExcaliburGraphicsContext, swipe: TSwipe, eased: number, opacity: number): void {
    const image = Resources.fx.slash.image;
    // Wide enough to span the arc, curving out to the reach.
    const chord = 2 * swipe.reach * Math.sin(Math.min(swipe.arc, Math.PI * 0.9) / 2) * 1.1;
    const scale = (chord / (CRESCENT.height * image.width)) * (0.9 + 0.15 * eased);
    const offset = Math.max(0, swipe.reach * 0.95 - CRESCENT.bulge * image.width * scale);
    const sweep = swipe.arc * 0.3;

    for (const [lag, strength] of [[0, 1], [0.12, 0.35]] as const) {
      const rotation = swipe.angle + (eased - 0.5 - lag) * 2 * sweep;

      stamp(context, image, { x: swipe.origin.x + Math.cos(rotation) * offset, y: swipe.origin.y + Math.sin(rotation) * offset, rotation, scale, opacity: opacity * strength, tint: TINT });
    }
  }

  /**
   * Draws a stab: a streak shooting out along the aim to the reach.
   *
   * @param context The graphics context
   * @param swipe The swipe
   * @param eased How far along it is, eased
   * @param opacity How strongly it shows
   */
  #thrust(context: ExcaliburGraphicsContext, swipe: TSwipe, eased: number, opacity: number): void {
    const image = Resources.fx.thrust.image;
    const scale = (swipe.reach * 0.8) / (STREAK * image.width);
    const along = swipe.reach * (0.3 + 0.45 * eased);

    stamp(context, image, { x: swipe.origin.x + Math.cos(swipe.angle) * along, y: swipe.origin.y + Math.sin(swipe.angle) * along, rotation: swipe.angle, scale, opacity, tint: TINT });
  }
}
