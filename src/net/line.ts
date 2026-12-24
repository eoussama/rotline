import type { TLink } from "./link";

import { Reader } from "./bytes";
import { parcel, Unpacker } from "./parcels";



/**
 * What a message's first byte says it's about: the first ones go the quick way and may be lost, the rest
 * the sure way.
 */
export const TALKS = { orders: 1, snapshot: 2, ping: 3, pong: 4, talk: 16, ready: 17, lobby: 18, spares: 19 } as const;

/**
 * A connection to one other player, as the rest of the game uses it: messages of any size that each know
 * what they're about. One that sends what makes no sense is hung up on.
 */
export class Line {
  readonly #link: TLink;
  readonly #ears = new Map<number, (reader: Reader, bytes: Uint8Array) => void>();
  readonly #unpacker: Unpacker;
  readonly #closed = new Set<() => void>();
  #open = true;
  #heard = performance.now();

  /**
   * Takes over a connection.
   *
   * @param link The connection
   * @param most The most bytes one message of theirs may come to
   */
  constructor(link: TLink, most: number) {
    this.#link = link;
    this.#unpacker = new Unpacker(most);

    link.listen({
      quick: bytes => this.#hear(() => bytes),
      sure: bytes => this.#hear(() => this.#unpacker.add(bytes)),
      closed: () => this.#shut(),
    });
  }

  /**
   * Whether the other end is still there.
   *
   * @returns Whether it is
   */
  get open(): boolean {
    return this.#open;
  }

  /**
   * How many bytes still wait to be sent.
   *
   * @returns How many
   */
  get waiting(): number {
    return this.#link.waiting;
  }

  /**
   * How long ago anything last came.
   *
   * @returns How long, in milliseconds
   */
  get silence(): number {
    return performance.now() - this.#heard;
  }

  /**
   * Passes on what came, and hangs up on whoever sends nonsense.
   *
   * @param whole Gives the message, once all of it is there
   */
  #hear(whole: () => Uint8Array | null): void {
    if (!this.#open) {
      return;
    }

    this.#heard = performance.now();

    try {
      const bytes = whole();
      const reader = bytes && new Reader(bytes);

      if (bytes && reader) {
        this.#ears.get(reader.u8())?.(reader, bytes);
      }
    }
    catch (error) {
      console.warn("Hung up on a player whose message made no sense.", error);
      this.close();
    }
  }

  /**
   * Listens to one kind of message, in place of whoever did before.
   *
   * @param about What it's about
   * @param ear Gets each, read up to what it's about
   */
  on(about: number, ear: (reader: Reader, bytes: Uint8Array) => void): void {
    this.#ears.set(about, ear);
  }

  /**
   * Has something happen once the connection ends, whoever ends it.
   *
   * @param act What to do
   * @returns Forgets about it again
   */
  whenClosed(act: () => void): () => void {
    this.#closed.add(act);

    return () => this.#closed.delete(act);
  }

  /**
   * Sends something fast that may never come, or come late.
   *
   * @param bytes The message
   */
  quick(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.#open) {
      this.#link.quick(bytes);
    }
  }

  /**
   * Sends something that comes for sure, after all that was sent this way before.
   *
   * @param bytes The message
   */
  sure(bytes: Uint8Array): void {
    if (this.#open) {
      parcel(bytes).forEach(piece => this.#link.sure(piece));
    }
  }

  /**
   * Hangs up.
   */
  close(): void {
    if (this.#open) {
      this.#link.close();
      this.#shut();
    }
  }

  /**
   * Lets everyone who cares know that the connection ended.
   */
  #shut(): void {
    if (this.#open) {
      this.#open = false;
      this.#closed.forEach(act => act());
    }
  }
}
