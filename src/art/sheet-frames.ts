import type { TNullable } from "@eoussama/core";
import type { Actor, Color, ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TFrameLayer } from "./frame-animation";
import type { TSheetAnimation, TSheetData } from "./sheet";

import { invariant, isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { FrameAnimation } from "./frame-animation";
import { DEFAULT_DIRECTIONS, facingIndex, sheetFrame } from "./sheet";



/**
 * One baked sheet: its image and trimmed-frame layout, read into animations.
 */
export class SheetFrames {
  readonly sheet: TSheetData;
  readonly #image: ImageSource;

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

    return { image: this.#image.image, frames, tint };
  }

  /**
   * Finds the point of an animation's first frame that reaches farthest one way, such as the tip
   * of a gun's barrel. Reads the frame's pixels, so it is meant to be called once and kept.
   *
   * @param name The animation
   * @param direction The direction index
   * @param angle The way to reach, in radians, in screen space
   * @returns The point, in frame pixels from the feet, or `null` if the frame shows nothing
   */
  reach(name: string, direction: number, angle: number): TNullable<TVec> {
    const [frame] = this.layer(name, direction).frames;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    if (!isDefined(frame) || !isDefined(context) || frame.width === 0 || frame.height === 0) {
      return null;
    }

    canvas.width = frame.width;
    canvas.height = frame.height;
    context.drawImage(this.#image.image, frame.x, frame.y, frame.width, frame.height, 0, 0, frame.width, frame.height);

    const pixels = context.getImageData(0, 0, frame.width, frame.height).data;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let best = -Infinity;
    let found: TNullable<TVec> = null;

    for (let y = 0; y < frame.height; y++) {
      for (let x = 0; x < frame.width; x++) {
        const reach = (frame.left + x) * dx + (frame.top + y) * dy;

        // Only solid pixels count, so the outline's soft edge doesn't.
        if ((pixels[(y * frame.width + x) * 4 + 3] ?? 0) > 160 && reach > best) {
          best = reach;
          found = { x: frame.left + x, y: frame.top + y };
        }
      }
    }

    return found;
  }

  /**
   * Builds one animation for one direction, from this sheet alone.
   *
   * @param name The animation
   * @param direction The direction index, from 0
   * @returns A new animation, starting from its first frame
   */
  animation(name: string, direction: number): FrameAnimation {
    const { frameDurationMs, loop } = this.timing(name);

    return new FrameAnimation({ layers: [this.layer(name, direction)], frameDurationMs, loop });
  }
}
