import type { TLedger } from "../src/core/ledger";
import type { TStage } from "../src/systems/company";
import type { TCue, TFlight } from "../src/systems/cues";
import type { Seat, TOrder, TProfile } from "../src/systems/seat";

import { Color } from "excalibur";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOT } from "../src/actors/bullet";
import { MODIFIERS } from "../src/content/modifiers";
import { FULL_STOCK, pooled } from "../src/core/armory";
import { UP } from "../src/core/downs";
import { ledgerSection } from "../src/core/ledger";
import { createLoadout } from "../src/core/loadout";
import { Turn } from "../src/core/turn";
import { Reader, Writer } from "../src/net/bytes";
import { GuestParty } from "../src/net/guest";
import { HostParty } from "../src/net/host";
import { Line, TALKS } from "../src/net/line";
import { loopback } from "../src/net/link";
import { parcel, Unpacker } from "../src/net/parcels";
import { FarZombie, gameTongue } from "../src/net/tongue";
import { readValue, writeValue } from "../src/net/values";
import { STILL } from "../src/systems/seat";



const TONGUE = gameTongue();
const PROFILE: TProfile = { survivor: "sam", rank: 1, boons: new Set(), stock: FULL_STOCK };

/**
 * A made-up stage: seats that walk where they're told, and a ledger to write in.
 *
 * @param count How many play
 * @param here The seat played on this device
 * @param follows Whether it's told how the run goes
 * @returns The stage, and what's in it
 */
function stageOf(count: number, here: number, follows: boolean) {
  const turn = new Turn();
  const doors = new Map<number, string>();
  const drops = new Map<number, string>();
  const purse = Array.from<number>({ length: count }).fill(0);
  const played: (TCue | TFlight)[] = [];
  const shown: number[] = [];
  const run = { over: false };
  const section = (what: Map<number, string>) => ledgerSection<string>({
    list: () => [...what],
    put: (key, value) => {
      what.set(Number(key), value);

      return true;
    },
    drop: key => what.delete(Number(key)),
  });
  const shared: TLedger = new Map([["doors", section(doors)], ["pickups", section(drops)]]);
  const own: TLedger = new Map([["score", ledgerSection<number>({
    list: () => [[0, purse[turn.seat] ?? 0]],
    put: (_, value) => {
      purse[turn.seat] = value;

      return true;
    },
  })]]);
  const seats = Array.from({ length: count }, (_, id) => {
    const pos = { x: 100 + id * 50, y: 100, setTo(x: number, y: number) {
      pos.x = x;
      pos.y = y;
    } };
    const player = {
      pos,
      stamina: [1, 0, 0],
      get core() {
        return { at: { x: pos.x, y: pos.y }, health: 100, sinceDamage: 1 };
      },
      get seen() {
        return { at: { x: pos.x, y: pos.y }, facing: 0, pose: "idle", health: 1, gun: "pistol", level: 1, evolved: false, melee: "knife", sawing: false, carrying: false, guarded: false };
      },
      settle: () => {},
    };

    return { id, player, companion: { seen: null }, ability: { charge: 0 }, hammer: { grip: 0 }, arsenal: { tank: 0, loadout: createLoadout() }, standing: UP, rev: 0, fittings: null, view: { left: 0, top: 0, right: 960, bottom: 540 } } as unknown as Seat;
  });
  const stage: TStage = {
    turn,
    seats,
    horde: { count: 0, looks: () => [], follow: () => {}, byId: () => null } as unknown as TStage["horde"],
    ledger: { shared, own },
    speed: () => 1,
    over: () => run.over,
    healthOf: () => 1,
    play: cue => played.push(cue),
    show: ({ seat }) => shown.push(seat),
    nudge: (to) => {
      seats[here]?.player.pos.setTo(to.x, to.y);

      return to;
    },
  };

  Object.assign(turn, { here, seat: here, follows });

  return { stage, doors, drops, purse, played, shown, run };
}

/**
 * Carries out what a player asks, as the scene does.
 *
 * @param seat Their seat
 * @param order What they ask
 */
function walk(seat: Seat | undefined, order: TOrder): void {
  const { pos } = seat?.player ?? {};

  pos?.setTo(pos.x + order.input.move.x * 120 * order.own, pos.y + order.input.move.y * 120 * order.own);
}

/**
 * Sets up a host and its guests, and gives a way to have time go on for all of them.
 *
 * @param guests How many guests
 * @returns All of it
 */
