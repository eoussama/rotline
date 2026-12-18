import type { TCharacterSkin, TPose } from "../../art/skin";
import type { TVec } from "../../core/vec";

import { Actor } from "excalibur";

import { depthAt } from "../../art/depth";



/**
 * A character: an actor drawn by a {@link TCharacterSkin}. Subclasses set
 * {@link pose} and {@link facing}; the skin shows the matching graphic after every update.
 */
export class Character extends Actor {
  protected pose: TPose = "idle";
  protected facing: TVec = { x: 0, y: 1 };

  readonly #skin: TCharacterSkin;

  /**
   * Creates a character.
   *
   * @param skin How the character is drawn
   */
  constructor(skin: TCharacterSkin) {
    super();
    this.#skin = skin;
  }

  /**
   * The middle of the character's drawn body: where it aims from and where it is hit.
   *
   * @returns The body position, in world units
   */
  get bodyCenter(): TVec {
    return { x: this.pos.x + this.#skin.bodyOffset.x, y: this.pos.y + this.#skin.bodyOffset.y };
  }

  /**
   * The way the character faces, such as for armor that only covers its front.
   *
   * @returns The facing, never zero
   */
  get facingTo(): TVec {
    return this.facing;
  }

  /**
   * Attaches the skin's graphics.
   */
  override onInitialize(): void {
    this.#skin.attach(this);
    this.#skin.show(this, this.pose, this.facing);
  }

  /**
   * Shows the graphic for the current pose and facing, and sorts the character by depth.
   */
  override onPostUpdate(): void {
    this.#skin.show(this, this.pose, this.facing);
    this.z = depthAt(this.pos.y);
  }

  /**
   * Turns the character, keeping the old facing when the new one is zero.
   *
   * @param facing The way to face
   */
  protected face(facing: TVec): void {
    if (facing.x !== 0 || facing.y !== 0) {
      this.facing = facing;
    }
  }
}
