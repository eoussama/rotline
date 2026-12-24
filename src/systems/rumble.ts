import type { TNullable } from "@eoussama/core";
import type { TDevice } from "../input/player-input";

import { isDefined } from "@eoussama/core";

import { touchScreen } from "../input/touch-screen";
import { SETTINGS } from "../settings";



/**
 * Whether the player holds something that can vibrate: a phone that lets pages do so, which iPhones don't,
 * or a gamepad with motors in it.
 *
 * @returns Whether they do
 */
export function canRumble(): boolean {
  return ("vibrate" in navigator && touchScreen()) || isDefined(motor());
}

/**
 * Finds a gamepad's motors.
 *
 * @returns The first gamepad's that has any, or `null`
 */
function motor(): TNullable<GamepadHapticActuator> {
  // Older browsers list gamepads without any.
  const pads = navigator.getGamepads() as readonly TNullable<Partial<Gamepad>>[];

  return pads.find(pad => isDefined(pad?.vibrationActuator))?.vibrationActuator ?? null;
}

/**
 * What the player feels in their hands, on the phone or gamepad they play with: what shakes the screen,
 * at the same strength. A strong one is never cut short by a weaker.
 */
export class Rumble {
  /** Whether the player wants it */
  on = true;
  /** What they play with */
  device: TDevice = "keyboard";
  #strength = 0;
  #until = 0;

  /**
   * Something shook the ground, struck the player or landed by their hand.
   *
   * @param strength How hard, from 0 to 1
   */
  feel(strength: number): void {
    const { least, phone, pad } = SETTINGS.feel.rumble;

    if (strength < least) {
      return;
    }

    this.#play(strength, this.device === "touch" ? phone : pad);
  }

  /**
   * A gun kicked. A phone keeps still for those: shot after shot, it would never stop.
   *
   * @param strength How hard, from 0 to 1
   */
  kick(strength: number): void {
    if (this.device === "gamepad") {
      this.#play(strength, SETTINGS.feel.rumble.kick);
    }
  }

  /**
   * Plays a pulse, unless a stronger one still runs.
   *
   * @param strength How hard, from 0 to 1
   * @param length How long it lasts, in milliseconds, at the least and at full strength
   * @param length.least At the least
   * @param length.most At full strength
   */
  #play(strength: number, { least, most }: { readonly least: number; readonly most: number }): void {
    const now = performance.now();

    if (!this.on || this.device === "keyboard" || (now < this.#until && strength <= this.#strength)) {
      return;
    }

    const force = Math.min(1, strength);
    const duration = Math.round(least + (most - least) * force);

    this.#strength = force;
    this.#until = now + duration;

    if (this.device === "touch") {
      // Phones have but one strength, so how long it lasts tells how hard it hit.
      navigator.vibrate?.(duration);
    }
    else {
      void motor()?.playEffect("dual-rumble", { duration, strongMagnitude: force ** 1.5, weakMagnitude: Math.sqrt(force) * 0.8 }).catch(() => {});
    }
  }
}
