import type { TNullable } from "@eoussama/core";



/**
 * How many notes are kept while the host's word on them is out: a few seconds' worth.
 */
const MOST = 400;

/**
 * What a guest's own device noted of what each of its player's orders brought about, before the host had its say.
 */
export class Notes<T extends { readonly order: number }> {
  #kept: T[] = [];

  /**
   * The newest order the host had its say on.
   */
  #heard = -1;

  /**
   * How many orders wait for the host's word.
   *
   * @returns The count
   */
  get waiting(): number {
    return this.#kept.length;
  }

  /**
   * Notes what an order brought about.
   *
   * @param note The note
   */
  add(note: T): void {
    this.#kept.push(note);

    if (this.#kept.length > MOST) {
      this.#kept.shift();
    }
  }

  /**
   * Whether the host's word on an order comes too late: it tells of what's long been put right.
   *
   * @param order The order's number
   * @returns Whether it does
   */
  late(order: number): boolean {
    return order < this.#heard;
  }

  /**
   * Finds the note on the newest order the host played, and forgets those before it.
   *
   * @param order The order's number
   * @returns The note, or `null` with none
   */
  hear(order: number): TNullable<T> {
    this.#heard = order;
    this.#kept = this.#kept.filter(note => note.order >= order);

    return this.#kept.find(note => note.order === order) ?? null;
  }

  /**
   * Changes every note kept, for what's put right now to hold for everything done since.
   *
   * @param change Changes one
   */
  change(change: (note: T) => T): void {
    this.#kept = this.#kept.map(change);
  }

  /**
   * Forgets them all.
   */
  clear(): void {
    this.#kept = [];
  }
}
