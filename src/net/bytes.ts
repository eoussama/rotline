import type { TVec } from "../core/vec";
import { wayOf } from "../core/vec";



/**
 * How many bytes a writer starts with room for.
 */
const ROOM = 256;

/**
 * How much of a number each byte of a whole one holds: 7 bits, the eighth telling whether more follow.
 */
const PER_BYTE = 0x80;

/**
 * The most bytes a whole number takes: enough for any a browser holds exactly.
 */
const LONGEST = 8;

/**
 * How finely a way is told: parts of a full turn, as many as two bytes hold.
 */
const TURN = 0x10000;

/**
 * How many steps a push of a stick is told in, either way.
 */
const STICK = 127;

/**
 * Turns text into bytes and back, the same everywhere.
 */
const TO_BYTES = new TextEncoder();
const TO_TEXT = new TextDecoder("utf-8", { fatal: true });

/**
 * Writes numbers and text into bytes, as few as they fit, for sending over the network.
 */
export class Writer {
  #bytes = new Uint8Array(ROOM);
  #view = new DataView(this.#bytes.buffer);
  #length = 0;

  /**
   * How many bytes were written.
   *
   * @returns The count
   */
  get length(): number {
    return this.#length;
  }

  /**
   * Everything written so far, as bytes of its own.
   *
   * @returns The bytes
   */
  get bytes(): Uint8Array<ArrayBuffer> {
    return this.#bytes.slice(0, this.#length);
  }

  /**
   * Starts over, keeping the room it has.
   */
  clear(): void {
    this.#length = 0;
  }

  /**
   * Makes room for more, and moves past it.
   *
   * @param count How many bytes
   * @returns Where they start
   */
  #room(count: number): number {
    const at = this.#length;
    const needed = at + count;

