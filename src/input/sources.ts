import type { TNullable } from "@eoussama/core";
import type { Engine } from "excalibur";
import type { TVec } from "../core/vec";
import type { TAction, TFrameInput } from "./player-input";

import { normalize, ZERO } from "../core/vec";
import { readPad } from "./pad";



/**
 * Where a player's controls come from: the keyboard, mouse and touch, a gamepad of their own, or
 * a script.
 */
export interface TInputSource {
  /**
   * Reads this frame's input.
   *
   * @param origin The player's position, which aim is measured from
   * @param targets The zombie positions, for aim assist
   * @returns The input
   */
  read: (origin: TVec, targets: Iterable<TVec>) => TFrameInput;
}

/**
 * A frame with nothing pressed or held.
 */
export const IDLE: TFrameInput = { move: ZERO, aim: ZERO, target: null, fire: false, meleeHeld: false, using: false, pressed: new Set(), pick: null, navigate: 0, adjust: 0, zombieStep: 0, zoom: 0, device: "gamepad" };

/**
 * A gamepad of a player's own, by its slot, such as a second player's.
 */
export class PadInput implements TInputSource {
  readonly #engine: Engine;
  readonly #index: number;

  /**
   * Reads a gamepad.
   *
   * @param engine The engine object
   * @param index Its slot
   */
  constructor(engine: Engine, index: number) {
    this.#engine = engine;
    this.#index = index;
  }

  /**
   * Reads this frame's input from the gamepad.
   *
   * @returns The input
   */
  read(): TFrameInput {
    const pad = readPad(this.#engine.input.gamepads.at(this.#index));

    return { ...IDLE, move: pad.move, aim: normalize(pad.aim), fire: pad.fire, meleeHeld: pad.meleeHeld, using: pad.using, pressed: pad.pressed, navigate: pad.navigate, adjust: pad.adjust };
  }
}

/**
 * Controls set by a script rather than a person, such as a test driving a second player.
 */
export class ScriptedInput implements TInputSource {
  /** What's held, until changed */
  held: Partial<Pick<TFrameInput, "move" | "aim" | "fire" | "meleeHeld" | "using">> = {};
  /** What's pressed, for the next frame only */
  readonly presses = new Set<TAction>();

  /**
   * Reads what the script set.
   *
   * @returns The input
   */
  read(): TFrameInput {
    const pressed = new Set(this.presses);

    this.presses.clear();

    return { ...IDLE, ...this.held, pressed };
  }
}

/**
 * Picks the gamepad slot a player's own controls read, if any.
 *
 * @param players How many play
 * @returns The slot, or `null` when another player holds the only gamepad
 */
export function leadPad(players: number): TNullable<number> {
  return players > 1 ? null : 0;
}
