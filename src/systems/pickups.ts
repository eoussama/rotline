import type { TNullable } from "@eoussama/core";
import type { Scene, Sprite } from "excalibur";
import type { TDrop, TDropKind } from "../core/drops";
import type { TVec } from "../core/vec";

import { Color, vec } from "excalibur";

import { Pickup } from "../actors/pickup";
import { artScale, propSprite, spinAnimation } from "../art/map-art";
import { tierTint } from "../art/tiers";
import { launch, stepDebris } from "../core/debris";
import { coinTierOf, isHeal, magnetStep } from "../core/drops";
import { distance, offset } from "../core/vec";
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
 * Called when the player collects a pickup: what, how much, where, and its tint, such as a coin's
 * tier, or `null` for its own.
 */
export type TCollectListener = (kind: TDropKind, amount: number, at: TVec, tint: TNullable<Color>) => void;

/**
 * Checks whether the player has a use for a pickup now: one that heals waits until they're hurt, rather
 * than being wasted.
 *
 * @param kind What it is
 * @param hurt Whether the player is hurt
 * @returns Whether they do
 */
function wanted(kind: TDropKind, hurt: boolean): boolean {
  return hurt || !isHeal(kind);
}

/**
 * How far apart drops from one kill land, so they don't stack.
 */
const SCATTER = 10;

/**
 * How a Butcher's cache looks: the ammo crate, gilded, and bigger.
 */
const CACHE_LOOK = { tint: Color.fromHex("#ffd84a"), size: 1.7 } as const;

/**
 * How healing pickups look: drawn bigger than ammo and breathing gently, so they're found at a
 * glance, and faded while the player is at full health and they wait.
 */
const HEAL_LOOK = { size: 1.6, breathe: 0.08, rate: 5, waiting: 0.5 } as const;

/**
 * Drops pickups, pulls them toward the player, collects them and clears the old ones.
 */
export class Pickups {
  readonly #onCollect: TCollectListener;
  readonly #pickups: ActorPool<Pickup>;
  /** How much farther off pickups fly to the player, such as with a perk */
  reach = 1;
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
    this.#pickups = new ActorPool<Pickup>(scene, () => new Pickup({
      coin: spinAnimation("coin", scale * COIN_SCALE, COIN_FRAME_MS),
      ammo: scaled(propSprite("ammo-box"), scale),
      cache: scaled(propSprite("ammo-box"), scale),
      syringe: scaled(propSprite("syringe"), scale),
      medkit: scaled(propSprite("medkit"), scale),
    }));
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

      const from = offset(position, angle, spread * 0.3);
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

      if (isHeal(item.kind)) {
        pickup.dress(null, HEAL_LOOK.size);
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
   * Lists what lies out of the player's reach for a companion to bring: settled, wanted, and not on
   * its way already.
   *
   * @param player Where the player stands
   * @param hurt Whether the player is hurt, which healing pickups wait for
   * @returns The pickups
   */
  waiting(player: TVec, hurt: boolean): Pickup[] {
    const reach = SETTINGS.drops.magnetRadius * this.reach;

    return this.#gathering ? [] : this.#pickups.active.filter(pickup => pickup.hop.resting && !pickup.fetched && wanted(pickup.kind, hurt) && distance(pickup.pos, player) > reach);
  }

  /**
   * Sends everything wanted that lies at a companion's feet flying to the player.
   *
   * @param at Where the companion is
   * @param reach How far from it counts
   * @param hurt Whether the player is hurt, which healing pickups wait for
   */
  fetch(at: TVec, reach: number, hurt: boolean): void {
    for (const pickup of this.#pickups.active) {
      pickup.fetched ||= pickup.hop.resting && wanted(pickup.kind, hurt) && distance(pickup.pos, at) <= reach;
    }
  }

  /**
   * Removes every pickup.
   */
  reset(): void {
    this.reach = 1;
    this.#gathering = false;
    this.#pickups.reset();
  }

  /**
   * Ages, pulls and collects pickups for one frame. Something that heals stays where it lies while
   * the player is at full health, rather than being wasted, until they're hurt or it fades.
   *
   * @param player Where the player stands
   * @param seconds The frame time
   * @param hurt Whether the player is hurt, which healing pickups wait for
   */
  update(player: TVec, seconds: number, hurt: boolean): void {
    const { blink, collectRadius, magnetSpeed } = SETTINGS.drops;
    // Once a round is cleared, everything left flies to the player wherever it lies.
    const magnetRadius = this.#gathering ? Infinity : SETTINGS.drops.magnetRadius * this.reach;

    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;

      if (!pickup.hop.resting) {
        stepDebris(pickup.hop, seconds, SETTINGS.fx.pickupHop);
        pickup.pos.setTo(pickup.hop.x, pickup.hop.y);
        pickup.graphics.offset.y = -pickup.hop.height;

        return true;
      }

      pickup.graphics.offset.y = 0;

      const position = wanted(pickup.kind, hurt) ? magnetStep(pickup.pos, player, pickup.fetched ? Infinity : magnetRadius, magnetSpeed, seconds) : pickup.pos;

      pickup.pos.setTo(position.x, position.y);

      if (wanted(pickup.kind, hurt) && distance(player, position) <= collectRadius) {
        this.#onCollect(pickup.kind, pickup.amount, position, pickup.tint);

        return false;
      }

      // Healing breathes, and fades while it waits for the player to be hurt.
      if (isHeal(pickup.kind)) {
        const size = HEAL_LOOK.size * (1 + HEAL_LOOK.breathe * Math.sin(pickup.life * HEAL_LOOK.rate));

        pickup.scale = vec(size, size);
      }

      // Blink while about to disappear.
      const shown = wanted(pickup.kind, hurt) ? 1 : HEAL_LOOK.waiting;

      pickup.graphics.opacity = pickup.life < blink && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : shown;

      return pickup.life > 0;
    });

    // Gathering ends once everything wanted is in; healing left for later doesn't hold it open.
    if (!this.#pickups.active.some(pickup => wanted(pickup.kind, hurt))) {
      this.#gathering = false;
    }
  }
}
