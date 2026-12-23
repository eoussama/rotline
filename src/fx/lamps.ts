import type { Color } from "excalibur";
import type { TBox, TVec } from "../core/vec";

import { circleTouchesBox } from "../core/vec";



/**
 * A light that flares up and dies away, such as a muzzle flash or a blast.
 */
export interface TLamp {
  readonly at: TVec;
  /** How far it reaches, in world units */
  readonly reach: number;
  readonly color: Color;
  /** How bright it is as it flares, about 1 for a pistol's flash */
  readonly strength: number;
  /** Seconds it takes to die away */
  readonly seconds: number;
  /** The way it's thrown, in radians, for one that shines ahead more than behind, or `null` for all round */
  readonly way: number | null;
}

/**
 * The most lamps the screen's shader lights the town by at once.
 */
export const LAMPS = 8;

/**
 * The lights that flare up around the town: every muzzle flash, blast, burst of flame and arc of
 * lightning. The screen's shader lights what's near them, and bodies near them throw shadows.
 */
export class Lamps {
  #lamps: { readonly lamp: TLamp; life: number }[] = [];

  /**
   * Lights one.
   *
   * @param lamp The lamp
   */
  light(lamp: TLamp): void {
    this.#lamps.push({ lamp: { ...lamp, at: { x: lamp.at.x, y: lamp.at.y } }, life: lamp.seconds });
  }

  /**
   * Burns every lamp down for a frame.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const each of this.#lamps) {
      each.life -= seconds;
    }

    this.#lamps = this.#lamps.filter(each => each.life > 0);
  }

  /**
   * The brightest lamps burning that light any of what's in view, by how much they light, each with
   * how bright it is now.
   *
   * @param view What's in view
   * @returns Up to {@link LAMPS} of them, brightest first
   */
  brightest(view: TBox): readonly { readonly lamp: TLamp; readonly glow: number }[] {
    return this.#lamps
      .filter(({ lamp }) => circleTouchesBox(lamp.at, lamp.reach, view))
      .map(({ lamp, life }) => ({ lamp, glow: lamp.strength * (life / lamp.seconds) ** 1.5 }))
      .sort((a, b) => b.glow * b.lamp.reach - a.glow * a.lamp.reach)
      .slice(0, LAMPS);
  }

  /**
   * Puts every lamp out.
   */
  reset(): void {
    this.#lamps = [];
  }
}
