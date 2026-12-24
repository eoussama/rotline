import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";

import { distance, length, sub } from "../core/vec";



/**
 * How fast a player is moved to where the host has them: the share of the way left after a second is next to
 * nothing, but none of it shows as a jump. Farther off than this many world units, such as after being thrown
 * about, they're simply put there.
 */
const EASE = 12;
const LEAP = 120;

/**
 * Closer than this, in world units, they're where they should be.
 */
const CLOSE = 0.05;

/**
 * Something here can stand in the way that doesn't there, or isn't there anymore. So being farther off than this
 * many world units for this many seconds, they're put there past it.
 */
const STUCK = { off: 24, seconds: 0.6 } as const;

/**
 * Counts closer than this are the same: they cross in fewer digits than they have.
 */
const SLIGHT = 0.001;

/**
 * How many orders are remembered while the host's word on them is out: a few seconds' worth.
 */
const MOST = 400;

/**
 * What an order brought about on the player's own device, before the host had its say.
 */
interface TNote {
  readonly order: number;
  readonly at: TVec;
  readonly counts: readonly number[];
}

/**
 * Keeps a player who moves ahead of the host's word true to it. Their own device plays each order at once, and
 * notes where that left them. The host's word on it comes a moment later: how far that is from the note is what
 * their device owes, whatever they did since, so they never have to go back. It's made up a little each frame.
 *
 * The same goes for whatever they use up, such as rounds and dashes: each is a count, put right by however much
 * the host's differs from the note.
 */
export class Reckoning {
  #notes: TNote[] = [];
  #owed: TVec = { x: 0, y: 0 };

  /**
   * The newest order the host had its say on.
   */
  #heard = -1;

  /**
   * For how many seconds they've been stuck away from where the host has them.
   */
  #stuck = 0;

  /**
   * How far the player is from where the host has them.
   *
   * @returns The way there
   */
  get owed(): TVec {
    return this.#owed;
  }

  /**
   * How many orders wait for the host's word.
   *
   * @returns The count
   */
  get waiting(): number {
    return this.#notes.length;
  }

  /**
   * Remembers what an order brought about.
   *
   * @param order The order's number
   * @param at Where it left the player
   * @param counts What it left them of each thing they use up
   */
  note(order: number, at: TVec, counts: readonly number[]): void {
    this.#notes.push({ order, at: { x: at.x, y: at.y }, counts });

    if (this.#notes.length > MOST) {
      this.#notes.shift();
    }
  }

  /**
   * Hears where an order left the player on the host.
   *
   * @param order The newest order the host played
   * @param at Where that left them
   * @param counts What it left them of each thing they use up, or `null` when what they carry isn't the same there
   * @returns How much each count is off by now, or `null` when there's nothing to go by
   */
  hear(order: number, at: TVec, counts: TNullable<readonly number[]>): TNullable<readonly number[]> {
    // One that comes late tells of what's long been put right.
    if (order < this.#heard) {
      return null;
    }

    const note = this.#notes.find(found => found.order === order);

    this.#heard = order;
    this.#notes = this.#notes.filter(found => found.order >= order);

    if (!note) {
      return null;
    }

    this.#owed = sub(at, note.at);

    if (!counts || counts.length !== note.counts.length) {
      return null;
    }

    // Two that never run out are no different, though taking one from the other isn't nothing.
    const off = counts.map((count, index) => {
      const by = count === note.counts[index] ? 0 : count - (note.counts[index] ?? count);

      return Math.abs(by) < SLIGHT ? 0 : by;
    });

    // What's put right now holds for everything they did since.
    this.#notes = this.#notes.map(found => ({ ...found, counts: found.counts.map((count, index) => count + (off[index] ?? 0)) }));

    return off;
  }

  /**
   * Gets how far to move the player this frame, toward where the host has them.
   *
   * @param seconds The frame time
   * @returns The way, and whether to put them there at once, past anything between
   */
  ease(seconds: number): { readonly by: TVec; readonly leaps: boolean } {
    const far = length(this.#owed);

    this.#stuck = far > STUCK.off ? this.#stuck + seconds : 0;

    if (far < CLOSE) {
      return { by: { x: 0, y: 0 }, leaps: false };
    }

    if (far > LEAP || this.#stuck > STUCK.seconds) {
      this.#stuck = 0;

      return { by: this.#owed, leaps: true };
    }

    const share = 1 - Math.exp(-EASE * seconds);

    return { by: { x: this.#owed.x * share, y: this.#owed.y * share }, leaps: false };
  }

  /**
   * Takes note that the player was moved toward where the host has them, which might be less than asked for, as
   * with a wall between.
   *
   * @param from Where they were
   * @param to Where they are
   */
  moved(from: TVec, to: TVec): void {
    const by = sub(to, from);

    if (distance(from, to) === 0) {
      return;
    }

    this.#owed = sub(this.#owed, by);
    this.#notes = this.#notes.map(note => ({ ...note, at: { x: note.at.x + by.x, y: note.at.y + by.y } }));
  }

  /**
   * Forgets what the player used up, such as when they get something new, so the host's word on what they did
   * before that doesn't count against it.
   */
  forget(): void {
    this.#notes = this.#notes.map(note => ({ ...note, counts: [] }));
  }

  /**
   * Starts over, such as for a new run.
   */
  reset(): void {
    this.#notes = [];
    this.#owed = { x: 0, y: 0 };
    this.#heard = -1;
    this.#stuck = 0;
  }
}
