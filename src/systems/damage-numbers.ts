import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TDamageNumber } from "../core/feel";
import type { TVec } from "../core/vec";

import { Actor, Color, Font, FontUnit, Text, TextAlign, vec } from "excalibur";

import { shownDamage, stackDamage } from "../core/feel";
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
  shadow: { blur: 2, offset: vec(0, 1), color: Color.Black },
});

/**
 * A number floating over a zombie it hurt.
 */
class FloatingNumber extends Actor {
  readonly text = new Text({ text: "", font: FONT, color: HIT_COLOR });
  number: TDamageNumber = { amount: 0, age: 0 };
  /** The zombie it counts hits on, which keeps adding to it while hits come quickly */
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

  /**
   * Creates the damage numbers.
   *
   * @param scene The scene numbers are added to
   */
  constructor(scene: Scene) {
    this.#numbers = new ActorPool<FloatingNumber>(scene, () => new FloatingNumber());
  }

  /**
   * Shows a hit.
   *
   * @param owner What was hit, so quick hits on it add up
   * @param position Where to show it
   * @param amount The damage
   * @param killed Whether the hit killed
   */
  show(owner: object, position: TVec, amount: number, killed: boolean): void {
    const { stackWindow, damageScale, maxNumbers } = SETTINGS.feel;
    const current = this.#numbers.active.find(found => found.owner === owner && found.number.age < stackWindow);
    const floating = current ?? this.#numbers.acquireWithin(maxNumbers);

    floating.number = stackDamage(current?.number ?? null, amount, stackWindow);
    floating.owner = owner;
    floating.pos.setTo(position.x, position.y);
    floating.text.text = String(shownDamage(floating.number.amount, damageScale));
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
      floating.number = { ...floating.number, age: floating.number.age + seconds };
      floating.pos.y -= RISE_SPEED * seconds;
      floating.graphics.opacity = Math.max(0, 1 - floating.number.age / life);

      return floating.number.age < life;
    });
  }

  /**
   * Clears every number.
   */
  reset(): void {
    this.#numbers.reset();
  }
}
