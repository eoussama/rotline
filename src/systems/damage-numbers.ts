import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { Actor, Color, Font, FontUnit, Text, TextAlign, vec } from "excalibur";

import { shownDamage } from "../core/feel";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Numbers float above everything in the world, under the HUD.
 */
const NUMBER_DEPTH = 9.5;

/**
 * How fast numbers rise, in world units per second.
 */
const RISE_SPEED = 34;

/**
 * Colors: a hit, and the hit that kills.
 */
const HIT_COLOR = Color.fromHex("#f3efe2");
const KILL_COLOR = Color.fromHex("#ffb347");

/**
 * The font numbers share; their colors are set per number.
 */
const FONT = new Font({
  family: "system-ui, sans-serif",
  size: 11,
  unit: FontUnit.Px,
  bold: true,
  textAlign: TextAlign.Center,
  // A hard shadow: blurring it would cost a soft draw for every new number shown.
  shadow: { blur: 0, offset: vec(1, 1), color: Color.Black },
});

/**
 * A number floating over a zombie it hurt.
 */
class FloatingNumber extends Actor {
  readonly text = new Text({ text: "", font: FONT, color: HIT_COLOR });
  /** The damage it shows, in game units */
  amount = 0;
  /** Seconds since the last hit it counts */
  age = 0;
  /** The zombie it counts hits on */
  owner: TNullable<object> = null;

  /**
   * Creates a number.
   */
  constructor() {
    super({ z: NUMBER_DEPTH });
    this.graphics.use(this.text);
  }
}

/**
 * Numbers that float up from zombies as they are hit, showing the damage dealt. Quick hits on the
 * same zombie add into one number.
 */
export class DamageNumbers {
  readonly #numbers: ActorPool<FloatingNumber>;
  /** The number each zombie is adding hits into */
  readonly #byOwner = new Map<object, FloatingNumber>();

  /**
   * Creates the damage numbers.
   *
   * @param scene The scene numbers are added to
   */
  constructor(scene: Scene) {
    this.#numbers = new ActorPool<FloatingNumber>(scene, () => new FloatingNumber());
  }

  /**
   * Shows a hit. Hits soon after the last one on the same zombie add into its number.
   *
   * @param owner What was hit
   * @param position Where to show it
   * @param amount The damage
   * @param killed Whether the hit killed
   */
  show(owner: object, position: TVec, amount: number, killed: boolean): void {
    const { stackWindow, damageScale, maxNumbers } = SETTINGS.feel;
    const current = this.#byOwner.get(owner);
    const stacking = isDefined(current) && current.age < stackWindow;
    const floating = stacking ? current : this.#numbers.acquireWithin(maxNumbers);

    // A reused number may still be counting for another zombie.
    if (isDefined(floating.owner) && floating.owner !== owner) {
      this.#byOwner.delete(floating.owner);
    }

    floating.amount = stacking ? floating.amount + amount : amount;
    floating.age = 0;
    floating.owner = owner;
    this.#byOwner.set(owner, floating);
    floating.pos.setTo(position.x, position.y);
    floating.text.text = String(shownDamage(floating.amount, damageScale));
    floating.text.color = killed ? KILL_COLOR : HIT_COLOR;
    floating.graphics.opacity = 1;
  }

  /**
   * Floats the numbers up and fades them out.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    const life = SETTINGS.feel.numberSeconds;

    this.#numbers.sweep((floating) => {
      floating.age += seconds;
      floating.pos.y -= RISE_SPEED * seconds;
      floating.graphics.opacity = Math.max(0, 1 - floating.age / life);

      if (floating.age < life) {
        return true;
      }

      this.#forget(floating);

      return false;
    });
  }

  /**
   * Clears every number.
   */
  reset(): void {
    this.#numbers.reset();
    this.#byOwner.clear();

    for (const floating of this.#numbers.all) {
      floating.owner = null;
    }
  }

  /**
   * Stops a number counting hits for its zombie.
   *
   * @param floating The number
   */
  #forget(floating: FloatingNumber): void {
    if (isDefined(floating.owner) && this.#byOwner.get(floating.owner) === floating) {
      this.#byOwner.delete(floating.owner);
    }

    floating.owner = null;
  }
}