function sessionOf(guests: number) {
  const links = Array.from({ length: guests }, () => loopback({ delay: 40, jitter: 0, loss: 0 }));
  const profiles = Array.from<TProfile>({ length: guests + 1 }).fill(PROFILE);
  const host = { party: new HostParty(1, profiles, links.map(([link]) => new Line(link, 0x10000)), TONGUE), ...stageOf(guests + 1, 0, false) };
  const others = links.map(([, link], index) => {
    const line = new Line(link, 0x100000);

    return { line, party: new GuestParty(1, index + 1, profiles, line, TONGUE), ...stageOf(guests + 1, index + 1, true) };
  });
  const asked = { x: 0 };
  const pass = (frames: number): void => {
    for (let frame = 0; frame < frames; frame++) {
      vi.advanceTimersByTime(16);

      if (host.party.ready) {
        for (const seat of host.stage.seats.slice(1)) {
          host.party.ask(seat, 0.016, 0.016).orders.forEach(order => walk(seat, order));
        }

        host.party.report();
      }

      for (const { party, stage } of others) {
        if (party.heed(0.016) !== null) {
          walk(stage.seats[party.here], party.order({ ...STILL, input: { ...STILL.input, move: { x: asked.x, y: 0 } }, own: 0.016, seconds: 0.016 }));
          party.sent();
        }
      }
    }
  };

  host.party.begin(host.stage);
  others.forEach(({ party, stage }) => party.begin(stage));

  return { host, others, asked, pass };
}

describe("what's sent for sure", () => {
  it("is put together again from its pieces", () => {
    const message = Uint8Array.from({ length: 40_000 }, (_, index) => index % 251);
    const pieces = parcel(message);
    const unpacker = new Unpacker(100_000);
    const whole = pieces.map(piece => unpacker.add(piece));

    expect(pieces.length).toBe(3);
    expect(whole.slice(0, -1)).toEqual([null, null]);
    expect(whole.at(-1)).toEqual(message);
    expect(unpacker.add(parcel(new Uint8Array([1, 2]))[0] ?? new Uint8Array())).toEqual(new Uint8Array([1, 2]));
  });

  it("isn't gathered without end", () => {
    const unpacker = new Unpacker(1000);

    expect(() => {
      for (let count = 0; count < 100; count++) {
        unpacker.add(new Uint8Array(100).fill(1));
      }
    }).toThrow(RangeError);
  });
});

describe("the game's tongue", () => {
  const through = (value: unknown): unknown => {
    const writer = new Writer();

    writeValue(writer, TONGUE, value);

    return readValue(new Reader(writer.bytes), TONGUE);
  };

  it("carries the game's own things across", () => {
    const color = new Color(12, 200, 7, 1);

    expect(through(MODIFIERS.bloodMoon)).toBe(MODIFIERS.bloodMoon);
    expect(through(color)).toEqual(color);
    expect(through(new FarZombie(7))).toEqual(new FarZombie(7));
    expect(through({ ...PLAIN_SHOT, damage: 90, gun: "smg", speed: 900, homing: 2, color })).toEqual({ ...PLAIN_SHOT, gun: "smg", speed: 900, homing: 2, color });
  });

  it("tells ways finely and in few bytes", () => {
    const way = { x: Math.cos(1.234), y: Math.sin(1.234) };
    const writer = new Writer();
    const back = through(way) as typeof way;

    writeValue(writer, TONGUE, way);
    expect(writer.length).toBe(3);
    expect(Math.hypot(back.x - way.x, back.y - way.y)).toBeLessThan(0.0001);
  });

  it("knows nothing that isn't in the game", () => {
    const writer = new Writer();

    writer.u8(11);
    writer.count(3);
    writeValue(writer, TONGUE, "constructor");
    expect(() => readValue(new Reader(writer.bytes), TONGUE)).toThrow(RangeError);
  });
});

describe("what a town for several holds", () => {
  it("is whatever any of them unlocked", () => {
    const stock = (locked: string[], fresh: string[]) => ({ locked: new Set(locked), fresh }) as unknown as typeof FULL_STOCK;

    expect(pooled([stock(["a", "b", "c"], ["x"]), stock(["b", "c", "d"], ["y", "x"])])).toEqual(stock(["b", "c"], ["x", "y"]));
    expect(pooled([])).toEqual(FULL_STOCK);
  });
});

