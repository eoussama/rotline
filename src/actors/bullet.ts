import type { TNullable } from "@eoussama/core";
import type { TBlast, TChain, TChill, TCrit, TGunId, TShatter } from "../content/weapons";
import type { TBurn } from "../core/burn";
import type { ShotPath } from "../core/shot";
import type { TVec } from "../core/vec";

import { Actor, Color } from "excalibur";

import { rocketSpeed } from "../core/shot";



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
  /** What it looks and flies like */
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
  /** How likely each hit is to be critical, and how hard such a hit lands */
  readonly crit?: TCrit;
  /** How sharply it bends toward zombies near its path, in radians per second */
  readonly homing?: number;
  /** The share of its health below which a hit finishes a zombie off */
  readonly execute?: number;
  /** How much more a kill pays, as a share */
  readonly midas?: number;
  /** How many times as hard it hits at the end of its flight as at the start */
  readonly slipstream?: number;
  /** How a chilled zombie it kills bursts into shards */
  readonly shatter?: TShatter;
}

/**
 * A plain shot with nothing special to it, which others are built on, and a bullet carries until it's
 * first fired.
 */
export const PLAIN_SHOT: TShot = {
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
 * What flies from a gun's muzzle: a bullet, a tongue of flame or of cold, which leave no streak and
 * lick past what they don't hurt, a round saw blade, or a rocket, which gathers speed on a trail of
 * smoke and bursts at the end of its flight too.
 */
export type TBulletKind = "bullet" | "flame" | "frost" | "blade" | "rocket";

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
  /** What it flies into: walls and bigger props, but for those it was fired from behind or over */
  flight: TNullable<ShotPath> = null;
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
  shot: TShot = PLAIN_SHOT;
  /** The seat of whoever fired it, whose hits are its hits */
  owner = 0;
  /** Whether whoever fired it sees it on their own device without being told */
  foretold = false;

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
   * @param flight What it flies into
   * @param over The breakable things it's fired from right beside
   * @param skip Zombies it passes without striking, such as the one a splinter split from
   */
  launch(position: TVec, direction: TVec, shot: TShot, flight: TNullable<ShotPath> = null, over: Iterable<unknown> = [], skip: Iterable<unknown> = []): void {
    this.pos.setTo(position.x, position.y);
    this.direction = direction;
    this.damage = shot.damage;
    this.speed = shot.kind === "rocket" ? rocketSpeed(0, shot.speed, 0) : shot.speed;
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

    this.flight = flight;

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
