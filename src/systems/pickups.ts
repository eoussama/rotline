import type { TNullable } from "@eoussama/core";
import type { Scene, Sprite } from "excalibur";
import type { TDebris } from "../core/debris";
import type { TDrop, TDropKind } from "../core/drops";
import type { TLedgerKey, TLedgerSection } from "../core/ledger";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { Pickup } from "../actors/pickup";
import { artScale, propSprite, spinAnimation } from "../art/map-art";
import { tierTint } from "../art/tiers";
import { launch, stepDebris } from "../core/debris";
import { coinTierOf, isHeal, magnetStep } from "../core/drops";
import { ledgerSection } from "../core/ledger";
import { PerSeat } from "../core/turn";
import { closest, distance, offset } from "../core/vec";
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
 * A player who can pick things up.
 */
export interface TTaker {
  /** Their seat */
  readonly seat: number;
  /** Where they stand */
  readonly at: TVec;
  /** Whether they're hurt, which healing pickups wait for */
  readonly hurt: boolean;
}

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
 * How long something waits, out of sight, for word that it was taken, in seconds. Without any, it's still there.
 */
const WAIT = 1;

/**
 * What's true of a pickup, which everyone who plays along must agree on.
 */
type TPickupState = Pick<Pickup, "kind" | "amount" | "fetched">;

/**
 * How long a pickup has left, and where it is or how it hops there.
 */
interface TPickupPlace {
  readonly life: number;
  readonly hop: TDebris;
}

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
 * Drops pickups, pulls them toward the nearest player with a use for them, collects them and clears the
 * old ones.
 */
export class Pickups {
  readonly #turn: Turn;
  readonly #onCollect: TCollectListener;
  readonly #pickups: ActorPool<Pickup>;
  /** How much farther off pickups fly to each player, such as with a perk */
  readonly #reaches: PerSeat<number>;
  /** Whether everything lying about is flying to the players, after a round is cleared */
  #gathering = false;

  /**
   * How many pickups were dropped so far.
   */
  #count = 0;

