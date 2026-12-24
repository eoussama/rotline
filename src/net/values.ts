import type { TNullable } from "@eoussama/core";
import type { Reader, Writer } from "./bytes";

import { isDefined } from "@eoussama/core";



/**
 * What a value's first byte says it is. From 128 up, it's a small whole number itself.
 */
const TAGS = { nothing: 0, no: 1, yes: 2, whole: 3, part: 4, exact: 5, text: 6, word: 7, list: 8, fields: 9, spot: 10, thing: 11 } as const;

/**
 * The first byte of the small whole numbers, from 0, which take no other.
 */
const SMALL = 0x80;

/**
 * How fine numbers with a fraction are kept: a 256th, finer than anyone sees or hears.
 */
const FINE = 256;

/**
 * The largest number kept to a fraction; anything past it, such as endless, is written exactly.
 */
const LARGEST = 2 ** 40;

/**
 * How deep values may sit within one another, so no message has the reader dig without end.
 */
const DEEPEST = 12;

/**
 * Something of the game's own among the values, such as a zombie or a color: what kind it is, and what tells
 * it apart from the others of its kind.
 */
export interface TThing {
  readonly kind: number;
  readonly about: unknown;
}

/**
 * What both ends of a connection agree on: the words they know by number, and how the game's own things cross.
 */
export interface TTongue {
  /** The words, by number */
  readonly words: readonly string[];
  /** The number of each word */
  readonly numbers: ReadonlyMap<string, number>;
  /** Tells one of the game's own things from a plain value, or gives `null` for a plain one */
  readonly pack: (value: object) => TNullable<TThing>;
  /** Finds or makes the thing on this end */
  readonly unpack: (thing: TThing) => unknown;
}

/**
 * Makes a tongue from the words it knows.
 *
 * @param words The words, in any order and with any of them twice, but the same on both ends
 * @param pack Tells the game's own things from plain values
 * @param unpack Finds or makes one on this end
 * @returns The tongue
 */
export function tongueOf(words: Iterable<string>, pack: TTongue["pack"] = () => null, unpack: TTongue["unpack"] = () => null): TTongue {
  const known = [...new Set(words)].sort();

  return { words: known, numbers: new Map(known.map((word, index) => [word, index])), pack, unpack };
}

/**
 * Writes text, as its number if it's a word both ends know.
 *
 * @param writer What to write with
 * @param tongue What both ends agree on
 * @param text The text
 */
function writeText(writer: Writer, tongue: TTongue, text: string): void {
  const number = tongue.numbers.get(text);

  writer.u8(isDefined(number) ? TAGS.word : TAGS.text);

  if (isDefined(number)) {
    writer.count(number);
  }
  else {
    writer.text(text);
  }
}

/**
 * Writes a number, in as few bytes as it takes.
 *
 * @param writer What to write with
 * @param value The number
 */
function writeNumber(writer: Writer, value: number): void {
  if (!(Math.abs(value) < LARGEST)) {
    writer.u8(TAGS.exact);
    writer.f64(value);
  }
  else if (!Number.isInteger(value)) {
    writer.u8(TAGS.part);
    writer.whole(Math.round(value * FINE));
  }
  else if (value >= 0 && value < 0x100 - SMALL) {
    writer.u8(SMALL + value);
  }
  else {
    writer.u8(TAGS.whole);
    writer.whole(value);
  }
}

/**
 * Checks whether something is just a spot: an `x` and a `y`, and nothing else that matters.
 *
 * @param value The thing
 * @returns Whether it is
 */
function isSpot(value: object): value is { readonly x: number; readonly y: number } {
  return "x" in value && "y" in value && typeof value.x === "number" && typeof value.y === "number" && (Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).length === 2);
}

/**
 * Writes any plain value: nothing, yes or no, a number, text, a spot, a list, or fields by name, however deep, and
 * the game's own things its tongue knows. Numbers keep a fraction to a 256th.
 *
 * @param writer What to write with
 * @param tongue What both ends agree on
 * @param value The value
 */
