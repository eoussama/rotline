import type { TNullable } from "@eoussama/core";
import type { Scene, Sprite } from "excalibur";
import type { TDrop, TDropKind } from "../core/drops";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { Pickup } from "../actors/pickup";
import { artScale, propSprite, spinAnimation } from "../art/map-art";
import { tierTint } from "../art/tiers";
import { launch, stepDebris } from "../core/debris";
import { coinTierOf, magnetStep } from "../core/drops";
import { distance, nearestTo } from "../core/vec";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * A coin's spin: how long each frame shows, and how much bigger than baked it's drawn.
 */
const COIN_FRAME_MS = 70;
const COIN_SCALE = 1.2;

/**
 * How big each tier of coin is drawn, from the least worth to the most: richer coins are bigger.
 */
const COIN_SIZES = [0.85, 1, 1.18, 1.4] as const;

/**
 * Scales a sprite to the size map art is drawn at.
 *
 * @param sprite The sprite
 * @param scale How large it's drawn
 * @returns The sprite
 */
function scaled(sprite: Sprite, scale: number): Sprite {
  sprite.scale = vec(scale, scale);

  return sprite;
}

/**
 * Called when a player collects a pickup: what, how much, and which player, by their place in the
 * list the pickups were given.
 */
export type TCollectListener = (kind: TDropKind, amount: number, collector: number) => void;

/**
 * How far apart drops from one kill land, so they don't stack.
 */
const SCATTER = 10;

/**
 * How a Butcher's cache looks: the ammo crate, gilded, and bigger.
 */
const CACHE_LOOK = { tint: Color.fromHex("#ffd84a"), size: 1.7 } as const;

/**
 * Drops pickups, pulls them toward the player, collects them and clears the old ones.
 */
export class Pickups {
  readonly #onCollect: TCollectListener;
  readonly #pickups: ActorPool<Pickup>;
  /** Whether everything lying about is flying to the player, after a round is cleared */
  #gathering = false;

  /**
   * Creates the pickup system.
   *
   * @param scene The scene pickups are added to
   * @param onCollect Called when the player collects a pickup
   */
  constructor(scene: Scene, onCollect: TCollectListener) {
    const scale = artScale(SETTINGS.tileSize);

    this.#onCollect = onCollect;
    // Each pickup spins on its own, so each gets its own coin animation.
    this.#pickups = new ActorPool<Pickup>(scene, () => new Pickup({ coin: spinAnimation("coin", scale * COIN_SCALE, COIN_FRAME_MS), ammo: scaled(propSprite("ammo-box"), scale), cache: scaled(propSprite("ammo-box"), scale) }));
  }

  /**
   * Drops pickups around a position.
   *
   * @param drops What to drop
   * @param position Where, such as where a zombie fell
   */
  drop(drops: readonly TDrop[], position: TVec): void {
    drops.forEach((item, index) => {
      const angle = index * 2.4 + Math.random();
      const spread = index === 0 ? 0 : SCATTER;

      const from = { x: position.x + Math.cos(angle) * spread * 0.3, y: position.y + Math.sin(angle) * spread * 0.3 };
      // Each pops out of the kill, arcs, bounces and settles before the magnet can take it.
      const hop = launch(from.x, from.y, angle, 30 + Math.random() * 50, 140 + Math.random() * 80, 0, 10);

      const pickup = this.#pickups.acquire();

      pickup.drop(item.kind, item.amount, from, item.kind === "cache" ? SETTINGS.drops.cacheLife : SETTINGS.drops.life, hop);

      // Coins come in tiers, tinted like the gun tiers: bronze, silver, gold, then rot.
      if (item.kind === "coin") {
        const tier = coinTierOf(item.amount, SETTINGS.drops.coins);

        pickup.dress(tierTint(tier + 1), COIN_SIZES[tier] ?? 1);
      }

      // A cache is a crate gilded and bigger than an ammo drop, so it reads as a prize.
      if (item.kind === "cache") {
        pickup.dress(CACHE_LOOK.tint, CACHE_LOOK.size);
      }
    });
  }

  /**
   * Pulls everything lying about to the player, such as when a round is cleared, until it's all
   * collected.
   */
  gather(): void {
    this.#gathering = true;
  }

  /**
   * Removes every pickup.
   */
  reset(): void {
    this.#gathering = false;
    this.#pickups.reset();
  }

  /**
   * Ages, pulls and collects pickups for one frame, each drawn to the nearest player.
   *
   * @param players Where each player stands, or `null` for one who can't collect, such as the downed
   * @param seconds The frame time
   */
  update(players: readonly TNullable<TVec>[], seconds: number): void {
    const { blink, collectRadius, magnetSpeed } = SETTINGS.drops;
    // Once a round is cleared, everything left flies to the player wherever it lies.
    const magnetRadius = this.#gathering ? Infinity : SETTINGS.drops.magnetRadius;

    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;

      if (!pickup.hop.resting) {
        stepDebris(pickup.hop, seconds, SETTINGS.fx.pickupHop);
        pickup.pos.setTo(pickup.hop.x, pickup.hop.y);
        pickup.graphics.offset.y = -pickup.hop.height;

        return true;
      }

      pickup.graphics.offset.y = 0;

      const nearest = nearestTo([...players.keys()].filter(index => isDefined(players[index])), index => players[index] ?? pickup.pos, pickup.pos, Infinity);
      const player = isDefined(nearest) ? players[nearest.item] : undefined;

      if (!isDefined(nearest) || !isDefined(player)) {
        return pickup.life > 0;
      }

      const position = magnetStep(pickup.pos, player, magnetRadius, magnetSpeed, seconds);

      pickup.pos.setTo(position.x, position.y);

      if (distance(player, position) <= collectRadius) {
        this.#onCollect(pickup.kind, pickup.amount, nearest.item);

        return false;
      }

      // Blink while about to disappear.
      pickup.graphics.opacity = pickup.life < blink && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : 1;

      return pickup.life > 0;
    });

    if (this.#pickups.active.length === 0) {
      this.#gathering = false;
    }
  }
}
