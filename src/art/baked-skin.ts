import type { Actor, ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TSheetData } from "./sheet";
import type { TCharacterSkin, TPose } from "./skin";

import { DIRECTION_COUNT, facingIndex } from "./sheet";
import { SheetFrames } from "./sheet-frames";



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
 * A skin from one baked 8-direction sprite sheet: a 3D model rendered from the three-quarter
 * camera, drawn with its feet on the character's position. Shared by every character wearing it.
 */
export class BakedSkin implements TCharacterSkin {
  readonly #sprites: SheetFrames;
  readonly #scale: number;
  readonly bodyOffset: TVec;

  /**
   * Creates the skin.
   *
   * @param image The baked sheet image
   * @param sheet The sheet's layout
   * @param scale How large frames are drawn, relative to their baked size
   */
  constructor(image: ImageSource, sheet: TSheetData, scale: number) {
    this.#sprites = new SheetFrames(image, sheet);
    this.#scale = scale;
    this.bodyOffset = this.#sprites.bodyOffset(scale);
  }

  /**
   * Registers one animation per pose and direction.
   *
   * @param actor The character's actor
   */
  attach(actor: Actor): void {
    for (const [pose, name] of Object.entries(ANIMATION_FOR) as [TPose, string][]) {
      for (let direction = 0; direction < DIRECTION_COUNT; direction++) {
        actor.graphics.add(graphicName(pose, direction), this.#sprites.animation(name, direction));
      }
    }

    this.#sprites.place(actor, this.#scale);
  }

  /**
   * Shows the animation for the pose and the closest of the 8 directions.
   *
   * @param actor The character's actor
   * @param pose The pose
   * @param facing The way it faces
   */
  show(actor: Actor, pose: TPose, facing: TVec): void {
    const name = graphicName(pose, facingIndex(facing));

    if (actor.graphics.current !== actor.graphics.getGraphic(name)) {
      actor.graphics.use(name);
    }
  }
}
