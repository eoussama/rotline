import type { TNullable } from "@eoussama/core";
import type { TBurn } from "../core/burn";
import type { TVec } from "../core/vec";

import { Actor, Color } from "excalibur";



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
  /** How hard it shoves a zombie of mass 1 */
  readonly knockback: number;
  readonly color: Color;
  /** A bullet, or a tongue of flame, which leaves no streak and sets what it touches burning */
  readonly kind: TBulletKind;
  /** How many times it glances off walls before it stops */
  readonly bounces: number;
  /** How long it sets a zombie burning, and how hard, if at all */
  readonly burn: TNullable<TBurn>;
}

/**
 * What flies from a gun's muzzle: a bullet, or a tongue of flame.
 */
export type TBulletKind = "bullet" | "flame";

/**
 * A bullet in flight. The bullet system moves it and checks hits; the actor holds its state,
 * and the effects layer draws its streak.
 */
export class Bullet extends Actor {
  direction: TVec = { x: 1, y: 0 };
  damage = 1;
  speed = 0;
  life = 0;
  pierce = 0;
  /** What it has already hit, so a piercing bullet doesn't hit the same zombie twice */
  readonly hits = new Set<unknown>();
  /** Where it was fired from, for its trail */
  readonly origin = { x: 0, y: 0 };
  /** The tall props it was fired from behind, which it flies past rather than into */
  readonly behind = new Set<number>();
  /** The breakable things it was fired from right beside, which it flies over */
  readonly over = new Set<unknown>();
  knockback = 0;
  /** Its streak's color, by the gun's level */
  streak: Color = Color.White;
  kind: TBulletKind = "bullet";
  bounces = 0;
  burn: TNullable<TBurn> = null;
  /** Seconds it flies in all, to tell how far through its flight it is */
  span = 1;

  /**
   * Creates a bullet.
   */
  constructor() {
    super({ z: 8 });
  }

  /**
   * Readies the bullet to fly, as new or reused from the pool.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   * @param shot What it carries
   * @param behind The tall props it's fired from behind
   * @param over The breakable things it's fired from right beside
   */
  launch(position: TVec, direction: TVec, shot: TShot, behind: Iterable<number> = [], over: Iterable<unknown> = []): void {
    this.pos.setTo(position.x, position.y);
    this.direction = direction;
    this.damage = shot.damage;
    this.speed = shot.speed;
    this.life = shot.life;
    this.span = shot.life;
    this.pierce = shot.pierce;
    this.kind = shot.kind;
    this.bounces = shot.bounces;
    this.burn = shot.burn;
    this.knockback = shot.knockback;
    this.streak = shot.color;
    this.origin.x = position.x;
    this.origin.y = position.y;
    this.hits.clear();
    this.behind.clear();

    for (const id of behind) {
      this.behind.add(id);
    }

    this.over.clear();

    for (const thing of over) {
      this.over.add(thing);
    }
  }
}
