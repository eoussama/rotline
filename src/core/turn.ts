/**
 * The most players one run holds.
 */
export const MOST_SEATS = 4;

/**
 * Whose doing whatever happens now is. A run has a seat for each player, and what they share, such as the
 * horde and the props lying about, asks here who's using it. With one player it's always their turn.
 */
export class Turn {
  /** The seat whose turn it is, from 0 */
  seat = 0;
  /** The seat of whoever plays on this device, whose screen it is */
  here = 0;

  /**
   * Whether it's the turn of whoever plays on this device, who alone is shown what only concerns them, such
   * as where the thing in their hands would go.
   *
   * @returns Whether it is
   */
  get mine(): boolean {
    return this.seat === this.here;
  }

  /**
   * Does something as another seat's doing, then hands the turn back to whoever had it.
   *
   * @param seat Whose doing it is
   * @param act What's done
   * @returns What it came to
   */
  as<T>(seat: number, act: () => T): T {
    const was = this.seat;

    this.seat = seat;

    try {
      return act();
    }
    finally {
      this.seat = was;
    }
  }
}

/**
 * Something every player has their own of, such as what's in their hands: it's read and changed for whoever's
 * turn it is.
 */
export class PerSeat<T> {
  readonly #turn: Turn;
  readonly #make: (seat: number) => T;
  readonly #each: T[] = [];

  /**
   * Starts with nothing made: each seat's is as it's first asked for.
   *
   * @param turn Whose turn it is
   * @param make Makes a seat's own
   */
  constructor(turn: Turn, make: (seat: number) => T) {
    this.#turn = turn;
    this.#make = make;
  }

  /**
   * What's theirs, whoever's turn it is.
   *
   * @returns It
   */
  get now(): T {
    return this.of(this.#turn.seat);
  }

  /**
   * Changes what's theirs, whoever's turn it is.
   *
   * @param value What it is from now on
   */
  set now(value: T) {
    this.#each[this.#turn.seat] = value;
  }

  /**
   * Gets what's a seat's own.
   *
   * @param seat The seat
   * @returns It
   */
  of(seat: number): T {
    const { [seat]: own } = this.#each;

    return own === undefined ? this.#each[seat] = this.#make(seat) : own;
  }

  /**
   * Lists every seat's, of those that have one.
   *
   * @returns Each, in the order of the seats
   */
  get all(): readonly T[] {
    // A seat never asked for is a hole in the list, which this passes over.
    return Object.values(this.#each);
  }

  /**
   * Forgets every seat's, so each starts over as it's next asked for.
   */
  reset(): void {
    this.#each.length = 0;
  }
}
