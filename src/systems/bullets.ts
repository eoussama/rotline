import type { Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TGrid } from "../core/grid";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";

import { Bullet } from "../actors/bullet";
import { traceShot } from "../core/shot";
import { SETTINGS } from "../settings";



/**
 * The longest distance a bullet moves between hit checks, so fast bullets cannot skip past
 * a zombie between frames.
 */
const MAX_STEP = 6;

/**
 * The farthest a skin draws a body from where the character stands, in world units.
 */
const BODY_REACH = SETTINGS.tileSize;

/**
 * Fires, moves and recycles bullets, and applies their hits to the horde.
 */
export class Bullets {
  readonly #scene: Scene;
  readonly #grid: TGrid;
  readonly #active: Bullet[] = [];
  readonly #pool: Bullet[] = [];

  /**
   * Creates the bullet system.
   *
   * @param scene The scene bullets are added to
   * @param grid The map grid, whose walls stop bullets
   */
  constructor(scene: Scene, grid: TGrid) {
    this.#scene = scene;
    this.#grid = grid;
  }

  /**
   * Fires a bullet.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   */
  fire(position: TVec, direction: TVec): void {
    const bullet = this.#pool.pop() ?? new Bullet();

    bullet.launch(position, direction, SETTINGS.pistol.bulletLife, SETTINGS.pistol.damage);
    this.#active.push(bullet);
    this.#scene.add(bullet);
  }

  /**
   * Removes every bullet.
   */
  reset(): void {
    for (const bullet of this.#active) {
      this.#scene.remove(bullet);
      this.#pool.push(bullet);
    }

    this.#active.length = 0;
  }

  /**
   * Moves every bullet, stopping it at walls and at the first zombie it touches.
   *
   * @param horde The horde bullets can hit
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    for (let index = this.#active.length - 1; index >= 0; index--) {
      const bullet = this.#active[index];

      if (bullet && !this.#fly(bullet, horde, seconds)) {
        this.#active.splice(index, 1);
        this.#scene.remove(bullet);
        this.#pool.push(bullet);
      }
    }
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
      this.#grid,
      { x: bullet.pos.x, y: bullet.pos.y },
      bullet.direction,
      SETTINGS.pistol.bulletSpeed * seconds,
      MAX_STEP,
      position => this.#zombieAt(horde, position),
    );

    bullet.pos.setTo(result.position.x, result.position.y);

    if (result.hit) {
      horde.hit(result.hit, bullet.damage);
    }

    return !result.hit && !result.blocked;
  }

  /**
   * Finds a living zombie whose body covers a position.
   *
   * @param horde The horde
   * @param position The position
   * @returns The zombie, if any
   */
  #zombieAt(horde: Horde, position: TVec): Zombie | undefined {
    const reach = SETTINGS.zombie.hitRadius;
    let found: Zombie | undefined;

    // Zombies are indexed by their feet; the extra reach covers the step up to their body.
    horde.near(position, reach + BODY_REACH, (zombie) => {
      const body = zombie.bodyCenter;

      if (!found && zombie.health > 0 && Math.hypot(body.x - position.x, body.y - position.y) <= reach) {
        found = zombie;
      }
    });

    return found;
  }
}
