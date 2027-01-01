import type { TLedgerEntry, TLedgerKey, TLedgerSection } from "../src/core/ledger";
import type { TSentOrder } from "../src/net/orders";
import type { TOrder } from "../src/systems/seat";

import { describe, expect, it } from "vitest";

import { sameValue } from "../src/core/ledger";
import { seededRandom } from "../src/core/random";
import { Reader, Writer } from "../src/net/bytes";
import { LedgerKeeper, LedgerTeller } from "../src/net/ledger";
import { OrderQueue } from "../src/net/order-queue";
import { readOrders, tidyOrder, unwrap, writeOrders } from "../src/net/orders";
import { Playout } from "../src/net/playout";
import { readValue, tongueOf, writeValue } from "../src/net/values";
import { loopback } from "./fixtures/loopback";



function order(own = 1 / 60, more: Partial<TOrder["input"]> = {}, pressed: TOrder["pressed"] = new Set()): TOrder {
  return {
    input: { move: { x: 0.6, y: -0.8 }, aim: { x: 0, y: 1 }, target: { x: 1234.56, y: -87.3 }, fire: true, meleeHeld: false, dashHeld: true, using: true, pressed, pick: null, navigate: 0, adjust: 0, zoom: 0, button: null, device: "touch", ...more },
    pressed,
    own,
    seconds: own,
  };
}

function sent(seq: number, own = 1 / 60): TSentOrder {
  return { seq, seen: 1000 + seq * 16, order: order(own) };
}

describe("bytes", () => {
  it("reads back whatever was written", () => {
    const writer = new Writer();
    const counts = [0, 1, 127, 128, 16_383, 16_384, 2 ** 31, 2 ** 40 + 3];

    counts.forEach(count => writer.count(count));
    counts.forEach(count => writer.whole(-count));
    writer.text("héros ﷽ 波");
    writer.f32(0.5);
    writer.i16(-40_000);

    const reader = new Reader(writer.bytes);

    expect(counts.map(() => reader.count())).toEqual(counts);
    expect(counts.map(() => reader.whole() + 0)).toEqual(counts.map(count => 0 - count));
    expect(reader.text()).toBe("héros ﷽ 波");
    expect(reader.f32()).toBe(0.5);
    expect(reader.i16()).toBe(-32_768);
    expect(reader.left).toBe(0);
  });

  it("throws rather than read past the end, or a number that isn't one", () => {
    const writer = new Writer();

    writer.count(200);
    writer.u8(1);

    expect(() => new Reader(writer.bytes).raw()).toThrow(RangeError);
    expect(() => new Reader(new Uint8Array(12).fill(0xFF)).count()).toThrow(RangeError);
    expect(() => new Reader(new Uint8Array([0x7F, 0xC0, 0, 0])).f32()).toThrow(RangeError);
  });
});

