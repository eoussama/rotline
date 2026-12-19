import type { Actor } from "excalibur";
import type { TVec } from "../core/vec";



/**
 * What a character is doing, which picks its animation: standing, moving, or rushing (a charge).
 */
export type TPose = "idle" | "move" | "rush" | "attack" | "hit" | "death";

/**
 * How a character is drawn.
 */
export interface TCharacterSkin {
  /**
   * From the character's position (where it stands) to the middle of its drawn body, in world
   * units: where it aims from and where it is hit.
   */
  readonly bodyOffset: TVec;

  /**
   * Registers the skin's graphics on an actor.
   *
   * @param actor The character's actor
   */
  attach: (actor: Actor) => void;

  /**
   * Shows the graphic for what the character is doing and the way it faces.
   *
   * @param actor The character's actor
   * @param pose What the character is doing
   * @param facing The way it faces, in screen space; never zero
   */
  show: (actor: Actor, pose: TPose, facing: TVec) => void;
}
