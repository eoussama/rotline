import type { TNullable } from "@eoussama/core";
import type { Color, Graphic } from "excalibur";
import type { TDebris } from "../core/debris";
import type { TDropKind } from "../core/drops";

import type { TVec } from "../core/vec";

import { Actor, vec } from "excalibur";

import { launch } from "../core/debris";



/**
 * How a pickup of each kind is drawn: a spinning coin, an ammo crate, a gilded cache, a syringe or
 * a medkit.
 */
export type TPickupLooks = Readonly<Record<TDropKind, Graphic>>;

/**
 * A pickup on the ground. The pickup system moves, collects and recycles it; the actor holds its
 * state and draws it.
 */
export class Pickup extends Actor {
  kind: TDropKind = "coin";
  amount = 0;
  life = 0;
  /** What tells it from everything else dropped this run */
  tag = 0;
  /** Seconds since it reached whoever takes it, on a device that waits to be told so, or `null` */
  reached: TNullable<number> = null;
  /** Its hop out of the kill, until it settles on the ground */
  hop: TDebris = launch(0, 0, 0, 0, 0, 0);
  /** The seat of whoever's companion got to it, which sends it flying to them from wherever it lay, or `null` */
  fetched: TNullable<number> = null;
  /** The color it's tinted, such as a coin's tier, or `null` for its own */
  tint: TNullable<Color> = null;

  readonly #looks: TPickupLooks;

  /**
   * Creates a pickup.
   *
   * @param looks How each kind is drawn, its own copies, since a spin keeps its place
   */
  constructor(looks: TPickupLooks) {
    // Below characters, above the map; it stands on its spot.
    super({ z: 0.5, anchor: vec(0.5, 0.9) });
    this.#looks = looks;
  }

  /**
   * Readies the pickup on the ground, as new or reused from the pool.
   *
   * @param kind What it is
   * @param amount Coins or rounds it gives
   * @param position Where it lies
   * @param life Seconds before it disappears
   * @param hop How it pops out of the kill
   */
  drop(kind: TDropKind, amount: number, position: TVec, life: number, hop: TDebris): void {
    this.kind = kind;
    this.amount = amount;
    this.life = life;
    this.hop = hop;
    this.fetched = null;
    this.reached = null;
    this.pos.setTo(position.x, position.y);
    this.graphics.use(this.#looks[kind]);
    this.graphics.opacity = 1;
    this.dress(null, 1);
  }

  /**
   * Colors and sizes the pickup, such as a coin by its tier.
   *
   * @param tint The color its look is tinted, or `null` for its own
   * @param size How much bigger than usual it's drawn
   */
  dress(tint: TNullable<Color>, size: number): void {
    this.#looks[this.kind].tint = tint ?? undefined;
    this.tint = tint;
    this.scale = vec(size, size);
  }
}
