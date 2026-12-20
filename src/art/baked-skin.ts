import type { TNullable } from "@eoussama/core";
import type { Actor, Color, ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TSheetData } from "./sheet";
import type { TCharacterSkin, TPose } from "./skin";

import { FrameAnimation } from "./frame-animation";
import { SheetFrames } from "./sheet-frames";



/**
 * The sheet animation played for each pose.
 */
export type TPoseAnimations = Readonly<Record<TPose, string>>;

/**
 * The animations most creatures use: walking to move, running to rush, and their own attack, flinch
 * and death.
 */
export const WALKING: TPoseAnimations = { idle: "idle", move: "walk", rush: "run", attack: "attack", hit: "hit", death: "death" };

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
  readonly #poses: TPoseAnimations;
  readonly #tint: TNullable<Color>;
  readonly bodyOffset: TVec;

  /**
   * Creates the skin.
   *
   * @param image The baked sheet image
   * @param sheet The sheet's layout
   * @param scale How large frames are drawn, relative to their baked size
   * @param poses The animation played for each pose
   * @param tint A color multiplied into every frame, such as to set one kind apart from another
   * drawn from the same sheet
   */
  constructor(image: ImageSource, sheet: TSheetData, scale: number, poses: TPoseAnimations = WALKING, tint: TNullable<Color> = null) {
    this.#sprites = new SheetFrames(image, sheet);
    this.#scale = scale;
    this.#poses = poses;
    this.#tint = tint;
    this.bodyOffset = this.#sprites.bodyOffset(scale);
  }

  /**
   * Registers one animation per pose and direction.
   *
   * @param actor The character's actor
   */
  attach(actor: Actor): void {
    for (const [pose, name] of Object.entries(this.#poses) as [TPose, string][]) {
      for (let direction = 0; direction < this.#sprites.directions; direction++) {
        actor.graphics.add(graphicName(pose, direction), this.#sprites.animation(name, direction, this.#tint));
      }
    }

    this.#sprites.place(actor, this.#scale);
  }

  /**
   * Shows the animation for the pose and the closest direction the sheet faces.
   *
   * @param actor The character's actor
   * @param pose The pose
   * @param facing The way it faces
   */
  show(actor: Actor, pose: TPose, facing: TVec): void {
    const name = graphicName(pose, this.#sprites.facing(facing));
    const graphic = actor.graphics.getGraphic(name);

    // A pose shown afresh starts from its first frame, so a flinch or a death plays whole.
    if (actor.graphics.current !== graphic) {
      if (graphic instanceof FrameAnimation) {
        graphic.reset();
      }

      actor.graphics.use(name);
    }
  }
}