describe("values", () => {
  class Beast {
    constructor(readonly id: number) {}
  }

  const beasts = new Map([[7, new Beast(7)]]);
  const tongue = tongueOf(["hit", "walker", "hit"], value => (value instanceof Beast ? { kind: 1, about: value.id } : null), ({ about }) => beasts.get(about as number) ?? null);
  const through = (value: unknown, plain = false): unknown => {
    const writer = new Writer();

    writeValue(writer, tongue, value);

    return readValue(new Reader(writer.bytes), tongue, plain);
  };

  it("carries plain values across, however deep", () => {
    const value = { hit: [0, 127, 128, -5, 0.25, Infinity, true, false, null, "walker", "stranger"], at: { x: 12.5, y: -3 }, more: { deeper: [[1], []] } };

    expect(through(value)).toEqual(value);
  });

  it("carries places on a grid just as they are, those one from the middle too, and ways near enough", () => {
    const places = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: -1, y: 1 }, { x: 0, y: -2 }];

    expect(through(places)).toEqual(places);

    const way = through({ x: 0.6, y: -0.8 }) as { readonly x: number; readonly y: number };

    expect(way.x).toBeCloseTo(0.6, 3);
    expect(way.y).toBeCloseTo(-0.8, 3);
  });

  it("finds the game's own things on the other end, and leaves out what isn't set", () => {
    expect(through([new Beast(7), new Beast(8)])).toEqual([beasts.get(7), null]);
    expect(through({ a: undefined, b: 1 })).toEqual({ b: 1 });
  });

  it("carries what the game writes out itself, and nothing anyone else came up with", () => {
    const own = { hit: ["walker", "trash-bag", "220,-221", "#e0662e", "firstBoss", "survivor:lis", ""] };

    expect(through(own, true)).toEqual(own);

    for (const said of ["Buy my things", { hit: ["Sam 2 says hi"] }, { "a field": 1 }, "x".repeat(33), "http://a.b"]) {
      expect(through(said)).toEqual(said);
      expect(() => through(said, true)).toThrow(RangeError);
    }
  });

  it("takes no more bytes than it should", () => {
    const writer = new Writer();

    writeValue(writer, tongue, ["hit", 3, new Beast(7), { x: 100, y: 200 }]);

    expect(writer.length).toBeLessThanOrEqual(16);
  });

  it("throws at nonsense instead of hanging or filling memory", () => {
    const dice = seededRandom(3);

    for (let round = 0; round < 3000; round++) {
      const bytes = Uint8Array.from({ length: Math.floor(dice() * 40) }, () => Math.floor(dice() * 256));

      try {
        readValue(new Reader(bytes), tongue);
      }
      catch (error) {
        expect(error instanceof RangeError || error instanceof TypeError).toBe(true);
      }
    }

    // Lists within lists without end.
    expect(() => readValue(new Reader(new Uint8Array(100).map((_, index) => (index % 2 === 0 ? 8 : 1))), tongue)).toThrow(RangeError);
  });

  it("has numbers come out just as they went in, in few bytes where that's enough", () => {
    const across = (value: number): [unknown, number] => {
      const writer = new Writer();

      writeValue(writer, tongue, value);

      return [readValue(new Reader(writer.bytes), tongue), writer.length];
    };

    // What a wall holds that lasts 1.6 times as long, which would come out a hair more in four bytes.
    expect(across(22 * 1.6)).toEqual([22 * 1.6, 9]);
    expect(across(0.375)).toEqual([0.375, 5]);
    expect(across(7)).toEqual([7, 1]);
    expect([-3, 2 ** 45, 2 ** 45 + 0.5, Infinity, -Infinity].map(value => across(value)[0])).toEqual([-3, 2 ** 45, 2 ** 45 + 0.5, Infinity, -Infinity]);
    // There's no such number in anything that's told.
    expect(() => across(Number.NaN)).toThrow(RangeError);
  });

  it("tells values apart", () => {
    expect(sameValue([1, { a: [2] }], [1, { a: [2] }])).toBe(true);
    expect(sameValue([1, { a: [2] }], [1, { a: [3] }])).toBe(false);
    expect(sameValue([1], [1, 2])).toBe(false);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue({ a: 1 }, { b: 1 })).toBe(false);
  });
});

describe("orders", () => {
  it("come back as they were tidied, to the last digit", () => {
    const writer = new Writer();
    const given: TSentOrder[] = [
      { seq: 65_535, seen: 70_001.4, order: order(0.0166, {}, new Set(["dash", "build", "interact"])) },
      { seq: 65_536, seen: 70_020, order: { ...order(0.007, { target: null, aim: { x: 0, y: 0 }, device: "keyboard", fire: false }), card: { hand: 300, move: "again" } } },
      { seq: 65_537, seen: 70_040, order: { ...order(), card: { hand: 3, move: 2 } } },
    ];
    const tidy = given.map(each => tidyOrder(writer, each));

    writer.clear();
    writeOrders(writer, tidy);

    const back = readOrders(new Reader(writer.bytes), 65_530, 70_300);

    expect(back.map(({ seq }) => seq)).toEqual([65_535, 65_536, 65_537]);
    expect(back.map(each => each.order.input)).toEqual(tidy.map(each => each.order.input));
    expect(back.map(each => each.order.own)).toEqual(tidy.map(each => each.order.own));
    expect(back.map(each => each.order.card)).toEqual([undefined, { hand: 300, move: "again" }, { hand: 3, move: 2 }]);
    expect(back.map(({ seen }) => seen)).toEqual([70_001, 70_020, 70_040]);
    expect([...back[0]?.order.pressed ?? []]).toEqual(["interact", "dash", "build"]);
    expect(writer.length).toBeLessThan(70);
  });

  it("never ask for more than a player could", () => {
    const writer = new Writer();

    writeOrders(writer, [{ seq: 1, seen: 9000, order: { ...order(5), input: { ...order().input, move: { x: 1, y: 1 } } } }]);

    const [back] = readOrders(new Reader(writer.bytes), 0, 500);

    expect(back?.order.own).toBe(0.1);
    expect(Math.hypot(back?.order.input.move.x ?? 9, back?.order.input.move.y ?? 9)).toBeLessThanOrEqual(1.0001);
    expect(back?.seen).toBeLessThanOrEqual(500);
  });

  it("count on past what two bytes hold", () => {
    expect(unwrap(3, 65_530)).toBe(65_539);
    expect(unwrap(65_530, 65_540)).toBe(65_530);
    expect(unwrap(10, 12)).toBe(10);
  });
});

