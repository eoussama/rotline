import type { Scene } from "excalibur";
import type { TPowerUpId } from "../content/power-ups";
import type { TBuffs } from "../core/power-ups";
import type { TVec } from "../core/vec";

import { Actor, Circle, Color, Font, GraphicsGroup, Text, TextAlign, vec } from "excalibur";

import { POWER_UPS } from "../content/power-ups";
import { createBuffs, grant, tickBuffs } from "../core/power-ups";
import { distance } from "../core/vec";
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
 * The letter on each power-up.
 */
const LETTERS: Readonly<Record<TPowerUpId, string>> = { doublePoints: "2x", instakill: "K", maxAmmo: "A", nuke: "N" };

/**
 * A power-up waiting on the ground: a glowing disc with its letter.
 */
class PowerUpPickup extends Actor {
  power: TPowerUpId = "maxAmmo";
  life = 0;
  readonly #looks = new Map<TPowerUpId, GraphicsGroup>();

  /**
   * Drops the power-up.
   *
   * @param id Which one
   * @param position Where
   */
  drop(id: TPowerUpId, position: TVec): void {
    this.power = id;
    this.life = LIFE;
    this.pos.setTo(position.x, position.y);
    this.z = PICKUP_DEPTH;
    this.graphics.use(this.#look(id));
    this.graphics.opacity = 1;
  }

  /**
   * Gets a power-up's look, made once.
   *
   * @param id The power-up
   * @returns The graphic
   */
  #look(id: TPowerUpId): GraphicsGroup {
    let look = this.#looks.get(id);

    if (!look) {
      const color = Color.fromHex(POWER_UPS[id].color);

      look = new GraphicsGroup({
        members: [
          { graphic: new Circle({ radius: 11, color: color.clone().lighten(0.2), strokeColor: Color.fromHex("#1a1410"), lineWidth: 2 }), offset: vec(0, 0) },
          { graphic: new Text({ text: LETTERS[id], color: Color.fromHex("#1a1410"), font: new Font({ size: 10, bold: true, textAlign: TextAlign.Center, quality: 4 }) }), offset: vec(11, 15) },
        ],
      });
      this.#looks.set(id, look);
    }

    return look;
  }
}

/**
 * Power-ups: drops waiting to be picked up, and the timed ones running. Picking one up hands it to
 * the game to apply; the timed ones are tracked here.
 */
export class PowerUps {
  readonly #pickups: ActorPool<PowerUpPickup>;
  readonly #onCollect: (id: TPowerUpId) => void;
  #buffs: TBuffs = createBuffs();
  #dropped = 0;

  /**
   * Creates the power-up system.
   *
   * @param scene The scene drops are added to
   * @param onCollect Called with each power-up picked up
   */
  constructor(scene: Scene, onCollect: (id: TPowerUpId) => void) {
    this.#pickups = new ActorPool<PowerUpPickup>(scene, () => new PowerUpPickup());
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
   * Ages drops, picks up those the player reaches, and runs the timers down.
   *
   * @param player Where the player stands
   * @param seconds The frame time
   */
  update(player: TVec, seconds: number): void {
    this.#buffs = tickBuffs(this.#buffs, seconds);
    this.#pickups.sweep((pickup) => {
      pickup.life -= seconds;

      if (distance(pickup.pos, player) <= REACH) {
        this.#onCollect(pickup.power);

        return false;
      }

      // Blink while about to disappear.
      pickup.graphics.opacity = pickup.life < BLINK && Math.floor(pickup.life * 6) % 2 === 0 ? 0.3 : 1;

      return pickup.life > 0;
    });
  }
}
