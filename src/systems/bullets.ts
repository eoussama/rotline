import type { Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { TVec } from "../core/vec";
import type { Carrying } from "./carrying";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { Bullet } from "../actors/bullet";
import { hitsWall } from "../core/collision";
import { bounceDirection, traceBeam, traceShot } from "../core/shot";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * The longest distance a bullet moves between hit checks, so fast bullets cannot skip past
 * a zombie between frames.
 */
const MAX_STEP = 6;

/**
 * The breakable things bullets strike: props lying about and those the player set down.
 */
export type TShootables = Pick<Carrying, "bodyAt" | "hit" | "near">;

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
  readonly #things: () => TShootables;

  /**
   * Creates the bullet system.
   *
   * @param scene The scene bullets are added to
   * @param level The level, whose walls and closed doors stop bullets
   * @param on What to call as bullets strike walls and stop
   * @param things Gets the breakable things bullets strike, in the town as it is now
   */
  constructor(scene: Scene, level: Level, on: TBulletListeners, things: () => TShootables) {
    this.#level = level;
    this.#on = on;
    this.#things = things;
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
    // A shooter standing behind a tall prop shoots past it, from the muzzle or from the feet below,
    // and one standing right at breakable things, such as a wall of them, shoots over them.
    const feet = { x: position.x, y: position.y + tileSize / 2 };
    const behind = [...this.#coversAt(position), ...this.#coversAt(feet)];
    const over = [position, feet].flatMap(point => this.#things().near(point, SETTINGS.carry.shootOver));

    this.#bullets.acquire().launch(position, direction, shot, behind, over);
  }

  /**
   * Fires a beam: an instant line through every zombie along it, stopped only by walls.
   *
   * @param from Where it starts
   * @param direction Its unit direction
   * @param reach How far it reaches
   * @param shot What it carries
   * @param horde The horde it strikes
   * @returns Where it ended
   */
  beam(from: TVec, direction: TVec, reach: number, shot: TShot, horde: Horde): TVec {
    const grid = this.#level.grid("bullet");
    const { end, hits } = traceBeam(from, direction, reach, MAX_STEP, position => horde.bodiesAt(position), position => hitsWall(grid, position));

    for (const zombie of hits) {
      this.#on.struck(horde.hit(zombie, shot.damage, direction, shot.knockback));
    }

    this.#on.ended(from, end);

    return end;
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
    return this.#level.coversAt(position);
  }

  /**
   * Moves one bullet in small steps, checking for hits along the way: a breakable thing it flies
   * into takes its damage and stops it.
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

    const things = this.#things();
    const grid = this.#level.grid("bullet");
    // Flames lick past breakable things rather than wearing them down.
    const strikes = (position: TVec): boolean => bullet.kind === "bullet" && isDefined(things.bodyAt(position, bullet.over));
    // Ground a tall prop hides is out of sight, so out of reach, unless fired from behind that prop.
    // Small props stop bullets too, unless they're low.
    const stops = (position: TVec): boolean => this.#level.coversAt(position).some(index => !bullet.behind.has(index))
      || this.#level.stopsShots(position)
      || isDefined(this.#level.barrelAt(position))
      || strikes(position);
    const result = traceShot(grid, bullet.pos, bullet.direction, bullet.speed * seconds, MAX_STEP, position => horde.bodyAt(position, zombie => bullet.hits.has(zombie)), stops);

    bullet.pos.setTo(result.position.x, result.position.y);

    const thing = result.blocked && strikes(result.position) ? things.bodyAt(result.position, bullet.over) : null;

    if (thing) {
      things.hit(thing, bullet.damage);

      return false;
    }

    if (result.blocked && bullet.kind === "flame") {
      return false;
    }

    // A bouncing bullet glances off a wall and flies on, able to strike the same zombies again.
    if (result.blocked && bullet.bounces > 0 && !isDefined(this.#level.barrelAt(result.position))) {
      const back = { x: result.position.x - bullet.direction.x * MAX_STEP, y: result.position.y - bullet.direction.y * MAX_STEP };

      this.#on.wall(result.position, bullet.direction);
      bullet.direction = bounceDirection(bullet.direction, back, result.position, point => hitsWall(grid, point) || stops(point));
      bullet.pos.setTo(back.x, back.y);
      bullet.bounces--;
      bullet.hits.clear();

      return true;
    }

    if (result.blocked) {
      // Where it struck: the first point along its path inside what stopped it.
      this.#on.wall(result.position, bullet.direction);

      return false;
    }

    if (!isDefined(result.hit)) {
      return true;
    }

    if (bullet.burn) {
      horde.ignite(result.hit, bullet.burn);
    }

    this.#on.struck(horde.hit(result.hit, bullet.damage, bullet.direction, bullet.knockback));
    bullet.hits.add(result.hit);

    return bullet.pierce-- > 0;
  }
}
