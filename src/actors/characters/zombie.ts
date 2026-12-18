import type { TVec } from "../../core/vec";

import { Color } from "excalibur";

import { Resources } from "../../resources";
import { SETTINGS } from "../../settings";
import { Character } from "./character";
import { directionOf } from "./direction";



/**
 * The placeholder zombie look: the hero's sprite tinted sickly green.
 */
const ZOMBIE_TINT = Color.fromHex("#8fe36a");

/**
 * A zombie. Its behavior lives in the horde system; the actor only holds its state and draws it.
 */
export class Zombie extends Character {
  health: number = SETTINGS.zombie.health;
  speed: number = SETTINGS.zombie.speed;
  attackCooldown = 0;

  /**
   * Creates a zombie.
   */
  constructor() {
    super({ sheet: Resources.hero, scale: SETTINGS.zombie.spriteScale, tint: ZOMBIE_TINT });
    this.z = 5;
  }

  /**
   * Readies the zombie to walk in from a position, as new or reused from the pool.
   *
   * @param position Where it appears
   * @param speed Its walking speed
   */
  revive(position: TVec, speed: number): void {
    this.pos.setTo(position.x, position.y);
    this.health = SETTINGS.zombie.health;
    this.speed = speed;
    this.attackCooldown = SETTINGS.zombie.windUp;
    this.state = "move";
  }

  /**
   * Updates the animation for the way the zombie moves.
   *
   * @param heading The direction it walks
   */
  face(heading: TVec): void {
    this.direction = directionOf(heading, this.direction);
  }
}
