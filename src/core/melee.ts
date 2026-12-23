import type { TMotor } from "../content/weapons";
import type { TVec } from "./vec";

import { distance, dot, normalize, sub } from "./vec";



/**
 * Checks whether a swing reaches a target: close enough, and inside the arc around the aim.
 *
 * @param origin Where the swing comes from
 * @param aim The direction of the swing
 * @param target The target's position
 * @param reach How far the swing reaches
 * @param arc How wide the swing sweeps, in radians, centered on the aim
 * @returns Whether the target is hit
 */
export function inSwing(origin: TVec, aim: TVec, target: TVec, reach: number, arc: number): boolean {
  const gap = distance(origin, target);

  if (gap > reach) {
    return false;
  }

  // A target overlapping the origin is always hit.
  return gap === 0 || dot(normalize(aim), normalize(sub(target, origin))) >= Math.cos(arc / 2);
}

/**
 * A running motor's state: its fuel, in seconds, and whether it runs.
 */
export interface TMotorState {
  readonly fuel: number;
  readonly running: boolean;
}

/**
 * Runs a melee weapon's motor for a frame: held, it burns fuel until the tank is dry; let go, or
 * dry, it fills up again, and starts only once it has enough to be worth it.
 *
 * @param state The motor
 * @param motor How it runs
 * @param held Whether it's held running
 * @param seconds The frame time
 * @returns The motor after the frame
 */
export function stepMotor(state: TMotorState, motor: TMotor, held: boolean, seconds: number): TMotorState {
  const starts = state.running ? state.fuel > 0 : state.fuel >= motor.fuel * motor.restart;

  if (!held || !starts) {
    return { fuel: Math.min(motor.fuel, state.fuel + motor.refill * seconds), running: false };
  }

  return { fuel: Math.max(0, state.fuel - seconds), running: true };
}
