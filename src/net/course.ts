import type { TNullable } from "@eoussama/core";
import type { TCarPose, TMotion } from "../core/driving";

import { offBy, shifted } from "../core/driving";
import { add, length, scale, sub, ZERO } from "../core/vec";



/**
 * How fast a car is moved to where the host has it: the share of the way left after a second is next to nothing,
 * but none of it shows as a jump. Farther off than this many world units, it's simply put there.
 */
const EASE = 12;
const LEAP = 240;

/**
 * How many orders are remembered while the host's word on them is out: a few seconds' worth.
 */
const MOST = 400;

/**
 * What an order had the car its driver steers do on their own device, before the host had its say.
 */
interface TNote {
  readonly order: number;
  /** The car's map object */
  readonly car: number;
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
  return { ...motion, velocity: add(motion.velocity, sub(to.velocity, from.velocity)), spin: motion.spin + to.spin - from.spin };
}

/**
 * Keeps a car whose driver steers it ahead of the host's word true to it, as `Reckoning` does with someone on foot.
 * Their own device drives it at once, and notes how each order left it. The host's word on an order comes a moment
 * later, and how far that is from the note is made up on the car as it goes now: how fast it goes and turns at once, or
 * it would only drift off again, and where it is and the way it points a little each frame.
 */
export class CarReckoning {
  #notes: TNote[] = [];
  #owed: TCarPose = NONE;

  /**
   * The newest order the host had its say on.
   */
  #heard = -1;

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
   * @param car The car's map object
   * @param motion How it moves after it
   */
  note(order: number, car: number, motion: TMotion): void {
    this.#notes.push({ order, car, motion });

    if (this.#notes.length > MOST) {
      this.#notes.shift();
    }
  }

  /**
   * Hears how an order left the car on the host.
   *
   * @param order The newest order the host played
   * @param car The car they drove with it there
   * @param motion How that moved after it
   * @param now How the car moves here by now
   * @returns How it moves here with its pace put right, or `null` when there's nothing to go by, as with an order
   * from before they were at its wheel here
   */
  hear(order: number, car: number, motion: TMotion, now: TMotion): TNullable<TMotion> {
    // One that comes late tells of what's long been put right.
    if (order < this.#heard) {
      return null;
    }

    const note = this.#notes.find(found => found.order === order);

    this.#heard = order;
    this.#notes = this.#notes.filter(found => found.order >= order);

    if (note?.car !== car) {
      this.#owed = NONE;

      return null;
    }

    this.#owed = offBy(note.motion, motion);
    // What's put right now holds for all it did since.
    this.#notes = this.#notes.map(found => ({ ...found, motion: paced(found.motion, note.motion, motion) }));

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
    const { at, heading } = this.#owed;
    const share = length(at) > LEAP ? 1 : 1 - Math.exp(-EASE * seconds);
    const by = { at: scale(at, share), heading: heading * share };

    this.#owed = { at: sub(at, by.at), heading: heading - by.heading };
    this.#notes = this.#notes.map(note => ({ ...note, motion: shifted(note.motion, by) }));

    return shifted(now, by);
  }

  /**
   * Forgets all of it, once they're not at the wheel anymore.
   */
  forget(): void {
    this.#notes = [];
    this.#owed = NONE;
  }
}