export function writeValue(writer: Writer, tongue: TTongue, value: unknown): void {
  switch (typeof value) {
    case "number":
      writeNumber(writer, value);

      return;

    case "string":
      writeText(writer, tongue, value);

      return;

    case "boolean":
      writer.u8(value ? TAGS.yes : TAGS.no);

      return;

    case "object":
      break;

    default:
      writer.u8(TAGS.nothing);

      return;
  }

  if (value === null) {
    writer.u8(TAGS.nothing);

    return;
  }

  const thing = tongue.pack(value);

  if (thing) {
    writer.u8(TAGS.thing);
    writer.count(thing.kind);
    writeValue(writer, tongue, thing.about);
  }
  else if (Array.isArray(value)) {
    writer.u8(TAGS.list);
    writer.count(value.length);
    value.forEach(item => writeValue(writer, tongue, item));
  }
  else if (isSpot(value)) {
    writer.u8(TAGS.spot);
    writer.whole(Math.round(value.x * FINE));
    writer.whole(Math.round(value.y * FINE));
  }
  else {
    // What isn't set isn't sent, and reads back as not set.
    const fields = Object.entries(value).filter(([, field]) => field !== undefined);

    writer.u8(TAGS.fields);
    writer.count(fields.length);

    for (const [name, field] of fields) {
      writeText(writer, tongue, name);
      writeValue(writer, tongue, field);
    }
  }
}

/**
 * Reads the text after its first byte.
 *
 * @param reader What to read from
 * @param tongue What both ends agree on
 * @param tag Its first byte
 * @returns The text
 */
function readText(reader: Reader, tongue: TTongue, tag: number): string {
  if (tag === TAGS.text) {
    return reader.text();
  }

  const word = tag === TAGS.word ? tongue.words[reader.count()] : undefined;

  if (!isDefined(word)) {
    throw new RangeError("The message holds a word nobody knows");
  }

  return word;
}

/**
 * Reads how many values follow, which can't be more than there are bytes left.
 *
 * @param reader What to read from
 * @returns How many
 */
function readLength(reader: Reader): number {
  const length = reader.count();

  if (length > reader.left) {
    throw new RangeError("The message promises more than it holds");
  }

  return length;
}

/**
 * Reads back a value.
 *
 * @param reader What to read from
 * @param tongue What both ends agree on
 * @param deep How deep it sits within others
 * @returns The value, which can be anything: whoever wrote it may not be who they say
 */
export function readValue(reader: Reader, tongue: TTongue, deep = 0): unknown {
  const tag = reader.u8();

  if (tag >= SMALL) {
    return tag - SMALL;
  }

  if (deep > DEEPEST) {
    throw new RangeError("The message goes too deep");
  }

  switch (tag) {
    case TAGS.nothing:
      return null;

    case TAGS.no:
      return false;

    case TAGS.yes:
      return true;

    case TAGS.whole:
      return reader.whole();

    case TAGS.part:
      return reader.whole() / FINE;

    case TAGS.exact:
      return reader.f64();

    case TAGS.text:

    case TAGS.word:
      return readText(reader, tongue, tag);

    case TAGS.list:
      return Array.from({ length: readLength(reader) }, () => readValue(reader, tongue, deep + 1));

    case TAGS.spot:
      return { x: reader.whole() / FINE, y: reader.whole() / FINE };

    case TAGS.fields: {
      const fields = Array.from({ length: readLength(reader) }, (): [string, unknown] => [readText(reader, tongue, reader.u8()), readValue(reader, tongue, deep + 1)]);

      // Made from entries, so a field named after something every object has stays a field of its own.
      return Object.fromEntries(fields);
    }

    case TAGS.thing:
      return tongue.unpack({ kind: reader.count(), about: readValue(reader, tongue, deep + 1) });

    default:
      throw new RangeError("The message holds something nobody knows");
  }
}

/**
 * Checks whether two plain values are the same, however deep.
 *
 * @param a One
 * @param b The other
 * @returns Whether they are
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }

  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return Number.isNaN(a) && Number.isNaN(b);
  }

  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  }

  const [ours, theirs] = [Object.entries(a), b as Readonly<Record<string, unknown>>];

  return ours.length === Object.keys(b).length && ours.every(([name, field]) => sameValue(field, theirs[name]));
}