    if (needed > this.#bytes.length) {
      const wider = new Uint8Array(Math.max(needed, this.#bytes.length * 2));

      wider.set(this.#bytes);
      this.#bytes = wider;
      this.#view = new DataView(wider.buffer);
    }

    this.#length = needed;

    return at;
  }

  /**
   * Writes a number from 0 to 255.
   *
   * @param value The number
   */
  u8(value: number): void {
    const at = this.#room(1);

    this.#view.setUint8(at, value);
  }

  /**
   * Writes a whole number from 0 to 65,535.
   *
   * @param value The number
   */
  u16(value: number): void {
    const at = this.#room(2);

    this.#view.setUint16(at, value);
  }

  /**
   * Writes a whole number from -32,768 to 32,767, whatever's past them held at the ends.
   *
   * @param value The number, rounded
   */
  i16(value: number): void {
    const at = this.#room(2);

    this.#view.setInt16(at, Math.max(-0x8000, Math.min(0x7FFF, Math.round(value))));
  }

  /**
   * Writes a whole number from 0 up to about four billion.
   *
   * @param value The number
   */
  u32(value: number): void {
    const at = this.#room(4);

    this.#view.setUint32(at, value);
  }

  /**
   * Writes any number, to about seven digits.
   *
   * @param value The number
   */
  f32(value: number): void {
    const at = this.#room(4);

    this.#view.setFloat32(at, value);
  }

  /**
   * Writes any number exactly.
   *
   * @param value The number
   */
  f64(value: number): void {
    const at = this.#room(8);

    this.#view.setFloat64(at, value);
  }

  /**
   * Writes a whole number from 0, in as few bytes as it takes: one up to 127, two up to 16,383, and so on.
   *
   * @param value The number
   */
  count(value: number): void {
    let left = value;

    while (left >= PER_BYTE) {
      this.u8((left % PER_BYTE) + PER_BYTE);
      left = Math.floor(left / PER_BYTE);
    }

    this.u8(left);
  }

  /**
   * Writes a whole number, below 0 or not, in as few bytes as it takes.
   *
   * @param value The number
   */
  whole(value: number): void {
    this.count(value < 0 ? -value * 2 - 1 : value * 2);
  }

  /**
   * Writes which way something points, in two bytes.
   *
   * @param value The way, however long
   */
  way(value: TVec): void {
    this.u16((Math.round((Math.atan2(value.y, value.x) / (Math.PI * 2)) * TURN) + TURN) % TURN);
  }

  /**
   * Writes how far a stick is pushed each way, in two bytes.
   *
   * @param value The push, at most of length 1
   */
  stick(value: TVec): void {
    this.u8(Math.round(value.x * STICK) + STICK);
    this.u8(Math.round(value.y * STICK) + STICK);
  }

  /**
   * Writes text.
   *
   * @param value The text
   */
  text(value: string): void {
    this.raw(TO_BYTES.encode(value));
  }

  /**
   * Writes bytes as they are, after how many there are.
   *
   * @param value The bytes
   */
  raw(value: Uint8Array): void {
    this.count(value.length);

    const at = this.#room(value.length);

    this.#bytes.set(value, at);
  }
}

/**
 * Reads back what a writer wrote. What came over the network can be anything, so reading past its end throws.
 */
export class Reader {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  #at = 0;

  /**
   * Starts at the first byte.
   *
   * @param bytes What to read
   */
  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  /**
   * How many bytes are left.
   *
   * @returns The count
   */
  get left(): number {
    return this.#bytes.length - this.#at;
  }

  /**
   * Moves past some bytes, which must be there.
   *
   * @param count How many
   * @returns Where they start
   */
  #take(count: number): number {
    if (count > this.left) {
      throw new RangeError("The message ends too soon");
    }

    const at = this.#at;

    this.#at += count;

    return at;
  }

  /**
   * Reads a number from 0 to 255.
   *
   * @returns The number
   */
  u8(): number {
    return this.#view.getUint8(this.#take(1));
  }

  /**
   * Reads a whole number from 0 to 65,535.
   *
   * @returns The number
   */
  u16(): number {
    return this.#view.getUint16(this.#take(2));
  }

  /**
   * Reads a whole number from -32,768 to 32,767.
   *
   * @returns The number
   */
  i16(): number {
    return this.#view.getInt16(this.#take(2));
  }

  /**
   * Reads a whole number from 0 up to about four billion.
   *
   * @returns The number
   */
  u32(): number {
    return this.#view.getUint32(this.#take(4));
  }

  /**
   * Reads any number, to about seven digits. One that isn't a number at all throws, as it would spread through
   * everything it touches.
   *
   * @returns The number
   */
  f32(): number {
    const value = this.#view.getFloat32(this.#take(4));

    if (!Number.isFinite(value)) {
      throw new RangeError("The message holds a number that isn't one");
    }

    return value;
  }

  /**
   * Reads any number exactly, which may be endless but must be a number.
   *
   * @returns The number
   */
  f64(): number {
    const value = this.#view.getFloat64(this.#take(8));

    if (Number.isNaN(value)) {
      throw new RangeError("The message holds a number that isn't one");
    }

    return value;
  }

  /**
   * Reads a whole number from 0, written in as few bytes as it took.
   *
   * @returns The number
   */
  count(): number {
    let value = 0;
    let worth = 1;

    for (let index = 0; index < LONGEST; index++) {
      const byte = this.u8();

      value += (byte % PER_BYTE) * worth;

      if (byte < PER_BYTE) {
        return value;
      }

      worth *= PER_BYTE;
    }

    throw new RangeError("The message holds a number too long");
  }

  /**
   * Reads a whole number, below 0 or not, written in as few bytes as it took.
   *
   * @returns The number
   */
  whole(): number {
    const value = this.count();

    return value % 2 === 1 ? -(value + 1) / 2 : value / 2;
  }

  /**
   * Reads which way something points.
   *
   * @returns The way, as long as 1
   */
  way(): TVec {
    const angle = (this.u16() / TURN) * Math.PI * 2;

    return wayOf(angle);
  }

  /**
   * Reads how far a stick is pushed each way.
   *
   * @returns The push, which may be longer than 1 when whoever wrote it cheats
   */
  stick(): TVec {
    return { x: (this.u8() - STICK) / STICK, y: (this.u8() - STICK) / STICK };
  }

  /**
   * Reads text.
   *
   * @returns The text
   */
  text(): string {
    return TO_TEXT.decode(this.raw());
  }

  /**
   * Reads bytes as they are, after how many there are.
   *
   * @returns The bytes
   */
  raw(): Uint8Array {
    const length = this.count();
    const at = this.#take(length);

    return this.#bytes.subarray(at, at + length);
  }
}
