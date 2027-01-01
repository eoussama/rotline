import type { TNullable } from "@eoussama/core";
import type { Color, ExcaliburGraphicsContext, GraphicOptions, ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TSheetFrame } from "./sheet";

import { isDefined } from "@eoussama/core";
import { BoundingBox, Graphic } from "excalibur";



/**
 * One layer of a {@link FrameAnimation}: trimmed frames cut from a sheet image.
 */
export interface TFrameLayer {
  /** The sheet, read as it's drawn: one that loads late, or again, shows up in animations made before */
  readonly source: ImageSource;
  /** The layer's frames, in play order */
  readonly frames: readonly TSheetFrame[];
  /** A color multiplied into the layer, or `null` for none */
  readonly tint: TNullable<Color>;
  /** How far off its place it's drawn right now, in the sheet's pixels: its owner moves it, such as a gun kicking */
  readonly offset?: TVec;
}

/**
 * How a {@link FrameAnimation} plays.
 */
export interface TFrameAnimationOptions {
  /** Drawn bottom to top; every layer has the same number of frames */
  readonly layers: readonly TFrameLayer[];
  readonly frameDurationMs: number;
  /** Whether it repeats; otherwise it holds its last frame */
  readonly loop: boolean;
}

/**
 * Plays trimmed sheet frames, drawing each where it belongs relative to the character's feet,
 * with any number of layers (such as a body and the weapon in its hands) stepped together.
 * The actor using it should have a zero anchor: the feet sit on its position.
 */
export class FrameAnimation extends Graphic {
  readonly #options: TFrameAnimationOptions;
  readonly #bounds: BoundingBox;
  readonly #frameCount: number;
  #elapsedMs = 0;
  #token = -1;
  /** How much of its height is in the ground, from 0 to 1, and how far below the feet the ground hides it, in the sheet's pixels */
  #sunk = { share: 0, edge: 0 };

  /**
   * Creates the animation, starting from its first frame.
   *
   * @param options How it plays
   * @param graphicOptions Options for the graphic itself
   */
  constructor(options: TFrameAnimationOptions, graphicOptions?: GraphicOptions) {
    super(graphicOptions);
    this.#options = options;
    this.#frameCount = Math.max(...options.layers.map(layer => layer.frames.length), 1);
    // The bounds cover every frame, so culling never hides a pose that reaches farther.
    this.#bounds = options.layers
      .flatMap(layer => layer.frames)
      .reduce((bounds, frame) => bounds.combine(new BoundingBox(frame.left, frame.top, frame.left + frame.width, frame.top + frame.height)), new BoundingBox(0, 0, 0, 0));
    this.width = this.#bounds.width;
    this.height = this.#bounds.height;
  }

  /**
   * The frame showing now.
   *
   * @returns The frame index
   */
  get frameIndex(): number {
    const step = Math.floor(this.#elapsedMs / this.#options.frameDurationMs);

    return this.#options.loop ? step % this.#frameCount : Math.min(step, this.#frameCount - 1);
  }

  /**
   * The area every frame covers, relative to the feet.
   *
   * @returns The bounds
   */
  override get localBounds(): BoundingBox {
    return this.#bounds;
  }

  /**
   * Sinks it into the ground, which hides what's in it.
   *
   * @param share How much of its height is in the ground, from 0 to 1
   * @param edge How far below where the feet belong the ground hides it, in the sheet's pixels
   */
  sink(share: number, edge: number): void {
    this.#sunk.share = share;
    this.#sunk.edge = edge;
  }

  /**
   * Plays the animation from its first frame again.
   */
  reset(): void {
    this.#elapsedMs = 0;
  }

  /**
   * Advances the animation. Called by the engine once per frame for the graphic in use.
   *
   * @param elapsed Milliseconds since the last frame
   * @param idempotencyToken The engine's frame token, so a graphic shown twice only advances once
   */
  tick(elapsed: number, idempotencyToken = 0): void {
    if (this.#token === idempotencyToken) {
      return;
    }

    this.#token = idempotencyToken;
    this.#elapsedMs += elapsed;
  }

  /**
   * Copies the animation, starting again from its first frame.
   *
   * @returns The copy
   */
  override clone(): FrameAnimation {
    return new FrameAnimation(this.#options, this.cloneGraphicOptions());
  }

  /**
   * Draws the current frame of every layer.
   *
   * @param context The graphics context
   * @param x Where the feet are, horizontally
   * @param y Where the feet are, vertically
   */
  protected override _drawImage(context: ExcaliburGraphicsContext, x: number, y: number): void {
    const index = this.frameIndex;
    const { share, edge } = this.#sunk;
    const down = share * this.#bounds.height;

    for (const { source, frames, tint, offset } of this.#options.layers) {
      const frame = frames[index];

      if (!isDefined(frame)) {
        continue;
      }

      const height = share > 0 ? Math.min(frame.height, Math.floor(edge - frame.top - down)) : frame.height;

      if (height <= 0) {
        continue;
      }

      context.save();

      if (isDefined(tint)) {
        context.tint = tint;
      }

      context.drawImage(source.image, frame.x, frame.y, frame.width, height, x + frame.left + (offset?.x ?? 0), y + frame.top + down + (offset?.y ?? 0), frame.width, height);
      context.restore();
    }
  }
}
