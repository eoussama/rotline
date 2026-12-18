import type { TCharacterSkin } from "../../art/skin";
import type { TVec } from "../../core/vec";

import { SETTINGS } from "../../settings";
import { Character } from "./character";



/**
 * A zombie. Its behavior lives in the horde system; the actor only holds its state and draws it.
 */
export class Zombie extends Character {
  health = 0;
  speed: number = SETTINGS.zombie.speed;
  attackCooldown = 0;
  /** Seconds spent on the board it's tearing off a window */
  tearing = 0;

  readonly variant: number;

  /**
   * Creates a zombie.
   *
   * @param skin How the zombie is drawn
   * @param variant Which of the zombie skins it wears
   */
  constructor(skin: TCharacterSkin, variant: number) {
    super(skin);
    this.variant = variant;
  }

  /**
   * Readies the zombie to walk in from a position, as new or reused from the pool.
   *
   * @param position Where it appears
   * @param speed Its walking speed
   * @param health Its health, in pistol hits
   */
  revive(position: TVec, speed: number, health: number): void {
    this.pos.setTo(position.x, position.y);
    this.health = health;
    this.speed = speed;
    this.attackCooldown = SETTINGS.zombie.windUp;
    this.tearing = 0;
    this.pose = "move";
  }

  /**
   * Turns the zombie to the way it walks.
   *
   * @param heading The direction it walks
   */
  walk(heading: TVec): void {
    this.pose = "move";
    this.face(heading);
  }

  /**
   * Stands at a window, facing it, while tearing its boards off.
   *
   * @param heading The way to the window
   */
  tear(heading: TVec): void {
    this.pose = "idle";
    this.face(heading);
  }
}
