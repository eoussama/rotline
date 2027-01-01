import type { TNullable } from "@eoussama/core";
import type { Engine, Vector } from "excalibur";
import type { TCharacterSkin, TPose } from "../../art/skin";
import type { TVec } from "../../core/vec";
import type { TSeen } from "../../systems/looks";

import { Actor, vec } from "excalibur";

import { depthOf } from "../../art/depth";
import { squash } from "../../core/feel";
import { SETTINGS } from "../../settings";



/**
 * How a player or an animal flashes as something hurts them: for how many seconds, and how much of them shows meanwhile.
 */
export const HURT_FLASH = { seconds: 0.15, shown: 0.4 } as const;

/**
 * A character: an actor drawn by a {@link TCharacterSkin}. Subclasses set
 * {@link pose} and {@link facing}; the skin shows the matching graphic after every update.
 */
export class Character extends Actor {
  /** How deep it's drawn while it stands on something that carries it, such as a car */
  mounted: TNullable<number> = null;
  protected pose: TPose = "idle";
  protected facing: TVec = { x: 0, y: 1 };

  readonly #skin: TCharacterSkin;
  /** The scale it's drawn at when nothing squashes it, once its skin is attached */
  #rest: TNullable<Vector> = null;
  /** Seconds since a blow last squashed it, and how far */
  #squash = { age: Infinity, amount: 0 };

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
   * What it looks like, for another device to show.
   *
   * @returns Where it is, the way it faces and its pose
   */
  get seen(): TSeen {
    return { at: { x: this.pos.x, y: this.pos.y }, facing: Math.atan2(this.facing.y, this.facing.x), pose: this.pose };
  }

  /**
   * Attaches the skin's graphics.
   */
  override onInitialize(): void {
    this.#skin.attach(this);
    this.#rest = this.scale.clone();
    this.#skin.show(this, this.pose, this.facing);
  }

  /**
   * Squashes the character as a blow lands, springing back to its shape. Only its look changes, never
   * where it stands or what it touches.
   *
   * @param amount How far, as a share of its size
   */
  squash(amount: number): void {
    this.#squash = { age: 0, amount };
  }

  /**
   * Puts the character back in its own shape at once, such as when it's reused.
   */
  unsquash(): void {
    this.#squash = { age: Infinity, amount: 0 };

    if (this.#rest) {
      this.scale = this.#rest.clone();
    }
  }

  /**
   * Shows the graphic for the current pose and facing, springs a squash back, and sorts the
   * character by depth.
   *
   * @param _engine The engine
   * @param elapsed The frame time, in milliseconds, which slows with the world
   */
  override onPostUpdate(_engine: Engine, elapsed: number): void {
    this.#skin.show(this, this.pose, this.facing);
    this.z = this.mounted ?? depthOf(this.pos);
    this.#spring(elapsed / 1000);
  }

  /**
   * Springs a squash on toward the character's own shape, landing on it exactly once it's over.
   *
   * @param seconds The frame time
   */
  #spring(seconds: number): void {
    const { seconds: length } = SETTINGS.feel.squash;

    if (!this.#rest || this.#squash.age > length) {
      return;
    }

    this.#squash.age += seconds;

    const shape = squash(this.#squash.age, length, this.#squash.amount);

    this.scale = vec(this.#rest.x * shape.x, this.#rest.y * shape.y);

    if (this.#squash.age >= length) {
      this.#squash.age = Infinity;
    }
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