  /**
   * Creates the pickup system.
   *
   * @param scene The scene pickups are added to
   * @param turn Whose turn it is
   * @param onCollect Called when a player collects a pickup, in their turn
   */
  constructor(scene: Scene, turn: Turn, onCollect: TCollectListener) {
    const scale = artScale(SETTINGS.tileSize);

    this.#turn = turn;
    this.#onCollect = onCollect;
    this.#reaches = new PerSeat(turn, () => 1);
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
   * How much farther off pickups fly to the player, such as with a perk.
   *
   * @returns What multiplies it
   */
  get reach(): number {
    return this.#reaches.now;
  }

  /**
   * Changes how much farther off pickups fly to the player.
   *
   * @param reach What multiplies it
   */
  set reach(reach: number) {
    this.#reaches.now = reach;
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

      this.#lay(this.#count++, item, from, item.kind === "cache" ? SETTINGS.drops.cacheLife : SETTINGS.drops.life, hop);
    });
  }

  /**
   * Every pickup dropped.
   */
  readonly ledger: TLedgerSection = ledgerSection<TPickupState, TPickupPlace>({
    list: () => this.#pickups.active.map(({ tag, kind, amount, fetched, life, hop, pos }) => [tag, { kind, amount, fetched }, { life, hop: { ...hop, x: pos.x, y: pos.y } }]),
    put: (key, { kind, amount, fetched }, { life, hop }) => {
      const id = Number(key);
      const pickup = this.#byId(key) ?? this.#lay(id, { kind, amount }, hop, life, { ...hop });

      this.#count = Math.max(this.#count, id + 1);
      pickup.fetched = fetched;

      return true;
    },
    drop: (key) => {
      const pickup = this.#byId(key);

      if (pickup) {
        this.#pickups.release(pickup);
      }
    },
  });

  /**
   * Finds a pickup.
   *
   * @param id What tells it from the others
   * @returns The pickup, if it's still there
   */
  #byId(id: TLedgerKey): Pickup | undefined {
    return this.#pickups.active.find(pickup => pickup.tag === id);
  }

  /**
   * Lays a pickup on the ground, dressed as what it is.
   *
   * @param id What tells it from the others
   * @param item What it is
   * @param from Where it starts
   * @param life Seconds before it disappears
   * @param hop How it pops up from there
   * @returns The pickup
   */
  #lay(id: number, item: TDrop, from: TVec, life: number, hop: TDebris): Pickup {
    const pickup = this.#pickups.acquire();

    pickup.tag = id;
    pickup.drop(item.kind, item.amount, from, life, hop);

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

    return pickup;
  }

  /**
   * Pulls everything lying about to the players, such as when a round is cleared, until it's all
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

    return this.#gathering ? [] : this.#pickups.active.filter(pickup => pickup.hop.resting && !isDefined(pickup.fetched) && wanted(pickup.kind, hurt) && distance(pickup.pos, player) > reach);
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
      if (!isDefined(pickup.fetched) && pickup.hop.resting && wanted(pickup.kind, hurt) && distance(pickup.pos, at) <= reach) {
        pickup.fetched = this.#turn.seat;
      }
    }
  }

  /**
   * Removes every pickup.
   */
  reset(): void {
    this.#reaches.reset();
    this.#gathering = false;
    this.#pickups.reset();
  }

  /**
   * Ages, pulls and collects pickups for one frame. Something that heals stays where it lies while
   * every player is at full health, rather than being wasted, until one is hurt or it fades.
   *
   * @param takers The players
   * @param seconds The frame time
   */
  update(takers: readonly TTaker[], seconds: number): void {
    const { blink, collectRadius, magnetSpeed } = SETTINGS.drops;

    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;

      if (!pickup.hop.resting) {
        stepDebris(pickup.hop, seconds, SETTINGS.fx.pickupHop);
        pickup.pos.setTo(pickup.hop.x, pickup.hop.y);
        pickup.graphics.offset.y = -pickup.hop.height;

        return true;
      }

      pickup.graphics.offset.y = 0;

      if (this.#waits(pickup, seconds)) {
        return pickup.life > 0;
      }

      const taker = this.#takerOf(pickup, takers);
      const position = taker ? magnetStep(pickup.pos, taker.at, this.#pull(pickup, taker), magnetSpeed, seconds) : pickup.pos;

      pickup.pos.setTo(position.x, position.y);

      if (taker && distance(taker.at, position) <= collectRadius) {
        // Whether they got it is for whoever runs the game to say.
        if (this.#turn.follows) {
          pickup.reached = 0;
          pickup.graphics.opacity = 0;

          return pickup.life > 0;
        }

        this.#turn.as(taker.seat, () => this.#onCollect(pickup.kind, pickup.amount, position, pickup.tint));

        return false;
      }

      // Healing breathes, and fades while it waits for the player to be hurt.
      if (isHeal(pickup.kind)) {
        const size = HEAL_LOOK.size * (1 + HEAL_LOOK.breathe * Math.sin(pickup.life * HEAL_LOOK.rate));

        pickup.scale = vec(size, size);
      }

      // Blink while about to disappear.
      const shown = taker ? 1 : HEAL_LOOK.waiting;

      pickup.graphics.opacity = pickup.life < blink && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : shown;

      return pickup.life > 0;
    });

    // Gathering ends once everything wanted is in; healing left for later doesn't hold it open.
    if (!this.#pickups.active.some(pickup => isDefined(this.#takerOf(pickup, takers)))) {
      this.#gathering = false;
    }
  }

  /**
   * Has a pickup that reached whoever takes it wait, out of sight, for word that they got it. With none, it
   * wasn't taken, and it's there again.
   *
   * @param pickup The pickup
   * @param seconds The frame time
   * @returns Whether it waits
   */
  #waits(pickup: Pickup, seconds: number): boolean {
    if (!isDefined(pickup.reached)) {
      return false;
    }

    pickup.reached += seconds;

    if (pickup.reached >= WAIT) {
      pickup.reached = null;
    }

    return true;
  }

  /**
   * Finds who a pickup would go to: whoever's companion fetched it, or else the nearest player with a use
   * for it, of those it would fly to if there are any.
   *
   * @param pickup The pickup
   * @param takers The players
   * @returns Them, or `null` when no one has a use for it
   */
  #takerOf(pickup: Pickup, takers: readonly TTaker[]): TNullable<TTaker> {
    const wanting = takers.filter(taker => wanted(pickup.kind, taker.hurt));

    if (wanting.length <= 1) {
      return wanting[0] ?? null;
    }

    const gap = (taker: TTaker): number => distance(taker.at, pickup.pos);
    const drawn = wanting.filter(taker => gap(taker) <= this.#pull(pickup, taker));

    return wanting.find(({ seat }) => seat === pickup.fetched) ?? closest(drawn.length > 0 ? drawn : wanting, gap, Infinity)?.item ?? null;
  }

  /**
   * Gets how far off a pickup flies to a player: from anywhere once their companion got to it, or a round is
   * cleared.
   *
   * @param pickup The pickup
   * @param taker The player
   * @returns The distance
   */
  #pull(pickup: Pickup, taker: TTaker): number {
    return this.#gathering || pickup.fetched === taker.seat ? Infinity : SETTINGS.drops.magnetRadius * this.#reaches.of(taker.seat);
  }
}
