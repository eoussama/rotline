import type { Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TZombieKind } from "../content/zombies";

import { Corpse } from "../actors/characters/corpse";
import { zombieSkin } from "../art/wardrobe";
import { ActorPool } from "../systems/actor-pool";



/**
 * Seconds a corpse lies before fading, and how long it takes to fade.
 */
const LIE_SECONDS = 6;
const FADE_SECONDS = 1.5;

/**
 * The fallen: each killed zombie leaves a corpse that plays its death, lies a while, then fades.
 * The oldest give way when there are too many.
 */
export class Corpses {
  readonly #scene: Scene;
  readonly #pools = new Map<TZombieKind, ActorPool<Corpse>>();
  /** Every corpse lying, oldest first */
  readonly #lying: { readonly kind: TZombieKind; readonly corpse: Corpse }[] = [];
  /** The most corpses at once */
  most: number;

  /**
   * Creates the corpses.
   *
   * @param scene The scene corpses lie in
   * @param most The most corpses at once
   */
  constructor(scene: Scene, most: number) {
    this.#scene = scene;
    this.most = most;
  }

  /**
   * Lays a corpse where a zombie fell.
   *
   * @param zombie The zombie, its state intact
   */
  lay(zombie: Zombie): void {
    if (this.most <= 0) {
      return;
    }

    while (this.#lying.length >= this.most) {
      const oldest = this.#lying.shift();

      if (oldest) {
        this.#pool(oldest.kind).release(oldest.corpse);
      }
    }

    const corpse = this.#pool(zombie.kind).acquire();

    corpse.lay(zombie.pos, zombie.facingTo, LIE_SECONDS + FADE_SECONDS, FADE_SECONDS);
    this.#lying.push({ kind: zombie.kind, corpse });
  }

  /**
   * Ages the corpses, clearing the faded.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    let kept = 0;

    for (const entry of this.#lying) {
      entry.corpse.life -= seconds;

      if (entry.corpse.life > 0) {
        this.#lying[kept++] = entry;
      }
      else {
        this.#pool(entry.kind).release(entry.corpse);
      }
    }

    this.#lying.length = kept;
  }

  /**
   * Clears every corpse.
   */
  reset(): void {
    for (const pool of this.#pools.values()) {
      pool.reset();
    }

    this.#lying.length = 0;
  }

  /**
   * Gets the pool for a kind of zombie's corpses, creating it the first time.
   *
   * @param kind The kind
   * @returns The pool
   */
  #pool(kind: TZombieKind): ActorPool<Corpse> {
    let pool = this.#pools.get(kind);

    if (!pool) {
      pool = new ActorPool<Corpse>(this.#scene, () => new Corpse(zombieSkin(kind)));
      this.#pools.set(kind, pool);
    }

    return pool;
  }
}