describe("the order queue", () => {
  const FRAME = 1 / 60;

  it("hands orders out once each and in turn, however they come", () => {
    const queue = new OrderQueue();
    const taken: number[] = [];

    queue.add([sent(2), sent(1)]);
    queue.add([sent(1), sent(2), sent(3)]);

    for (let frame = 0; frame < 6; frame++) {
      taken.push(...queue.take(FRAME).map(({ seq }) => seq));
    }

    expect(taken).toEqual([1, 2, 3]);
    expect(queue.last).toBe(3);
  });

  it("evens out orders that come in bunches", () => {
    const queue = new OrderQueue();
    const each: number[] = [];

    for (let frame = 0; frame < 120; frame++) {
      if (frame % 3 === 0) {
        queue.add([sent(frame + 1), sent(frame + 2), sent(frame + 3)]);
      }

      each.push(queue.take(FRAME).length);
    }

    expect(Math.max(...each.slice(10))).toBeLessThanOrEqual(2);
    expect(each.slice(10).filter(count => count === 0).length).toBeLessThan(45);
    expect(each.reduce((sum, count) => sum + count, 0)).toBeGreaterThan(115);
  });

  it("gives nobody more time than has passed", () => {
    const queue = new OrderQueue();
    let own = 0;

    // Twice as many orders as there's time for.
    for (let frame = 0; frame < 600; frame++) {
      queue.add([sent(frame * 2 + 1), sent(frame * 2 + 2)]);
      own += queue.take(FRAME).reduce((sum, { order: { own: each } }) => sum + each, 0);
    }

    expect(own).toBeLessThan(10 * 1.02 + 0.4);
    expect(own).toBeGreaterThan(9.5);
  });

  it.each([[144, 20], [240, 30], [60, 15], [30, 144]])("carries out all that's asked for, at %i frames a second here and %i there", (here, there) => {
    const queue = new OrderQueue();
    let given = 0;
    let own = 0;

    for (let frame = 0; frame < here * 10; frame++) {
      while (given / there <= frame / here) {
        given += 1;
        queue.add([sent(given, 1 / there)]);
      }

      own += queue.take(1 / here).reduce((sum, { order: { own: each } }) => sum + each, 0);
    }

    expect(own).toBeGreaterThan(9.7);
    expect(own).toBeLessThan(10 * 1.02 + 0.4);
    expect(queue.last).toBeGreaterThan(given - 0.3 * there);
  });

  it("gets over a hitch at once, however fast it goes here", () => {
    const queue = new OrderQueue();

    queue.add([sent(1, 0.1)]);

    let frames = 0;

    while (queue.last === 0 && frames < 144) {
      queue.take(1 / 144);
      frames += 1;
    }

    expect(frames / 144).toBeLessThan(0.1);
  });

  it("still gives what was pressed in the orders it lets go of", () => {
    const queue = new OrderQueue();
    const pressed = (seq: number): TOrder["pressed"] => new Set(seq === 3 ? ["interact"] : seq === 60 ? ["dash"] : []);
    const taken: TSentOrder[] = [];

    // Two seconds of orders at once, after a stall.
    queue.add(Array.from({ length: 120 }, (_, index) => ({ ...sent(index + 1), order: order(FRAME, {}, pressed(index + 1)) })));

    for (let frame = 0; frame < 120; frame++) {
      taken.push(...queue.take(FRAME));
    }

    expect(taken.length).toBeLessThan(60);
    expect(taken.flatMap(({ order: each }) => [...each.pressed]).toSorted()).toEqual(["dash", "interact"]);
    expect(taken.flatMap(({ order: each }) => [...each.input.pressed]).toSorted()).toEqual(["dash", "interact"]);
  });

  it("keeps up with a clock that runs a little fast, for hours", () => {
    const queue = new OrderQueue();
    let taken = 0;

    for (let frame = 0; frame < 60 * 60 * 20; frame++) {
      queue.add([sent(frame + 1, FRAME * 1.005)]);
      taken += queue.take(FRAME).length;
    }

    expect(taken).toBeGreaterThan(60 * 60 * 20 - 10);
  });

  it("notices when nothing's heard any more", () => {
    const queue = new OrderQueue();

    queue.add([sent(1)]);
    queue.take(FRAME);

    expect(queue.silent).toBe(false);

    for (let frame = 0; frame < 20; frame++) {
      queue.take(FRAME);
    }

    expect(queue.silent).toBe(true);

    queue.add([sent(2)]);

    expect(queue.silent).toBe(false);
  });
});

