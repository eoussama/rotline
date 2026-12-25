import type { TNullable } from "@eoussama/core";
import type { TCarPose, TMotion } from "../core/driving";

import { offBy, partOf, shifted } from "../core/driving";
import { add, length, sub, ZERO } from "../core/vec";
import { Notes } from "./notes";



/**
 * How fast a car is moved to where the host has it: the share of the way left after a second is next to nothing,
 * but none of it shows as a jump. Farther off than this many world units, it's simply put there.
 */
const EASE = 12;
const LEAP = 240;

/**
 * How an order left a car on the device of whoever gave it, before the host had its say.
 */
interface TNote {
  readonly order: number;
  readonly motion: TMotion;
}

/**
 * Nothing off at all.
 */
const NONE: TCarPose = { at: ZERO, heading: 0 };

/**
 * Changes how fast a car goes and turns.
 *
 * @param motion How it moves
 * @param from How another goes and turns
 * @param to How that one should have
 * @returns How it moves with the difference made up
 */
function paced(motion: TMotion, from: TMotion, to: TMotion): TMotion {
  return { ...motion, velocity: add(motion.velocity, sub(to.velocity, from.velocity)), spin: motion.spin + to.spin - from.spin, fuel: Math.max(0, Math.min(1, motion.fuel + to.fuel - from.fuel)) };
}

/**
 * Keeps a car that a player's own device moves ahead of the host's word true to it, as `Reckoning` does with someone on
 * foot: the one they drive, and any they run into. Their device has it go at once, and notes how each order left it. The host's word on an order comes a moment
 * later, and how far that is from the note is made up on the car as it goes now: how fast it goes and turns at once, or
 * it would only drift off again, and where it is and the way it points a little each frame.
 */
export class CarReckoning {
  readonly #notes = new Notes<TNote>();
  #owed: TCarPose = NONE;

  /**
   * How far the car is from where the host has it.
   *
   * @returns The way there
   */
  get owed(): TCarPose {
    return this.#owed;
  }

  /**
   * Remembers how an order left the car.
   *
   * @param order The order's number
   * @param motion How it moves after it
   */
  note(order: number, motion: TMotion): void {
    this.#notes.add({ order, motion });
  }

  /**
   * Hears how an order left the car on the host.
   *
   * @param order The newest order the host played
   * @param motion How it moved after it there
   * @param now How it moves here by now
   * @returns How it moves here with its pace put right, or `null` when there's nothing to go by, as with an order
   * from before it went ahead here
   */
  hear(order: number, motion: TMotion, now: TMotion): TNullable<TMotion> {
    if (this.#notes.late(order)) {
      return null;
    }

    const note = this.#notes.hear(order);

    if (!note) {
      this.#owed = NONE;

      return null;
    }

    this.#owed = offBy(note.motion, motion);
    this.#notes.change(found => ({ ...found, motion: paced(found.motion, note.motion, motion) }));

    return paced(now, note.motion, motion);
  }

  /**
   * Moves the car toward where the host has it for a frame.
   *
   * @param now How it moves
   * @param seconds The frame time
   * @returns How it moves then
   */
  ease(now: TMotion, seconds: number): TMotion {
    const share = length(this.#owed.at) > LEAP ? 1 : 1 - Math.exp(-EASE * seconds);
    const by = partOf(this.#owed, share);

    this.#owed = partOf(this.#owed, 1 - share);
    this.#notes.change(note => ({ ...note, motion: shifted(note.motion, by) }));

    return shifted(now, by);
  }
}
