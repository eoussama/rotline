import type { Engine } from "excalibur";
import type { TControl } from "./intent";

import { Keys, vec, Vector } from "excalibur";

import { Resources } from "../../resources";
import { Character } from "./character";
import { DIRECTION_STEP } from "./direction";
import { readIntent } from "./intent";



/**
 * Walking speed in pixels per second: 2 pixels a frame at 60 frames a second.
 */
const SPEED = 120;

/**
 * The key bound to each control.
 */
const KEYS: Readonly<Record<TControl, Keys>> = {
  up: Keys.Up,
  down: Keys.Down,
  left: Keys.Left,
  right: Keys.Right,
  attack: Keys.Space,
};

/**
 * The character the player controls.
 */
export class Player extends Character {
  /**
   * Creates the player with the hero's sprite sheet.
   */
  constructor() {
    super(Resources.hero);
  }

  /**
   * Moves the player from the keys held this frame.
   *
   * @param engine The engine object
   */
  override onPreUpdate(engine: Engine): void {
    const { keyboard } = engine.input;
    const intent = readIntent(control => keyboard.isHeld(KEYS[control]));

    if (intent.action === "move") {
      const step = DIRECTION_STEP[intent.direction];

      this.vel = vec(step.x * SPEED, step.y * SPEED);
      this.direction = intent.direction;
      this.state = "move";

      return;
    }

    this.vel = Vector.Zero;
    this.state = "idle";

    if (intent.action === "attack") {
      // Attacks are not implemented yet; this stands in for one.
      // eslint-disable-next-line no-console
      console.log("Attack");
    }
  }
}
