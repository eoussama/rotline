import type { TNullable } from "@eoussama/core";
import type { Animation, Material, Scene } from "excalibur";
import type { TPowerUpId } from "../content/power-ups";
import type { TBuffs } from "../core/power-ups";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";

import { Actor, Color, vec } from "excalibur";

import { artScale, spinAnimation } from "../art/map-art";
import { POWER_UP_IDS, POWER_UPS } from "../content/power-ups";
import { magnetStep } from "../core/drops";
import { createBuffs, grant, tickBuffs } from "../core/power-ups";
import { recordOf } from "../core/record";
import { closest, distance } from "../core/vec";
import { setTone, shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Seconds a power-up waits on the ground, and the last seconds it blinks for.
 */
const LIFE = 15;
const BLINK = 4;

/**
 * Power-ups draw above the crowd, so a pack of zombies never hides one.
 */
const PICKUP_DEPTH = 7.5;

/**
 * How close the player must come to pick one up.
 */
const REACH = 18;

/**
 * How many power-ups are made before play, rather than as one drops.
 */
const PICKUPS_STOCKED = 3;

/**
 * A power-up token's spin: how long each frame shows, and how much bigger than baked it's drawn.
 */
const TOKEN_FRAME_MS = 80;
const TOKEN_SCALE = 1.3;

/**
 * How far and how fast a token bobs over the ground.
 */
const BOB_HEIGHT = 3;
const BOB_SPEED = 3.2;

/**
 * How wide the glow under a token is, in world units.
 */
const GLOW_SIZE = 46;

/**
 * A power-up lying on the ground: its token spinning and bobbing over a glow in its color.
 */
class PowerUpPickup extends Actor {
  power: TPowerUpId = "maxAmmo";
  life = 0;
  readonly #looks: Readonly<Record<TPowerUpId, Animation>>;
  readonly #glow: TNullable<Material>;

  /**
   * Creates a pickup.
   *
   * @param scene The scene, whose engine draws its glow
   */
  constructor(scene: Scene) {
    const scale = artScale(SETTINGS.tileSize) * TOKEN_SCALE;

    super({ z: PICKUP_DEPTH, anchor: vec(0.5, 0.9) });
    this.#looks = recordOf(POWER_UP_IDS, id => spinAnimation(`token-${id}`, scale, TOKEN_FRAME_MS));
    this.#glow = shaderMaterial(scene, "glow", { u_tone: Color.White });

    // The glow lies on the ground under the token, its light pooled at the token's feet.
    if (this.#glow) {
      const glow = new Actor({ anchor: vec(0.5, 0.78), z: -PICKUP_DEPTH - 0.4 });

      useShader(glow, this.#glow, GLOW_SIZE, GLOW_SIZE * 1.1);
      this.addChild(glow);
    }
  }

  /**
   * Lays the pickup on the ground, as new or reused from the pool.
   *
   * @param id Which power-up
   * @param position Where
   */
  drop(id: TPowerUpId, position: TVec): void {
    this.power = id;
    this.life = LIFE;
    this.pos.setTo(position.x, position.y);
    this.graphics.use(this.#looks[id]);
    this.graphics.opacity = 1;
    setTone(this.#glow, Color.fromHex(POWER_UPS[id].color));
  }

  /**
   * Bobs the token over the ground.
   *
   * @param time Seconds into its life, for the bob
   */
  bob(time: number): void {
    this.graphics.offset.y = -Math.abs(Math.sin(time * BOB_SPEED)) * BOB_HEIGHT;
  }
}

/**
 * A player who can pick a power-up up.
 */
export interface TPowerTaker {
  /** Their seat */
  readonly seat: number;
  /** Where they stand */
  readonly at: TVec;
  /** How many times farther than usual power-ups fly to them from */
  readonly reach: number;
}

/**
 * Power-ups: drops waiting to be picked up, and the timed ones running. Picking one up hands it to
 * the game to apply; the timed ones are tracked here.
 */
export class PowerUps {
  readonly #turn: Turn;
  readonly #pickups: ActorPool<PowerUpPickup>;
  readonly #onCollect: (id: TPowerUpId) => void;
  #buffs: TBuffs = createBuffs();
  #dropped = 0;

  /**
   * Creates the power-up system.
   *
   * @param scene The scene drops are added to
   * @param turn Whose turn it is
   * @param onCollect Called with each power-up picked up, in the turn of whoever did
   */
  constructor(scene: Scene, turn: Turn, onCollect: (id: TPowerUpId) => void) {
    this.#turn = turn;
    this.#pickups = new ActorPool<PowerUpPickup>(scene, () => new PowerUpPickup(scene)).stock(PICKUPS_STOCKED);
    this.#onCollect = onCollect;
  }

  /**
   * The timed power-ups and the seconds each has left.
   *
   * @returns The buffs
   */
  get buffs(): TBuffs {
    return this.#buffs;
  }

  /**
   * How many dropped this round, for the per-round limit.
   *
   * @returns The count
   */
  get dropped(): number {
    return this.#dropped;
  }

  /**
   * Clears drops and timers, for a new run.
   */
  reset(): void {
    this.#pickups.reset();
    this.#buffs = createBuffs();
    this.#dropped = 0;
  }

  /**
   * Starts a new round's allowance of drops.
   */
  newRound(): void {
    this.#dropped = 0;
  }

  /**
   * Drops a power-up.
   *
   * @param id Which one
   * @param position Where
   */
  drop(id: TPowerUpId, position: TVec): void {
    this.#pickups.acquire().drop(id, position);
    this.#dropped++;
  }

  /**
   * Starts or restarts a timed power-up.
   *
   * @param id The power-up
   */
  grant(id: TPowerUpId): void {
    this.#buffs = grant(this.#buffs, id);
  }

  /**
   * Ages drops, pulls them toward the nearest player like coins once they come close, picks up those a
   * player reaches, and runs the timers down.
   *
   * @param takers The players
   * @param seconds The frame time
   */
  update(takers: readonly TPowerTaker[], seconds: number): void {
    const { magnetRadius, magnetSpeed } = SETTINGS.drops;

    this.#buffs = tickBuffs(this.#buffs, seconds);
    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;
      pickup.bob(LIFE - pickup.life);

      const taker = closest(takers, ({ at }) => distance(at, pickup.pos), Infinity)?.item;

      if (taker) {
        const position = magnetStep(pickup.pos, taker.at, magnetRadius * taker.reach, magnetSpeed, seconds);

        pickup.pos.setTo(position.x, position.y);

        if (distance(position, taker.at) <= REACH) {
          this.#turn.as(taker.seat, () => this.#onCollect(pickup.power));

          return false;
        }
      }

      // Blink while about to disappear.
      pickup.graphics.opacity = pickup.life < BLINK && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : 1;

      return pickup.life > 0;
    });
  }
}
