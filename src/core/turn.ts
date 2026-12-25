/**
 * The most players one run holds.
 */
export const MOST_SEATS = 4;

/**
 * How long a device that follows another's game goes by what it foresaw without a word of it from that one, in seconds,
 * such as something a car sent flying: by then that never came about there.
 */
export const UNHEARD = 1.5;

/**
 * Whose doing whatever happens now is. A run has a seat for each player, and what they share, such as the
 * horde and the props lying about, asks here who's using it. With one player it's always their turn.
 *
 * It also knows who has the say. When friends play over a network, one of their devices runs the game and the
 * others follow it: they show what it tells them, and only play their own player's orders ahead of its word, so
 * nobody waits to see themselves move.
 */
export class Turn {
  /** The seat whose turn it is, from 0 */
  seat = 0;
  /** The seat of whoever plays on this device, whose screen it is */
  here = 0;
  /** Whether another device runs the game, and this one shows what it's told */
  follows = false;
  /**
   * How long ago each seat's player saw what they're acting on, in milliseconds, for the hits of those far
   * away to land where they aimed. None of them is behind when everyone plays on this device.
   */
  readonly lags: number[] = [];
  /** Whether what happens now is a player's own order, which their own device plays by itself */
  #foretold = false;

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
   * Whether what happens now follows from a player's own order alone, so their own device shows it at once
   * without being told.
   *
   * @returns Whether it does
   */
  get foretold(): boolean {
    return this.#foretold;
  }

  /**
   * How long ago whoever's turn it is saw what they're acting on.
   *
   * @returns How long, in milliseconds
   */
  get lag(): number {
    return this.lags[this.seat] ?? 0;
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

    if (seat === was) {
      return act();
    }

    this.seat = seat;

    try {
      // What one player's order does to another is news to that one.
      return this.#told(false, act);
    }
    finally {
      this.seat = was;
    }
  }

  /**
   * Does what follows from a player's own order alone, which their device plays ahead of whoever runs the game.
   *
   * @param act What's done
   * @param foretold Whether it does, for something that carries on from an order given earlier
   * @returns What it came to
   */
  foretell<T>(act: () => T, foretold = true): T {
    return this.#told(foretold, act);
  }

  /**
   * Does what only whoever runs the game has a say in, such as who dies and what's picked up. A device that
   * follows another's game leaves it be: it's told what came of it.
   *
   * @param act What's done
   */
  decide(act: () => void): void {
    if (!this.follows) {
      this.#told(false, act);
    }
  }

  /**
   * Does something with what happens counted as foretold or not, then puts that back as it was.
   *
   * @param foretold Whether it is
   * @param act What's done
   * @returns What it came to
   */
  #told<T>(foretold: boolean, act: () => T): T {
    const was = this.#foretold;

    this.#foretold = foretold;

    try {
      return act();
    }
    finally {
      this.#foretold = was;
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
