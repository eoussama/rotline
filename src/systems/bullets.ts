import type { Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { Bullet } from "../actors/bullet";
import { traceShot } from "../core/shot";
import { ActorPool } from "./actor-pool";



/**
 * The longest distance a bullet moves between hit checks, so fast bullets cannot skip past
 * a zombie between frames.
 */
const MAX_STEP = 6;

/**
 * Fires, moves and recycles bullets, and applies their hits to the horde.
 */
export class Bullets {
  readonly #level: Level;
  readonly #onWall: (position: TVec) => void;
  readonly #bullets: ActorPool<Bullet>;

  /**
   * Creates the bullet system.
   *
   * @param scene The scene bullets are added to
   * @param level The level, whose walls and closed doors stop bullets
   * @param onWall Called where a bullet hits something solid, such as an explosive barrel
   */
  constructor(scene: Scene, level: Level, onWall: (position: TVec) => void = () => {}) {
    this.#level = level;
    this.#onWall = onWall;
    this.#bullets = new ActorPool<Bullet>(scene, () => new Bullet());
  }

  /**
   * Fires a bullet.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   * @param shot What it carries
   */
  fire(position: TVec, direction: TVec, shot: TShot): void {
    this.#bullets.acquire().launch(position, direction, shot);
  }

  /**
   * Removes every bullet.
   */
  reset(): void {
    this.#bullets.reset();
  }

  /**
   * Moves every bullet, stopping it at walls, and at the first zombie it touches once its piercing
   * runs out.
   *
   * @param horde The horde bullets can hit
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    this.#bullets.sweep(bullet => this.#fly(bullet, horde, seconds));
  }

  /**
   * Moves one bullet in small steps, checking for hits along the way.
   *
   * @param bullet The bullet
   * @param horde The horde it can hit
   * @param seconds The frame time
   * @returns Whether the bullet is still flying
   */
  #fly(bullet: Bullet, horde: Horde, seconds: number): boolean {
    bullet.life -= seconds;

    if (bullet.life <= 0) {
      return false;
    }

    const result = traceShot(
      this.#level.grid("bullet"),
      bullet.pos,
      bullet.direction,
      bullet.speed * seconds,
      MAX_STEP,
      position => horde.bodyAt(position, zombie => bullet.hits.has(zombie)),
    );

    bullet.pos.setTo(result.position.x, result.position.y);

    if (result.blocked) {
      // Where it struck, a little past where it stopped, inside the solid tile.
      this.#onWall({ x: result.position.x + bullet.direction.x * MAX_STEP, y: result.position.y + bullet.direction.y * MAX_STEP });

      return false;
    }

    if (!isDefined(result.hit)) {
      return true;
    }

    horde.hit(result.hit, bullet.damage, bullet.direction);
    bullet.hits.add(result.hit);

    return bullet.pierce-- > 0;
  }
}
