import type { Color } from "excalibur";
import type { TVec } from "../core/vec";

import { Actor, Rectangle } from "excalibur";



/**
 * What a fired bullet carries, from its gun.
 */
export interface TShot {
  readonly damage: number;
  readonly speed: number;
  /** Seconds before it disappears */
  readonly life: number;
  /** Extra zombies it passes through */
  readonly pierce: number;
  readonly color: Color;
}

/**
 * A bullet in flight. The bullet system moves it and checks hits; the actor holds its state
 * and draws it.
 */
export class Bullet extends Actor {
  direction: TVec = { x: 1, y: 0 };
  damage = 1;
  speed = 0;
  life = 0;
  pierce = 0;
  /** What it has already hit, so a piercing bullet doesn't hit the same zombie twice */
  readonly hits = new Set<unknown>();

  readonly #trail = new Rectangle({ width: 10, height: 3 });

  /**
   * Creates a bullet.
   */
  constructor() {
    super({ z: 8 });
    this.graphics.use(this.#trail);
  }

  /**
   * Readies the bullet to fly, as new or reused from the pool.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   * @param shot What it carries
   */
  launch(position: TVec, direction: TVec, shot: TShot): void {
    this.pos.setTo(position.x, position.y);
    this.direction = direction;
    this.damage = shot.damage;
    this.speed = shot.speed;
    this.life = shot.life;
    this.pierce = shot.pierce;
    this.hits.clear();
    this.#trail.color = shot.color;
    this.rotation = Math.atan2(direction.y, direction.x);
  }
}
