import type { TNullable } from "@eoussama/core";
import type { TBlast, TChain, TChill, TGunId } from "../content/weapons";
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
  /** The gun it was fired from, which a kill can give a round back to */
  readonly gun: TGunId;
  /** Its burst where it hits, if it bursts */
  readonly blast: TNullable<TBlast>;
  /** How many shots it splits into when it kills */
  readonly split: number;
  /** How its hits arc on to zombies nearby, if they do */
  readonly chain: TNullable<TChain>;
  /** How its hits slow zombies, if they do */
  readonly chill: TNullable<TChill>;
  /** Whether a kill puts a round back in its gun's magazine */
  readonly refund: boolean;
  /** Whether a sentry turret fired it, rather than the player */
  readonly sentry: boolean;
}

/**
 * A plain shot, which a bullet carries until it's first fired.
 */
const BLANK: TShot = {
  damage: 0,
  speed: 0,
  life: 0,
  pierce: 0,
  knockback: 0,
  color: Color.White,
  kind: "bullet",
  bounces: 0,
  burn: null,
  gun: "pistol",
  blast: null,
  split: 0,
  chain: null,
  chill: null,
  refund: false,
  sentry: false,
};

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
  /** Where it was fired from, then each point it glanced off a wall at, for its trail */
  readonly path: TVec[] = [];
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
  /** What it carries from its gun, for what its hits do beyond their damage */
  shot: TShot = BLANK;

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
   * @param skip Zombies it passes without striking, such as the one a splinter split from
   */
  launch(position: TVec, direction: TVec, shot: TShot, behind: Iterable<number> = [], over: Iterable<unknown> = [], skip: Iterable<unknown> = []): void {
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
    this.shot = shot;
    this.path.length = 0;
    this.path.push({ x: position.x, y: position.y });
    this.hits.clear();

    for (const zombie of skip) {
      this.hits.add(zombie);
    }

    this.behind.clear();

    for (const id of behind) {
      this.behind.add(id);
    }

    this.over.clear();

    for (const thing of over) {
      this.over.add(thing);
    }
  }

  /**
   * Turns the bullet a new way at a point, such as glancing off a wall.
   *
   * @param at Where it turns
   * @param direction The way it flies on, a unit vector
   */
  turn(at: TVec, direction: TVec): void {
    this.pos.setTo(at.x, at.y);
    this.path.push({ x: at.x, y: at.y });
    this.direction = direction;
  }
}
