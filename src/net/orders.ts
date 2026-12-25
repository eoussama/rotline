import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";
import type { TAction, TDevice } from "../input/player-input";
import type { TCardPlay, TOrder } from "../systems/seat";
import type { Writer } from "./bytes";

import { isDefined } from "@eoussama/core";

import { length, normalize, ZERO } from "../core/vec";
import { Reader } from "./bytes";



/**
 * An order on its way to whoever runs the game: which it is, counted from the first, and the host's time that
 * was on screen as it was given, in milliseconds, which is when what it aims at was there.
 */
export interface TSentOrder {
  readonly seq: number;
  readonly seen: number;
  readonly order: TOrder;
}

/**
 * The buttons an order can hold, which both ends count the same way. The others only work menus.
 */
const BUTTONS = ["interact", "reload", "swap", "melee", "dash", "grenade", "plant", "ability", "nextRound", "build", "call"] as const satisfies readonly TAction[];

/**
 * The kinds of device, which both ends count the same way.
 */
const DEVICES = ["keyboard", "gamepad", "touch"] as const satisfies readonly TDevice[];

/**
 * What else an order's first byte says: what's held, and what follows.
 */
const HOLDS = { fire: 1, melee: 2, using: 4, aims: 8, target: 16, buttons: 32, card: 64, dash: 128 } as const;

/**
 * What a card move that isn't a card's place is sent as.
 */
const AGAIN = 254;
const BACK = 255;

/**
 * How fine an order's own time is kept: tenths of a millisecond.
 */
const PER_SECOND = 10_000;

/**
 * The longest an order may last, in seconds: longer ones are only sent by those who'd cheat.
 */
const LONGEST = 0.1;

/**
 * How many steps a push of the stick and a unit of the world are kept to.
 */
const STICK = 127;
const FINE = 8;

/**
 * How many milliseconds, or orders, two bytes tell apart before they start over.
 */
const WRAP = 0x10000;

/**
 * Finds the whole number two bytes stand for: the one nearest to where it's expected.
 *
 * @param short What the two bytes hold
 * @param near Where it's expected
 * @returns The number
 */
export function unwrap(short: number, near: number): number {
  return short + Math.round((near - short) / WRAP) * WRAP;
}

/**
 * Writes one order.
 *
 * @param writer What to write with
 * @param sent The order
 */
function writeOrder(writer: Writer, sent: TSentOrder): void {
  const { seen, order: { input, pressed, own, card } } = sent;
  const { move, aim, target } = input;
  const buttons = BUTTONS.reduce((bits, button, index) => bits + (pressed.has(button) ? 2 ** index : 0), 0);
  const aims = length(aim) > 0;

  writer.u8(
    (input.fire ? HOLDS.fire : 0)
    + (input.meleeHeld ? HOLDS.melee : 0)
    + (input.using ? HOLDS.using : 0)
    + (aims ? HOLDS.aims : 0)
    + (isDefined(target) ? HOLDS.target : 0)
    + (buttons > 0 ? HOLDS.buttons : 0)
    + (isDefined(card) ? HOLDS.card : 0)
    + (input.dashHeld ? HOLDS.dash : 0),
  );
  writer.u8(DEVICES.indexOf(input.device));
  writer.count(Math.round(own * PER_SECOND));
  writer.u16(((Math.round(seen) % WRAP) + WRAP) % WRAP);
  writer.u8(Math.round(move.x * STICK) + STICK);
  writer.u8(Math.round(move.y * STICK) + STICK);

  if (aims) {
    writer.way(aim);
  }

  if (isDefined(target)) {
    writer.whole(Math.round(target.x * FINE));
    writer.whole(Math.round(target.y * FINE));
  }

  if (buttons > 0) {
    writer.count(buttons);
  }

  if (isDefined(card)) {
    writer.count(card.hand);
    writer.u8(card.move === "again" ? AGAIN : card.move === "back" ? BACK : card.move);
  }
}

/**
 * Reads how far the stick is pushed, at most all the way.
 *
 * @param reader What to read from
 * @returns The move
 */
function readMove(reader: Reader): TVec {
  const move = { x: (reader.u8() - STICK) / STICK, y: (reader.u8() - STICK) / STICK };

  return length(move) > 1 ? normalize(move) : move;
}

/**
 * Reads what an order does about the cards its player was dealt.
 *
 * @param reader What to read from
 * @returns It
 */
function readCard(reader: Reader): TCardPlay {
  const hand = reader.count();
  const move = reader.u8();

  return { hand, move: move === AGAIN ? "again" : move === BACK ? "back" : move };
}

/**
 * Reads one order. Whoever sent it may not be playing fair, so nothing in it goes past what a player could ask
 * for.
 *
 * @param reader What to read from
 * @param seq Which it is
 * @param now The host's time, in milliseconds, which it can't be from after
 * @returns The order
 */
function readOrder(reader: Reader, seq: number, now: number): TSentOrder {
  const holds = reader.u8();
  const has = (what: number): boolean => (holds & what) !== 0;
  const device = DEVICES[reader.u8()] ?? "keyboard";
  const own = Math.min(LONGEST, reader.count() / PER_SECOND);
  const seen = Math.min(now, unwrap(reader.u16(), now));
  const move = readMove(reader);
  const aim = has(HOLDS.aims) ? reader.way() : ZERO;
  const target = has(HOLDS.target) ? { x: reader.whole() / FINE, y: reader.whole() / FINE } : null;
  const buttons = has(HOLDS.buttons) ? reader.count() : 0;
  const card = has(HOLDS.card) ? { card: readCard(reader) } : {};
  const pressed = new Set<TAction>(BUTTONS.filter((_, index) => Math.floor(buttons / 2 ** index) % 2 === 1));

  return {
    seq,
    seen,
    order: {
      input: {
        move,
        aim,
        target,
        fire: has(HOLDS.fire),
        meleeHeld: has(HOLDS.melee),
        dashHeld: has(HOLDS.dash),
        using: has(HOLDS.using),
        pressed,
        pick: null,
        navigate: 0,
        adjust: 0,
        zoom: 0,
        button: null,
        device,
      },
      pressed,
      own,
      seconds: own,
      ...card,
    },
  };
}

/**
 * Writes a run of orders, one after the other.
 *
 * @param writer What to write with
 * @param orders The orders, which follow one another with none missing
 */
export function writeOrders(writer: Writer, orders: readonly TSentOrder[]): void {
  writer.u8(orders.length);
  writer.u16((orders[0]?.seq ?? 0) % WRAP);
  orders.forEach(order => writeOrder(writer, order));
}

/**
 * Reads back a run of orders.
 *
 * @param reader What to read from
 * @param last The last order had from whoever sent them
 * @param now The host's time, in milliseconds
 * @returns The orders
 */
export function readOrders(reader: Reader, last: number, now: number): TSentOrder[] {
  const count = reader.u8();
  const first = unwrap(reader.u16(), last);

  return Array.from({ length: count }, (_, index) => readOrder(reader, first + index, now));
}

/**
 * Makes an order just what the other end will read, so both work with the same numbers to the last digit.
 *
 * @param writer What to write with, which is cleared first
 * @param sent The order as it was given
 * @returns It as it's read
 */
export function tidyOrder(writer: Writer, sent: TSentOrder): TSentOrder {
  writer.clear();
  writeOrder(writer, sent);

  const tidy: TNullable<TSentOrder> = readOrder(new Reader(writer.bytes), sent.seq, sent.seen);

  return { ...tidy, seen: sent.seen, order: { ...tidy.order, seconds: sent.order.seconds } };
}
