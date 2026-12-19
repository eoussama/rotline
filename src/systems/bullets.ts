import type { Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { Bullet } from "../actors/bullet";
import { traceShot } from "../core/shot";
import { inBox } from "../core/vec";
import { ActorPool } from "./actor-pool";



/**
 * The longest distance a bullet moves between hit checks, so fast bullets cannot skip past
 * a zombie between frames.
 */
const MAX_STEP = 6;

/**
 * What the bullet system reports as bullets fly.
 */
export interface TBulletListeners {
  /** A bullet struck a wall: where, just inside it, and the way it flew */
  readonly wall: (position: TVec, direction: TVec) => void;
  /** A bullet struck a zombie, and whether that killed it */
  readonly struck: (killed: boolean) => void;
  /** A bullet stopped, for any reason: where it was fired from and where it ended */
  readonly ended: (origin: TVec, end: TVec) => void;
}

/**
 * Fires, moves and recycles bullets, and applies their hits to the horde.
 */
export class Bullets {
  readonly #level: Level;
  readonly #on: TBulletListeners;
  readonly #bullets: ActorPool<Bullet>;

  /**
   * Creates the bullet system.
   *
   * @param scene The scene bullets are added to
   * @param level The level, whose walls and closed doors stop bullets
   * @param on What to call as bullets strike walls and stop
   */
  constructor(scene: Scene, level: Level, on: TBulletListeners) {
    this.#level = level;
    this.#on = on;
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
    const { tileSize } = this.#level.data.grid;
    // A shooter standing behind a tall prop shoots past it, from the muzzle or from the feet below.
    const behind = [...this.#coversAt(position), ...this.#coversAt({ x: position.x, y: position.y + tileSize / 2 })];

    this.#bullets.acquire().launch(position, direction, shot, behind);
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
    this.#bullets.sweep((bullet) => {
      const flying = this.#fly(bullet, horde, seconds);

      if (!flying) {
        this.#on.ended(bullet.origin, bullet.pos);
      }

      return flying;
    });
  }

  /**
   * The bullets in flight.
   *
   * @returns The bullets
   */
  get flying(): readonly Bullet[] {
    return this.#bullets.active;
  }

  /**
   * Finds the tall props hiding the ground at a point.
   *
   * @param position The point
   * @returns Their indices in the level's list of covers
   */
  #coversAt(position: TVec): number[] {
    return this.#level.data.covers.flatMap((cover, index) => (inBox(position, cover) ? [index] : []));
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
      // Ground a tall prop hides is out of sight, so out of reach, unless fired from behind that prop.
      // Small props stop bullets too, unless they're low.
      position => this.#level.data.covers.some((cover, index) => !bullet.behind.has(index) && inBox(position, cover))
        || this.#level.data.blockers.some(({ body, low }) => !low && inBox(position, body))
        || isDefined(this.#level.barrelAt(position)),
    );

    bullet.pos.setTo(result.position.x, result.position.y);

    if (result.blocked) {
      // Where it struck: the first point along its path inside what stopped it.
      this.#on.wall(result.position, bullet.direction);

      return false;
    }

    if (!isDefined(result.hit)) {
      return true;
    }

    this.#on.struck(horde.hit(result.hit, bullet.damage, bullet.direction, bullet.knockback));
    bullet.hits.add(result.hit);

    return bullet.pierce-- > 0;
  }
}
