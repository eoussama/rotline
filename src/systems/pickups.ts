import type { Scene } from "excalibur";
import type { TDrop, TDropKind } from "../core/drops";
import type { TVec } from "../core/vec";

import { Pickup } from "../actors/pickup";
import { magnetStep } from "../core/drops";
import { distance } from "../core/vec";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Called when the player collects a pickup.
 */
export type TCollectListener = (kind: TDropKind, amount: number) => void;

/**
 * How far apart drops from one kill land, so they don't stack.
 */
const SCATTER = 10;

/**
 * Drops pickups, pulls them toward the player, collects them and clears the old ones.
 */
export class Pickups {
  readonly #onCollect: TCollectListener;
  readonly #pickups: ActorPool<Pickup>;

  /**
   * Creates the pickup system.
   *
   * @param scene The scene pickups are added to
   * @param onCollect Called when the player collects a pickup
   */
  constructor(scene: Scene, onCollect: TCollectListener) {
    this.#onCollect = onCollect;
    this.#pickups = new ActorPool<Pickup>(scene, () => new Pickup());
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

      this.#pickups.acquire().drop(item.kind, item.amount, { x: position.x + Math.cos(angle) * spread, y: position.y + Math.sin(angle) * spread }, SETTINGS.drops.life);
    });
  }

  /**
   * Removes every pickup.
   */
  reset(): void {
    this.#pickups.reset();
  }

  /**
   * Ages, pulls and collects pickups for one frame.
   *
   * @param player Where the player stands
   * @param seconds The frame time
   */
  update(player: TVec, seconds: number): void {
    const { blink, collectRadius, magnetRadius, magnetSpeed } = SETTINGS.drops;

    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;

      const position = magnetStep(pickup.pos, player, magnetRadius, magnetSpeed, seconds);

      pickup.pos.setTo(position.x, position.y);

      if (distance(player, position) <= collectRadius) {
        this.#onCollect(pickup.kind, pickup.amount);

        return false;
      }

      // Blink while about to disappear.
      pickup.graphics.opacity = pickup.life < blink && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : 1;

      return pickup.life > 0;
    });
  }
}
