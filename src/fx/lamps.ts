import type { TNullable } from "@eoussama/core";
import type { Color } from "excalibur";
import type { TShade } from "../core/shade";
import type { TBox, TVec } from "../core/vec";

import { castLight } from "../core/shade";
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
 * How many of those, the brightest, are stopped by walls. The rest are too faint for anyone to tell.
 */
export const SHADED_LAMPS = 3;

/**
 * How much of a light shows when it's lit behind a tall prop, whose top it would fall on.
 */
const BEHIND = 0.35;

/**
 * How near a light must be to where one shone before to go by the same walls, in world units, how many
 * places are remembered, and for how many seconds, since doors open and barricades come down.
 */
const REUSE = { near: 3, places: 12, seconds: 1.5 } as const;

/**
 * Where a light shone, and how far it got each way before a wall stopped it.
 */
interface TCast {
  readonly at: TVec;
  readonly reach: number;
  readonly walls: Float32Array;
  life: number;
}

/**
 * A lamp burning now: how bright it is, and how far it shines each way before a wall stops it,
 * which only the brightest are measured for.
 */
export interface TBurningLamp {
  readonly lamp: TLamp;
  readonly glow: number;
  readonly walls: TNullable<Float32Array>;
}

/**
 * The lights that flare up around the town: every muzzle flash, blast, burst of flame and arc of
 * lightning. The screen's shader lights what's near them, and bodies near them throw shadows.
 */
export class Lamps {
  readonly #shade: (point: TVec) => TShade;
  #lamps: { readonly lamp: TLamp; life: number }[] = [];
  /** Where lights shone lately */
  #casts: TCast[] = [];

  /**
   * Starts with no lamps lit.
   *
   * @param shade What light meets at a point
   */
  constructor(shade: (point: TVec) => TShade) {
    this.#shade = shade;
  }

  /**
   * Lights one.
   *
   * @param lamp The lamp
   */
  light(lamp: TLamp): void {
    const at = { x: lamp.at.x, y: lamp.at.y };

    this.#lamps.push({ lamp: { ...lamp, at, strength: lamp.strength * (this.#shade(at) === "open" ? 1 : BEHIND) }, life: lamp.seconds });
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

    for (const cast of this.#casts) {
      cast.life -= seconds;
    }

    this.#lamps = this.#lamps.filter(each => each.life > 0);
    this.#casts = this.#casts.filter(cast => cast.life > 0);
  }

  /**
   * The brightest lamps burning that light any of what's in view, by how much they light.
   *
   * @param view What's in view
   * @returns Up to {@link LAMPS} of them, brightest first
   */
  brightest(view: TBox): readonly TBurningLamp[] {
    return this.#lamps
      .filter(({ lamp }) => circleTouchesBox(lamp.at, lamp.reach, view))
      .map(({ lamp, life }) => ({ lamp, glow: lamp.strength * (life / lamp.seconds) ** 1.5 }))
      .sort((a, b) => b.glow * b.lamp.reach - a.glow * a.lamp.reach)
      .slice(0, LAMPS)
      .map((burning, index) => ({ ...burning, walls: index < SHADED_LAMPS ? this.#walls(burning.lamp) : null }));
  }

  /**
   * Measures how far a lamp shines each way, or remembers it from one that just shone there.
   *
   * @param lamp The lamp
   * @param lamp.at Where it is
   * @param lamp.reach How far it reaches with nothing in the way
   * @returns How far
   */
  #walls({ at, reach }: TLamp): Float32Array {
    const known = this.#casts.find(cast => cast.reach >= reach && Math.abs(cast.at.x - at.x) <= REUSE.near && Math.abs(cast.at.y - at.y) <= REUSE.near);

    if (known) {
      return known.walls;
    }

    const walls = castLight(at, reach, this.#shade);

    this.#casts = [{ at, reach, walls, life: REUSE.seconds }, ...this.#casts].slice(0, REUSE.places);

    return walls;
  }

  /**
   * Puts every lamp out.
   */
  reset(): void {
    this.#lamps = [];
    this.#casts = [];
  }
}
