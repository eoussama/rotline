import type { Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TZombieKind } from "../content/zombies";
import type { TPush } from "../core/knockback";
import type { TVec } from "../core/vec";

import { Corpse } from "../actors/characters/corpse";
import { zombieSkin } from "../art/wardrobe";
import { slideBody } from "../core/knockback";
import { normalize } from "../core/vec";
import { SETTINGS } from "../settings";
import { ActorPool } from "../systems/actor-pool";



/**
 * Seconds a corpse lies before fading, and how long it takes to fade.
 */
const LIE_SECONDS = 6;
const FADE_SECONDS = 1.5;

/**
 * What the corpses ask of the world, and tell it as they slide.
 */
export interface TCorpseListeners {
  /** Whether a point is in a wall, which stops a thrown body */
  readonly blocked: (point: TVec) => boolean;
  /** A thrown body slammed into a wall: where it lies, how fast it struck, and the way it went */
  readonly slam: (at: TVec, speed: number, way: TVec) => void;
  /** A thrown body dragged along the ground, the way it slides */
  readonly smear: (at: TVec, way: TVec) => void;
  /** A body came to rest, where its blood pools */
  readonly rest: (at: TVec, kind: TZombieKind) => void;
}

/**
 * A corpse lying, or still sliding from the blow that killed it.
 */
interface TLying {
  readonly kind: TZombieKind;
  readonly corpse: Corpse;
  readonly at: TPush;
  readonly push: TPush;
  /** How far it has slid since its last smear */
  dragged: number;
  resting: boolean;
}

/**
 * The fallen: each killed zombie leaves a corpse that plays its death, thrown along by the blow
 * that killed it into whatever wall stops it, then lies a while and fades. The oldest give way
 * when there are too many.
 */
export class Corpses {
  readonly #scene: Scene;
  readonly #on: TCorpseListeners;
  readonly #pools = new Map<TZombieKind, ActorPool<Corpse>>();
  /** Every corpse lying, oldest first */
  readonly #lying: TLying[] = [];
  /** The most corpses at once */
  most: number;

  /**
   * Creates the corpses.
   *
   * @param scene The scene corpses lie in
   * @param most The most corpses at once
   * @param on What to ask and tell as bodies slide
   */
  constructor(scene: Scene, most: number, on: TCorpseListeners) {
    this.#scene = scene;
    this.most = most;
    this.#on = on;
  }

  /**
   * Lays a corpse where a zombie fell, sliding on with the zombie's push, harder for the throw.
   *
   * @param zombie The zombie, its state intact
   * @returns Whether a corpse was laid, which pools its blood once it comes to rest
   */
  lay(zombie: Zombie): boolean {
    if (this.most <= 0) {
      return false;
    }

    while (this.#lying.length >= this.most) {
      const oldest = this.#lying.shift();

      if (oldest) {
        this.#pool(oldest.kind).release(oldest.corpse);
      }
    }

    const { boost, most } = SETTINGS.gore.fling;
    const pushed = Math.hypot(zombie.push.x, zombie.push.y);
    const share = pushed > 0 ? Math.min(pushed * boost, most) / pushed : 0;
    const corpse = this.#pool(zombie.kind).acquire();
    const entry: TLying = {
      kind: zombie.kind,
      corpse,
      at: { x: zombie.pos.x, y: zombie.pos.y },
      push: { x: zombie.push.x * share, y: zombie.push.y * share },
      dragged: 0,
      resting: false,
    };

    corpse.lay(zombie.pos, zombie.facingTo, LIE_SECONDS + FADE_SECONDS, FADE_SECONDS);
    this.#lying.push(entry);

    if (share === 0) {
      this.#settle(entry);
    }

    return true;
  }

  /**
   * Slides the thrown corpses and ages them all, clearing the faded.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    let kept = 0;

    for (const entry of this.#lying) {
      if (!entry.resting) {
        this.#slide(entry, seconds);
      }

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
   * Slides a thrown corpse for a frame: it smears the ground as it goes, slams into the wall that
   * stops it, and settles once it stops.
   *
   * @param entry The corpse
   * @param seconds The frame time
   */
  #slide(entry: TLying, seconds: number): void {
    const { slam, smearEvery } = SETTINGS.gore.fling;
    const way = normalize(entry.push);
    const from = { x: entry.at.x, y: entry.at.y };
    const struck = slideBody(entry.at, entry.push, seconds, SETTINGS.gore.fling, this.#on.blocked);

    entry.corpse.pos.setTo(entry.at.x, entry.at.y);
    entry.dragged += Math.hypot(entry.at.x - from.x, entry.at.y - from.y);

    if (entry.dragged >= smearEvery) {
      entry.dragged = 0;
      this.#on.smear(entry.at, way);
    }

    if (struck >= slam) {
      this.#on.slam(entry.at, struck, way);
    }

    if (entry.push.x === 0 && entry.push.y === 0) {
      this.#settle(entry);
    }
  }

  /**
   * Lets a corpse come to rest, where its blood pools.
   *
   * @param entry The corpse
   */
  #settle(entry: TLying): void {
    entry.resting = true;
    this.#on.rest(entry.at, entry.kind);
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
