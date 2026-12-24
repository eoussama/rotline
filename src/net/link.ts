/**
 * What a connection tells whoever holds it.
 */
export interface TLinkEars {
  /** Bytes came, on the quick way, where some never come and others come late, or on the sure one, where all come in turn */
  readonly quick: (bytes: Uint8Array) => void;
  readonly sure: (bytes: Uint8Array) => void;
  /** It's gone for good */
  readonly closed: () => void;
}

/**
 * A connection to one other player, whatever it runs over. Everything about playing together goes through these,
 * so what they run over can change without the rest knowing.
 */
export interface TLink {
  /** Says who listens, and hands them whatever came before */
  readonly listen: (ears: TLinkEars) => void;
  /** Sends bytes the quick way: at most about 1,100 at once, which may never come */
  readonly quick: (bytes: Uint8Array<ArrayBuffer>) => void;
  /** Sends bytes the sure way: they come, whole and in turn */
  readonly sure: (bytes: Uint8Array<ArrayBuffer>) => void;
  /** Bytes still waiting to be sent the sure way, of which too many mean it can't keep up */
  readonly waiting: number;
  readonly close: () => void;
}

/**
 * How bad a pretend network is: how long a message takes, in milliseconds, how much that varies, and the share
 * that never come.
 */
export interface TNetWeather {
  readonly delay: number;
  readonly jitter: number;
  readonly loss: number;
}

/**
 * Bytes on hold until someone listens.
 */
interface THeld {
  readonly way: "quick" | "sure";
  readonly bytes: Uint8Array;
}

/**
 * One end of a pretend connection.
 */
class LoopbackEnd implements TLink {
  readonly #weather: TNetWeather;
  readonly #random: () => number;
  #other: LoopbackEnd | null = null;
  #ears: TLinkEars | null = null;
  #held: THeld[] = [];
  #last = 0;
  #open = true;

  /**
   * Makes an end that isn't connected yet.
   *
   * @param weather How bad the network is
   * @param random Rolls the dice for it
   */
  constructor(weather: TNetWeather, random: () => number) {
    this.#weather = weather;
    this.#random = random;
  }

  readonly waiting = 0;

  /**
   * Connects it to the other end.
   *
   * @param other The other end
   */
  join(other: LoopbackEnd): void {
    this.#other = other;
  }

  /**
   * Says who listens.
   *
   * @param ears Who
   */
  listen(ears: TLinkEars): void {
    this.#ears = ears;
    this.#held.splice(0).forEach(({ way, bytes }) => ears[way](bytes));
  }

  /**
   * Hands bytes that came to whoever listens, or keeps them until someone does.
   *
   * @param way Which way they came
   * @param bytes The bytes
   */
  come(way: "quick" | "sure", bytes: Uint8Array): void {
    if (!this.#open) {
      return;
    }

    if (this.#ears) {
      this.#ears[way](bytes);
    }
    else {
      this.#held.push({ way, bytes });
    }
  }

  /**
   * Sends bytes the quick way.
   *
   * @param bytes The bytes
   */
  quick(bytes: Uint8Array): void {
    const { delay, jitter, loss } = this.#weather;

    if (this.#open && this.#random() >= loss) {
      setTimeout(() => this.#other?.come("quick", bytes), delay + this.#random() * jitter);
    }
  }

  /**
   * Sends bytes the sure way: one lost is sent again, holding up those after it.
   *
   * @param bytes The bytes
   */
  sure(bytes: Uint8Array): void {
    const { delay, jitter, loss } = this.#weather;
    const again = this.#random() < loss ? delay * 2 : 0;
    const due = Math.max(this.#last, performance.now() + delay + this.#random() * jitter + again);

    if (this.#open) {
      this.#last = due;
      setTimeout(() => this.#other?.come("sure", bytes), Math.max(0, due - performance.now()));
    }
  }

  /**
   * Closes both ends.
   */
  close(): void {
    if (this.#open) {
      this.#open = false;
      this.#other?.close();
      this.#ears?.closed();
    }
  }
}

/**
 * Makes a pretend connection within one page, to try playing together without a network, or with a bad one.
 *
 * @param weather How bad it is
 * @param random Rolls the dice for it
 * @returns Its two ends
 */
export function loopback(weather: TNetWeather = { delay: 0, jitter: 0, loss: 0 }, random: () => number = Math.random): readonly [TLink, TLink] {
  const ends = [new LoopbackEnd(weather, random), new LoopbackEnd(weather, random)] as const;

  ends[0].join(ends[1]);
  ends[1].join(ends[0]);

  return ends;
}