describe("a session", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts once everyone's town stands, or without whoever takes too long", () => {
    const { host, others, pass } = sessionOf(1);

    expect(host.party.ready).toBe(false);
    pass(4);
    expect(host.party.ready).toBe(true);

    const [end, silent] = loopback();
    const late = new HostParty(1, [PROFILE, PROFILE], [new Line(end, 1000)], TONGUE);

    silent.listen({ quick: () => {}, sure: () => {}, closed: () => {} });
    late.begin(host.stage);
    expect(late.ready).toBe(false);
    vi.advanceTimersByTime(25_000);
    expect(late.ready).toBe(true);
    expect(others).toHaveLength(1);
  });

  it("has a guest's player where the host has them, without ever being moved back", () => {
    const { host, others: [guest], asked, pass } = sessionOf(1);
    const { pos } = guest?.stage.seats[1]?.player ?? {};

    pass(20);
    asked.x = 1;

    const before = pos?.x ?? 0;

    pass(1);
    // At once, without waiting for the host.
    expect(pos?.x).toBeGreaterThan(before);
    pass(100);

    const owed = guest?.party.owed;

    expect(Math.hypot(owed?.x ?? 9, owed?.y ?? 9)).toBeLessThan(0.05);
    asked.x = 0;
    pass(30);
    expect(host.stage.seats[1]?.player.pos.x).toBeCloseTo(pos?.x ?? 0, 0);
  });

  it("puts right a player the host moved", () => {
    const { host, others: [guest], pass } = sessionOf(1);

    pass(20);
    host.stage.seats[1]?.player.pos.setTo(190, 130);
    pass(80);

    const { x, y } = guest?.stage.seats[1]?.player.pos ?? {};

    expect(x).toBeCloseTo(190, 0);
    expect(y).toBeCloseTo(130, 0);
  });

  it("tells every guest what changed in the town, and each what's theirs", () => {
    const { host, others, pass } = sessionOf(2);

    host.doors.set(3, "open");
    pass(20);
    host.purse[1] = 50;
    host.purse[2] = 70;
    host.doors.set(4, "open");
    pass(20);

    expect(others.map(({ doors }) => [...doors.keys()])).toEqual([[3, 4], [3, 4]]);
    expect(others.map(({ purse, party }) => purse[party.here])).toEqual([50, 70]);

    host.doors.delete(3);
    pass(20);
    expect(others.map(({ doors }) => [...doors.keys()])).toEqual([[4], [4]]);
  });

  it("shows what lies about only as late as those who dropped it", () => {
    const { host, others: [guest], pass } = sessionOf(1);

    pass(40);
    host.doors.set(1, "open");
    host.drops.set(1, "coin");

    // Told of after three frames at most, and there 40 ms later.
    pass(6);
    expect(guest?.doors.has(1)).toBe(true);
    expect(guest?.drops.has(1)).toBe(false);
    pass(12);
    expect(guest?.drops.has(1)).toBe(true);
  });

  it("tells a guest of what happened near them, but not of what they saw coming or what's another's alone", () => {
    const { host, others: [guest, other], pass } = sessionOf(2);
    const near = { x: 150, y: 100 };

    pass(20);
    host.party.tell({ id: "clink", seat: 0, about: [near] });
    host.party.tell({ id: "clink", seat: 0, about: [{ x: 9000, y: 0 }] });
    host.party.tell({ id: "clink", seat: 1, about: [near], foretold: true });
    host.party.tell({ id: "strike", seat: 1, about: [true], foretold: false });
    host.party.tell({ id: "roundCleared", seat: 0, about: [] });
    host.party.tell({ id: "kill", seat: 0, about: [new FarZombie(4)] });
    pass(30);

    expect(guest?.played.map(({ id, seat }) => [id, seat])).toEqual([["strike", 1], ["clink", 0], ["roundCleared", 0]]);
    expect(other?.played.map(({ id, seat }) => [id, seat])).toEqual([["clink", 0], ["clink", 1], ["roundCleared", 0]]);
  });

  it("shows a guest everyone but their own player as they were told of", () => {
    const { others: [guest], pass } = sessionOf(2);

    pass(30);
    expect(new Set(guest?.shown)).toEqual(new Set([0, 1, 2]));
    // Their own only for how they stand, once a snapshot.
    expect((guest?.shown.filter(seat => seat === 1).length ?? 0) * 2).toBeLessThan(guest?.shown.filter(seat => seat === 0).length ?? 0);
  });

  it("has a guest who went silent stand still, and one who's gone too", () => {
    const { host, others: [guest], asked, pass } = sessionOf(1);
    const { 1: seat } = host.stage.seats;

    pass(20);
    asked.x = 1;
    pass(10);
    guest?.line.close();
    pass(60);

    const { x } = seat?.player.pos ?? {};

    pass(20);
    expect(seat?.player.pos.x).toBe(x);
  });

  it("hangs up on whoever sends nonsense", () => {
    const { host, others: [guest], pass } = sessionOf(1);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    pass(10);
    guest?.line.quick(new Uint8Array([TALKS.orders, 1, 255, 255]));
    pass(10);
    expect(guest?.line.open).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    // The run goes on for the others.
    expect(host.party.ready).toBe(true);
    warn.mockRestore();
  });
});
