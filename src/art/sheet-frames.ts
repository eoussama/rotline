import type { TNullable } from "@eoussama/core";
import type { Actor, Color, ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TFrameLayer } from "./frame-animation";
import type { TSheetAnimation, TSheetData } from "./sheet";

import { invariant } from "@eoussama/core";
import { vec } from "excalibur";

import { shelf } from "../fx/shelf";
import { FrameAnimation } from "./frame-animation";
import { DEFAULT_DIRECTIONS, facingIndex, sheetFrame } from "./sheet";



/**
 * One baked sheet: its image and trimmed-frame layout, read into animations.
 */
export class SheetFrames {
  readonly sheet: TSheetData;
  readonly #image: ImageSource;
  /** Whoever has it in use, as several players may hold the same gun */
  readonly #holders = new Set<object>();

  /**
   * Wraps a sheet.
   *
   * @param image The baked sheet image
   * @param sheet The sheet's layout
   */
  constructor(image: ImageSource, sheet: TSheetData) {
    this.#image = image;
    this.sheet = sheet;
  }

  /**
   * Has the sheet sent to the graphics card, unless it's there, so drawing it doesn't freeze the game.
   *
   * @returns Whether it's there
   */
  prepare(): boolean {
    return shelf.want(this.#image);
  }

  /**
   * Notes that someone uses the sheet, so it stays on the graphics card for as long as they do.
   *
   * @param holder Who
   */
  hold(holder: object): void {
    this.#holders.add(holder);
  }

  /**
   * Notes that someone no longer uses the sheet, and clears it off the graphics card once no one does.
   *
   * @param holder Who
   */
  putAway(holder: object): void {
    this.#holders.delete(holder);

    if (this.#holders.size === 0) {
      shelf.clear(this.#image);
    }
  }

  /**
   * How many directions the sheet faces.
   *
   * @returns The count
   */
  get directions(): number {
    return this.sheet.directions ?? DEFAULT_DIRECTIONS;
  }

  /**
   * Picks the sheet's closest direction for a facing.
   *
   * @param facing The way a character faces, in screen space
   * @returns The direction index, from 0
   */
  facing(facing: TVec): number {
    return facingIndex(facing, this.directions);
  }

  /**
   * Sets an actor up for the sheet's frames: drawn at a scale, with the feet on its position.
   *
   * @param actor The actor
   * @param scale How large frames are drawn, relative to their baked size
   */
  place(actor: Actor, scale: number): void {
    actor.scale = vec(scale, scale);
    // Frames carry their own offsets from the feet, so the actor's position is the feet.
    actor.anchor = vec(0, 0);
  }

  /**
   * Gets how far the body's middle sits from the feet, at a scale.
   *
   * @param scale How large frames are drawn
   * @returns The offset, in world units
   */
  bodyOffset(scale: number): TVec {
    return { x: this.sheet.body.x * scale, y: this.sheet.body.y * scale };
  }

  /**
   * Gets one of the sheet's animations.
   *
   * @param name The animation, such as `walk`
   * @returns The animation's layout
   */
  timing(name: string): TSheetAnimation {
    const animation = this.sheet.animations[name];

    invariant(animation, `The baked sheet has no "${name}" animation`);

    return animation;
  }

  /**
   * Gets one animation's frames in one direction, as a layer to draw.
   *
   * @param name The animation
   * @param direction The direction index, from 0
   * @param tint A color multiplied into the frames, or `null` for none
   * @returns The layer
   */
  layer(name: string, direction: number, tint: TNullable<Color> = null): TFrameLayer {
    const animation = this.timing(name);
    const frames = Array.from({ length: animation.frames }, (_, frame) => {
      const found = this.sheet.frames[sheetFrame(animation, direction, frame)];

      invariant(found, `The baked sheet is missing ${name} frame ${frame} for direction ${direction}`);

      return found;
    });

    return { source: this.#image, frames, tint };
  }

  /**
   * Builds one animation for one direction, from this sheet alone.
   *
   * @param name The animation
   * @param direction The direction index, from 0
   * @param tint A color multiplied into the frames, or `null` for none
   * @returns A new animation, starting from its first frame
   */
  animation(name: string, direction: number, tint: TNullable<Color> = null): FrameAnimation {
    const { frameDurationMs, loop } = this.timing(name);

    return new FrameAnimation({ layers: [this.layer(name, direction, tint)], frameDurationMs, loop });
  }
}
