import type { TVec } from "../core/vec";

import { Actor, Color, Rectangle } from "excalibur";



/**
 * A bullet in flight. The bullet system moves it and checks hits; the actor only draws it.
 */
export class Bullet extends Actor {
  direction: TVec = { x: 1, y: 0 };
  life = 0;
  damage = 1;

  /**
   * Creates a bullet.
   */
  constructor() {
    super({ z: 8 });
    this.graphics.use(new Rectangle({ width: 10, height: 3, color: Color.fromHex("#ffe27a") }));
  }

  /**
   * Readies the bullet to fly, as new or reused from the pool.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   * @param life Seconds before it disappears
   * @param damage Damage it deals on a hit
   */
  launch(position: TVec, direction: TVec, life: number, damage: number): void {
    this.pos.setTo(position.x, position.y);
    this.direction = direction;
    this.life = life;
    this.damage = damage;
    this.rotation = Math.atan2(direction.y, direction.x);
  }
}
