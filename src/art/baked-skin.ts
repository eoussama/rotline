import type { TNullable } from "@eoussama/core";
import type { Actor, ImageSource, Sprite } from "excalibur";
import type { TVec } from "../core/vec";
import type { TSheetData } from "./sheet";
import type { TCharacterSkin, TPose } from "./skin";

import { invariant } from "@eoussama/core";
import { Animation, SpriteSheet, vec } from "excalibur";

import { DIRECTION_COUNT, directionIndex, sheetFrame } from "./sheet";



/**
 * The sheet animation played for each pose.
 */
const ANIMATION_FOR: Readonly<Record<TPose, string>> = {
  idle: "idle",
  move: "walk",
};

/**
 * Gets the name a baked graphic is registered under.
 *
 * @param pose The pose
 * @param direction The direction index
 * @returns The graphic name, such as `baked-move-3`
 */
function graphicName(pose: TPose, direction: number): string {
  return `baked-${pose}-${direction}`;
}

/**
 * A skin from a baked 8-direction sprite sheet: a 3D model rendered from the three-quarter
 * camera, drawn with its feet on the character's position.
 */
export class BakedSkin implements TCharacterSkin {
  readonly #image: ImageSource;
  readonly #sheet: TSheetData;
  readonly #scale: number;
  #sprites: TNullable<readonly Sprite[]> = null;
  readonly bodyOffset: TVec;

  /**
   * Creates the skin.
   *
   * @param image The baked sheet image
   * @param sheet The sheet's layout
   * @param scale How large frames are drawn, relative to their baked size
   */
  constructor(image: ImageSource, sheet: TSheetData, scale: number) {
    this.#image = image;
    this.#sheet = sheet;
    this.#scale = scale;
    this.bodyOffset = { x: (sheet.body.x - sheet.origin.x) * scale, y: (sheet.body.y - sheet.origin.y) * scale };
  }

  /**
   * Registers one animation per pose and direction.
   *
   * @param actor The character's actor
   */
  attach(actor: Actor): void {
    const sheet = this.#sheet;

    // Sprites are shared by every character in this skin; only the animations, which keep their
    // own playback state, are made per character.
    this.#sprites ??= SpriteSheet.fromImageSource({
      image: this.#image,
      grid: { columns: sheet.columns, rows: sheet.rows, spriteWidth: sheet.frameWidth, spriteHeight: sheet.frameHeight },
    }).sprites;

    const sprites = this.#sprites;

    for (const [pose, name] of Object.entries(ANIMATION_FOR) as [TPose, string][]) {
      const animation = sheet.animations[name];

      invariant(animation, `The baked sheet has no "${name}" animation`);

      for (let direction = 0; direction < DIRECTION_COUNT; direction++) {
        actor.graphics.add(graphicName(pose, direction), new Animation({
          frames: Array.from({ length: animation.frames }, (_, frame) => {
            const graphic = sprites[sheetFrame(animation, direction, frame)];

            invariant(graphic, `The baked sheet is missing ${name} frame ${frame} for direction ${direction}`);

            return { graphic, duration: animation.frameDurationMs };
          }),
        }));
      }
    }

    actor.scale = vec(this.#scale, this.#scale);
    actor.anchor = vec(sheet.origin.x / sheet.frameWidth, sheet.origin.y / sheet.frameHeight);
  }

  /**
   * Shows the animation for the pose and the closest of the 8 directions.
   *
   * @param actor The character's actor
   * @param pose The pose
   * @param facing The way it faces
   */
  show(actor: Actor, pose: TPose, facing: TVec): void {
    const name = graphicName(pose, directionIndex(Math.atan2(facing.y, facing.x)));

    if (actor.graphics.current !== actor.graphics.getGraphic(name)) {
      actor.graphics.use(name);
    }
  }
}