describe("the playout clock", () => {
  it("passes evenly, late enough for nearly every message, whatever the jitter", () => {
    const clock = new Playout();
    const dice = seededRandom(11);
    const due: { readonly sent: number; readonly at: number }[] = [];
    let last = 0;
    let missed = 0;
    let bends = 0;

    // The host's clock is 5 s ahead, and messages take 40 ms, give or take 30 more.
    for (let sentAt = 0; sentAt < 20_000; sentAt += 50) {
      due.push({ sent: sentAt + 5000, at: sentAt + 40 + dice() * 30 });
    }

    for (let now = 0; now < 20_000; now += 16) {
      for (const message of due.filter(({ at }) => at > now - 16 && at <= now)) {
        clock.hear(message.sent, now);
        missed += now > 3000 && message.sent < clock.shown ? 1 : 0;
      }

      const shown = clock.tick(now);

      bends = now > 3000 ? Math.max(bends, Math.abs(shown - last - 16)) : 0;
      last = shown;
    }

    expect(missed).toBeLessThan(20);
    expect(bends).toBeLessThan(2);
    // No later than it must be: 40 ms on the way, 30 of jitter, one message to spare.
    expect(20_000 - 16 + 5000 - last).toBeLessThan(190);
  });
});

describe("the ledger", () => {
  class Shelf implements TLedgerSection {
    readonly things = new Map<TLedgerKey, unknown>();
    readonly stuck = new Set<TLedgerKey>();
    ready = true;

    undoes(key: TLedgerKey): boolean {
      return !this.stuck.has(key);
    }

    list(): Iterable<TLedgerEntry> {
      return [...this.things].map(([key, what]): TLedgerEntry => [key, what, Math.random()]);
    }

    put(key: TLedgerKey, what: unknown): boolean {
      if (this.ready) {
        this.things.set(key, what);
      }

      return this.ready;
    }

    drop(key: TLedgerKey): void {
      this.things.delete(key);
    }
  }

  it("tells only what changed, and brings the other end up to it", () => {
    const [ours, theirs] = [new Shelf(), new Shelf()];
    const teller = new LedgerTeller(new Map([["doors", ours]]));
    const keeper = new LedgerKeeper(new Map([["doors", theirs]]));

    ours.things.set(1, [true]);
    ours.things.set("b", [false, 2]);
    keeper.take(teller.news());

    expect(theirs.things).toEqual(ours.things);
    expect(teller.news()).toEqual([]);

    ours.things.delete(1);
    ours.things.set("b", [true, 2]);

    const news = teller.news();

    expect(news).toHaveLength(2);

    keeper.take(news);

    expect(theirs.things).toEqual(ours.things);

    const late = new Shelf();

    new LedgerKeeper(new Map([["doors", late]])).take(teller.whole());

    expect(late.things).toEqual(ours.things);
  });

  it("goes back to all there is by another's word, unless something can't be undone", () => {
    const [ours, theirs] = [new Shelf(), new Shelf()];
    const teller = new LedgerTeller(new Map([["doors", ours]]));
    const keeper = new LedgerKeeper(new Map([["doors", theirs]]));

    ours.things.set(1, "open");
    theirs.things.set(1, "shut");
    theirs.things.set(2, "open");

    expect(keeper.settle(teller.whole())).toBe(true);
    expect(theirs.things).toEqual(ours.things);

    theirs.things.set(3, "gone for good");
    theirs.stuck.add(3);

    expect(keeper.settle(teller.whole())).toBe(false);
  });

  it("keeps what can't be so yet for later, unless something newer comes", () => {
    const shelf = new Shelf();
    const keeper = new LedgerKeeper(new Map([["doors", shelf]]));

    shelf.ready = false;
    keeper.take([["doors", 1, "shut", null], ["doors", 2, "shut", null], ["nowhere", 1, "x", null]]);

    expect(keeper.early).toBe(2);

    shelf.ready = true;
    keeper.take([["doors", 1, "open", null]]);

    expect(shelf.things).toEqual(new Map([[2, "shut"], [1, "open"]]));
    expect(keeper.early).toBe(0);
  });
});

describe("a pretend connection", () => {
  it("hands over what came before anyone listened, and keeps the sure way in turn", async () => {
    const [a, b] = loopback({ delay: 2, jitter: 6, loss: 0.3 }, seededRandom(5));
    const heard: number[] = [];

    for (let index = 0; index < 30; index++) {
      a.sure(new Uint8Array([index]));
    }

    await new Promise(resolve => setTimeout(resolve, 5));
    await new Promise<void>((resolve) => {
      b.listen({ quick: () => {}, sure: ([byte = -1]) => heard.push(byte) === 30 && resolve(), closed: () => {} });
    });

    expect(heard).toEqual(Array.from({ length: 30 }, (_, index) => index));
  });

  it("closes on both ends", () => {
    const [a, b] = loopback();
    let closed = 0;

    a.listen({ quick: () => {}, sure: () => {}, closed: () => closed++ });
    b.listen({ quick: () => {}, sure: () => {}, closed: () => closed++ });
    a.close();

    expect(closed).toBe(2);
  });
});
