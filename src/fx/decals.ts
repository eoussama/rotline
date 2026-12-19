import type { TNullable } from "@eoussama/core";
import type { Color, ExcaliburGraphicsContext } from "excalibur";

import { stamp } from "./draw-layer";



/**
 * A mark on the ground: blood, a scorch.
 */
interface TDecal {
  readonly image: HTMLCanvasElement | HTMLImageElement;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scale: number;
  readonly stretch: number;
  readonly tint: TNullable<Color>;
  readonly opacity: number;
  /** Seconds left before it starts fading */
  life: number;
}

/**
 * Seconds a decal takes to fade out at the end of its life.
 */
const FADE = 4;

/**
 * Marks left on the ground by the fight, oldest replaced first, each fading after a while.
 * Plain records, drawn by a ground layer.
 */
export class Decals {
  readonly #decals: TDecal[] = [];
  /** The most marks at once */
  most: number;

  /**
   * Creates the decals.
   *
   * @param most The most marks at once
   */
  constructor(most: number) {
    this.most = most;
  }

  /**
   * Leaves a mark.
   *
   * @param image Its image
   * @param mark Where, how big and for how long
   * @param mark.x Its center, across
   * @param mark.y Its center, down
   * @param mark.rotation Its turn, in radians
   * @param mark.scale Its size
   * @param mark.stretch How much longer than wide it is
   * @param mark.opacity How solid it is
   * @param mark.life Seconds before it fades
   * @param mark.tint Multiplies its colors, or `null`
   */
  add(image: HTMLCanvasElement | HTMLImageElement, mark: { x: number; y: number; rotation: number; scale: number; stretch?: number; opacity?: number; life: number; tint?: TNullable<Color> }): void {
    if (this.most <= 0) {
      return;
    }

    while (this.#decals.length >= this.most) {
      this.#decals.shift();
    }

    this.#decals.push({ image, stretch: 1, opacity: 1, tint: null, ...mark });
  }

  /**
   * Ages the marks, dropping the ones fully faded.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    let kept = 0;

    for (const decal of this.#decals) {
      decal.life -= seconds;

      if (decal.life > -FADE) {
        this.#decals[kept++] = decal;
      }
    }

    this.#decals.length = kept;
  }

  /**
   * Draws the marks.
   *
   * @param context The graphics context
   */
  draw(context: ExcaliburGraphicsContext): void {
    for (const decal of this.#decals) {
      stamp(context, decal.image, { ...decal, opacity: decal.opacity * Math.min(1, 1 + decal.life / FADE) });
    }
  }

  /**
   * Clears every mark.
   */
  reset(): void {
    this.#decals.length = 0;
  }
}
