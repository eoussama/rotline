import type { TNullable } from "@eoussama/core";
import type { Actor, Sprite } from "excalibur";
import type { TVec } from "../core/vec";

import { invariant, tryCatch, wait } from "@eoussama/core";
import { ImageSource, SpriteSheet, vec } from "excalibur";

import { seedOf } from "../core/seed";
import { shelf } from "../fx/shelf";
import { paintCanvas } from "./canvas";
import { CHARACTER_SCALE } from "./wardrobe";
import { paintWorn, WEAR_STAGES } from "./wear";



/**
 * One frame of a look in a sheet, in sheet pixels: where it sits in the sheet, where its corner goes
 * from the middle of the ground it stands on, and for a gun, where its shots leave from.
 */
export interface TLookFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly tip?: TVec;
}

/**
 * A sheet of looks, saved by the sprite baker: how many times the characters' detail it's baked at, and
 * each look's frames.
 */
export interface TLookSheet<L extends string> {
  readonly detail: number;
  readonly looks: Readonly<Record<L, readonly TLookFrame[]>>;
}

/**
 * One frame of a look, by its number.
 */
export interface TLookPart<L extends string> {
  readonly look: L;
  readonly index?: number;
}

/**
 * How long to leave between painting one stage of wear and the next, in milliseconds.
 */
const PAINT_PAUSE = 400;

/**
 * A baked sheet of what stands in the town and wears down: it draws each look on an actor, new or as
 * worn as a stage, painting the worn ones over the baked ones.
 */
export class LookSheet<L extends string> {
  readonly #source: ImageSource;
  readonly #data: TLookSheet<L>;
  /** The sheet at each stage of wear painted so far, from the first */
  readonly #worn: ImageSource[] = [];
  /** Each frame's sprite at each stage of wear */
  readonly #sprites = new Map<string, Sprite>();

  /**
   * Readies a sheet.
   *
   * @param source Its image, which may still have to load
   * @param data Its layout
   */
  constructor(source: ImageSource, data: TLookSheet<L>) {
    this.#source = source;
    this.#data = data;
  }

  /**
   * How large a sheet pixel is drawn, in world units.
   *
   * @returns The scale
   */
  get scale(): number {
    return CHARACTER_SCALE / this.#data.detail;
  }

  /**
   * Gets one frame of a look.
   *
   * @param look The look
   * @param index Which, from 0, going round past the last
   * @returns The frame
   */
  frame(look: L, index: number): TLookFrame {
    const frames = this.#data.looks[look];
    const frame = frames[index % frames.length];

    invariant(frame, `The sheet has no "${look}"`);

    return frame;
  }

  /**
   * Counts a look's frames.
   *
   * @param look The look
   * @returns How many
   */
  count(look: L): number {
    return this.#data.looks[look].length;
  }

  /**
   * Draws a look, standing on where its actor is.
   *
   * @param actor The actor that shows it
   * @param look What it looks like
   * @param stage How worn, 0 for new up to the last of the wear stages
   * @param index Which of the look's frames
   */
  draw(actor: Actor, look: L, stage = 0, index = 0): void {
    const { left, top } = this.frame(look, index);

    actor.graphics.anchor = vec(0, 0);
    // The engine scales an offset along with the picture, so it's in the sheet's own pixels.
    actor.graphics.offset = vec(left, top);
    actor.graphics.use(this.#cut(look, stage, index));
  }

  /**
   * Cuts a look out of the sheet, or gets it again.
   *
   * @param look The look
   * @param stage How worn, 0 for new up to the last of the wear stages
   * @param index Which of the look's frames
   * @returns The sprite
   */
  #cut(look: L, stage: number, index: number): Sprite {
    // A stage still being painted looks like the one before it.
    const painted = Math.min(stage, this.#worn.length);
    const key = `${look}|${index % this.count(look)}|${painted}`;
    const { scale } = this;
    let sprite = this.#sprites.get(key);

    if (!sprite) {
      const { x, y, width, height } = this.frame(look, index);

      sprite = SpriteSheet.fromImageSourceWithSourceViews({ image: this.#worn[painted - 1] ?? this.#source, sourceViews: [{ x, y, width, height }] }).sprites[0];
      invariant(sprite, `Could not cut "${look}" out of its sheet`);
      sprite.scale = vec(scale, scale);
      this.#sprites.set(key, sprite);
    }

    const next = this.#worn[painted];

    // How it looks once it wears further is on hand by the time it does.
    if (next) {
      shelf.want(next);
    }

    return sprite;
  }

  /**
   * Pictures looks on top of each other, new, to show on the page.
   *
   * @param parts The looks, from the bottom up
   * @returns The picture, as an image address
   */
  picture(parts: readonly TLookPart<L>[]): string {
    const frames = parts.map(({ look, index = 0 }) => this.frame(look, index));
    const left = Math.min(...frames.map(frame => frame.left));
    const top = Math.min(...frames.map(frame => frame.top));
    const right = Math.max(...frames.map(frame => frame.left + frame.width));
    const bottom = Math.max(...frames.map(frame => frame.top + frame.height));

    return paintCanvas(right - left, bottom - top, (context) => {
      for (const frame of frames) {
        context.drawImage(this.#source.image, frame.x, frame.y, frame.width, frame.height, frame.left - left, frame.top - top, frame.width, frame.height);
      }
    }).toDataURL();
  }

  /**
   * Paints every look at every stage of wear ahead of time, a stage at a time with a pause between, so
   * the page never freezes for it. One the browser can't make ends it, and what stands in the town wears
   * no further than the last.
   *
   * @returns When they're all painted
   */
  async paint(): Promise<void> {
    for (let stage = 1; stage <= WEAR_STAGES; stage++) {
      await wait(PAINT_PAUSE);

      const file = await new Promise<TNullable<Blob>>((resolve) => {
        this.#paintAt(stage).toBlob(resolve);
      });

      if (!file) {
        return;
      }

      // Not the engine's own way from a canvas, which leaves no file to unpack it from on the side.
      const url = URL.createObjectURL(file);
      const sheet = new ImageSource(url);

      await tryCatch(sheet.load());
      URL.revokeObjectURL(url);

      if (!sheet.isLoaded) {
        return;
      }

      this.#worn.push(sheet);
    }
  }

  /**
   * Paints the whole sheet as worn as a stage, each frame on its own: grimier, cracked and chipped the
   * more it's been through.
   *
   * @param stage How worn, from 1 up to the last of the wear stages
   * @returns The painted sheet
   */
  #paintAt(stage: number): HTMLCanvasElement {
    const { image } = this.#source;

    return paintCanvas(image.naturalWidth, image.naturalHeight, (context) => {
      for (const [look, frames] of Object.entries<readonly TLookFrame[]>(this.#data.looks)) {
        for (const { x, y, width, height } of frames) {
          const whole = paintCanvas(width, height, canvas => canvas.drawImage(image, x, y, width, height, 0, 0, width, height), true);

          context.drawImage(paintWorn(whole, width, height, stage, seedOf(look)?.value ?? 1, Math.min(width, height)), x, y);
        }
      }
    });
  }
}
