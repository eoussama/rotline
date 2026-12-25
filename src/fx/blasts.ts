import type { TNullable } from "@eoussama/core";
import type { Color, ExcaliburGraphicsContext, Scene } from "excalibur";
import type { TShade } from "../core/shade";
import type { TBox, TVec } from "../core/vec";

import { stamp } from "./draw-layer";
import { Lamps } from "./lamps";
import { ShaderBursts } from "./shader-bursts";
import { fxTextures } from "./textures";



/**
 * Shockwaves draw over everyone, under the fire and smoke.
 */
const RING_DEPTH = 8.75;

/**
 * Splashes spread across the ground, under everyone standing in them.
 */
const SPLASH_DEPTH = -0.36;

/**
 * How a burst of light lights up the town around it: how many times its own size it reaches, how
 * bright for its size and at most, and how much longer it lingers.
 */
const LAMP = { reach: 2.2, perSize: 0.02, most: 1.6, seconds: 1.3 } as const;

/**
 * A short burst of light, such as under an explosion.
 */
interface TLight {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly tint: Color;
  readonly duration: number;
  life: number;
}

/**
 * The visible parts of blasts besides particles: shockwave rings and flashes of light.
 */
export class Blasts {
  readonly #rings: ShaderBursts;
  readonly #splashes: ShaderBursts;
  readonly #lights: TLight[] = [];
  /** What lights up the town around each blast */
  readonly lamps: Lamps;

  /**
   * Creates the blasts.
   *
   * @param scene The scene rings are added to
   * @param shade What light meets at a point
   */
  constructor(scene: Scene, shade: (point: TVec) => TShade) {
    this.lamps = new Lamps(shade);
    this.#rings = new ShaderBursts(scene, "shockwave", RING_DEPTH);
    this.#splashes = new ShaderBursts(scene, "shockwave", SPLASH_DEPTH);
  }

  /**
   * Sends a shockwave out from a point.
   *
   * @param position Its center
   * @param radius How far it reaches
   * @param tone Its color
   * @param seconds How long it takes
   */
  ring(position: TVec, radius: number, tone: Color, seconds = 0.45): void {
    this.#rings.play(position, radius, 0, seconds, { u_tone: tone });
  }

  /**
   * Spreads a ring across the ground, under everyone, such as a bloater's acid splashing out.
   *
   * @param position Where it starts
   * @param radius How far it spreads
   * @param tone Its color
   * @param seconds How long it takes
   */
  splash(position: TVec, radius: number, tone: Color, seconds = 0.45): void {
    this.#splashes.play(position, radius, 0, seconds, { u_tone: tone });
  }

  /**
   * Flashes light on the ground.
   *
   * @param position Its center
   * @param size Its radius
   * @param tint Its color
   * @param seconds How long it lasts
   * @param within The base of what it comes from, if that stands in the light's way
   */
  light(position: TVec, size: number, tint: Color, seconds = 0.25, within: TNullable<TBox> = null): void {
    this.#lights.push({ x: position.x, y: position.y, size, tint, duration: seconds, life: seconds });
    this.lamps.light({ at: position, reach: size * LAMP.reach, color: tint, strength: Math.min(LAMP.most, size * LAMP.perSize), seconds: seconds * LAMP.seconds, way: null, within });
  }

  /**
   * Ages rings and lights.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#rings.update(seconds);
    this.#splashes.update(seconds);
    this.lamps.update(seconds);

    let kept = 0;

    for (const light of this.#lights) {
      light.life -= seconds;

      if (light.life > 0) {
        this.#lights[kept++] = light;
      }
    }

    this.#lights.length = kept;
  }

  /**
   * Draws the lights.
   *
   * @param context The graphics context
   */
  drawLights(context: ExcaliburGraphicsContext): void {
    const glow = fxTextures().glow;

    for (const light of this.#lights) {
      const share = light.life / light.duration;

      stamp(context, glow, { x: light.x, y: light.y, rotation: 0, scale: (light.size * 2) / glow.width, opacity: share * 0.8, tint: light.tint });
    }
  }

  /**
   * Clears every ring and light.
   */
  reset(): void {
    this.#rings.reset();
    this.#splashes.reset();
    this.#lights.length = 0;
    this.lamps.reset();
  }
}
