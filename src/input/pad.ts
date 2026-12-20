import type { TNullable } from "@eoussama/core";
import type { Gamepad } from "excalibur";
import type { TVec } from "../core/vec";
import type { TAction } from "./player-input";

import { Axes, Buttons } from "excalibur";

import { ZERO } from "../core/vec";
import { applyDeadzone } from "./stick";



/**
 * The gamepad button for each action.
 */
export const PAD_BUTTONS: Readonly<Record<TAction, Buttons>> = {
  pause: Buttons.Start,
  confirm: Buttons.Face1,
  back: Buttons.Face2,
  reload: Buttons.Face3,
  swap: Buttons.Face4,
  dash: Buttons.Face2,
  melee: Buttons.RightBumper,
  interact: Buttons.Face1,
  grenade: Buttons.LeftBumper,
  plant: Buttons.LeftTrigger,
  nextRound: Buttons.Select,
};

/**
 * What a gamepad says in one frame.
 */
export interface TPadState {
  readonly move: TVec;
  /** The right stick, past its dead zone */
  readonly aim: TVec;
  readonly fire: boolean;
  readonly meleeHeld: boolean;
  readonly using: boolean;
  /** The actions whose buttons were pressed this frame */
  readonly pressed: ReadonlySet<TAction>;
  /** The d-pad's presses, down and right counting up */
  readonly navigate: number;
  readonly adjust: number;
  /** Whether anything on it was touched this frame */
  readonly used: boolean;
}

/**
 * A gamepad that isn't there, or isn't touched.
 */
const IDLE: TPadState = { move: ZERO, aim: ZERO, fire: false, meleeHeld: false, using: false, pressed: new Set(), navigate: 0, adjust: 0, used: false };

/**
 * Reads a gamepad for a frame.
 *
 * @param pad The gamepad, or `null` for none
 * @returns What it says
 */
export function readPad(pad: TNullable<Gamepad>): TPadState {
  if (!pad?.isConnected) {
    return IDLE;
  }

  const pressedNow = (button: Buttons): boolean => pad.wasButtonPressed(button);
  const move = applyDeadzone({ x: pad.getAxes(Axes.LeftStickX), y: pad.getAxes(Axes.LeftStickY) });
  const aim = applyDeadzone({ x: pad.getAxes(Axes.RightStickX), y: pad.getAxes(Axes.RightStickY) });
  const fire = pad.isButtonHeld(Buttons.RightTrigger, 0.3);
  const pressed = new Set((Object.keys(PAD_BUTTONS) as TAction[]).filter(action => pressedNow(PAD_BUTTONS[action])));
  const navigate = (pressedNow(Buttons.DpadDown) ? 1 : 0) - (pressedNow(Buttons.DpadUp) ? 1 : 0);
  const adjust = (pressedNow(Buttons.DpadRight) ? 1 : 0) - (pressedNow(Buttons.DpadLeft) ? 1 : 0);
  const used = move.x !== 0 || move.y !== 0 || aim.x !== 0 || aim.y !== 0 || fire || pressed.size > 0 || navigate !== 0 || adjust !== 0;

  return { move, aim, fire, meleeHeld: pad.isButtonHeld(Buttons.RightBumper), using: pad.isButtonHeld(Buttons.Face1), pressed, navigate, adjust, used };
}
