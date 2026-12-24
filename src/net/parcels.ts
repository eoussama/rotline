import type { TNullable } from "@eoussama/core";



/**
 * The most bytes sent the sure way at once: every browser takes that many in one message.
 */
const PARCEL = 15_000;

/**
 * What a piece's first byte says: whether more of the message follows.
 */
const LAST = 0;
const MORE = 1;

/**
 * Splits a message into pieces small enough to send.
 *
 * @param bytes The message
 * @returns The pieces, in order
 */
export function parcel(bytes: Uint8Array): Uint8Array<ArrayBuffer>[] {
  const count = Math.max(1, Math.ceil(bytes.length / PARCEL));

  return Array.from({ length: count }, (_, index) => {
    const part = bytes.subarray(index * PARCEL, (index + 1) * PARCEL);
    const piece = new Uint8Array(part.length + 1);

    piece[0] = index === count - 1 ? LAST : MORE;
    piece.set(part, 1);

    return piece;
  });
}

/**
 * Puts messages together again from the pieces they come in.
 */
export class Unpacker {
  readonly #most: number;
  #pieces: Uint8Array[] = [];
  #size = 0;

  /**
   * Readies one, for one sender.
   *
   * @param most The most bytes a message may come to: anyone sending more means no good
   */
  constructor(most: number) {
    this.#most = most;
  }

  /**
   * Takes a piece.
   *
   * @param piece The piece
   * @returns The whole message, or `null` with more of it to come
   */
  add(piece: Uint8Array): TNullable<Uint8Array> {
    this.#pieces.push(piece.subarray(1));
    this.#size += piece.length - 1;

    if (this.#size > this.#most) {
      throw new RangeError("The message is too long");
    }

    if (piece[0] === MORE) {
      return null;
    }

    const whole = new Uint8Array(this.#size);
    let at = 0;

    for (const part of this.#pieces) {
      whole.set(part, at);
      at += part.length;
    }

    this.#pieces = [];
    this.#size = 0;

    return whole;
  }
}
