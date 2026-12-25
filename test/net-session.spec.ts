import type { TLedger } from "../src/core/ledger";
import type { TStage } from "../src/systems/company";
import type { TCue, TFlight } from "../src/systems/cues";
import type { Seat, TOrder, TProfile } from "../src/systems/seat";

import { Color } from "excalibur";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOT } from "../src/actors/bullet";
import { ARMORY } from "../src/content/armory";
import { FULL_STOCK, pooled } from "../src/core/armory";
import { UP } from "../src/core/downs";
import { ledgerSection } from "../src/core/ledger";
import { createLoadout } from "../src/core/loadout";
import { Turn } from "../src/core/turn";
import { Reader, Writer } from "../src/net/bytes";
import { GuestParty } from "../src/net/guest";
import { HostParty } from "../src/net/host";
import { Line, TALKS } from "../src/net/line";
import { parcel, Unpacker } from "../src/net/parcels";
import { FarZombie, gameTongue } from "../src/net/tongue";
import { readValue, writeValue } from "../src/net/values";
import { STILL } from "../src/systems/seat";
import { loopback } from "./fixtures/loopback";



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
  const scars = new Map<number, string>();
  const purse = Array.from<number>({ length: count }).fill(0);
  const tallies = Array.from({ length: count }, () => new Map<string, number>());
  const played: (TCue | TFlight)[] = [];
  const shown: number[] = [];
  const run = { over: false, growing: false };
  const came: string[] = [];
  const section = (what: Map<number, string>, mends = true) => ledgerSection<string>({
    list: () => [...what],
    put: (key, value) => {
      what.set(Number(key), value);

      return true;
    },
    ...(mends && { drop: key => what.delete(Number(key)) }),
  });
  const shared: TLedger = new Map([["doors", section(doors)], ["pickups", section(drops)], ["scars", section(scars, false)]]);
  const own: TLedger = new Map([["score", ledgerSection<number>({
    list: () => [[0, purse[turn.seat] ?? 0]],
    put: (_, value) => {
      purse[turn.seat] = value;

      return true;
    },
  })], ["stats", ledgerSection<number>({
    list: () => [...tallies[turn.seat] ?? []],
    put: (key, value) => {
      tallies[turn.seat]?.set(String(key), value);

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
      stamina: [1, 0, 0, 0, 0],
      health: { current: 100, max: 100 },
      get core() {
        return { at: { x: pos.x, y: pos.y }, health: 100, sinceDamage: 1 };
      },
      get seen() {
        return { at: { x: pos.x, y: pos.y }, facing: 0, pose: "idle", health: 1, gun: "pistol", level: 1, evolved: false, melee: "knife", sawing: false, carrying: false, guarded: false, burning: false };
      },
      settle: () => {},
    };

    return { id, away: false, profile: PROFILE, player, companion: { seen: null }, ability: { charge: 0 }, hammer: { grip: 0 }, arsenal: { tank: 0, loadout: createLoadout() }, standing: UP, rev: 0, fittings: null, view: { left: 0, top: 0, right: 960, bottom: 540 } } as unknown as Seat;
  });
  const stage: TStage = {
    turn,
    seats,
    horde: { count: 0, looks: () => [], follow: () => {}, byId: () => null } as unknown as TStage["horde"],
    driving: { going: [], foreseen: [], core: () => null, riding: () => null, follow: () => {} } as unknown as TStage["driving"],
    ledger: { shared, own },
    speed: () => 1,
    over: () => run.over,
    healthOf: () => 1,
    play: cue => played.push(cue),
    show: ({ seat }) => shown.push(seat),
    heel: () => {},
    nudge: (to) => {
      seats[here]?.player.pos.setTo(to.x, to.y);

      return to;
    },
    leapt: () => came.push("leapt"),
    entered: () => came.push("entered"),
    settled: () => !run.growing,
    admit: async (seat, { survivor }, anew, still) => {
      if (!still()) {
        return false;
      }

      came.push(`${seat} ${survivor} ${anew ? "anew" : "back"}`);

      return !run.over;
    },
  };

  Object.assign(turn, { here, seat: here, follows });

  return { stage, doors, drops, scars, purse, tallies, played, shown, run, came };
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
 * @param brought What the last of them brings
 * @returns All of it
 */
function sessionOf(guests: number, brought = PROFILE) {
  const links = Array.from({ length: guests }, () => loopback({ delay: 40, jitter: 0, loss: 0 }));
  const profiles = Array.from<TProfile>({ length: guests + 1 }).fill(PROFILE);
  const comers = links.map(([link], index) => ({ seat: index + 1, who: `${index + 1}`, profile: index + 1 === guests ? brought : PROFILE, line: new Line(link, 0x10000) }));
  const host = { party: new HostParty({ run: 1, here: 0, profiles: [PROFILE], guests: comers }, TONGUE), ...stageOf(guests + 1, 0, false) };
  const others = links.map(([, link], index) => {
    const line = new Line(link, 0x100000);

    return { line, party: new GuestParty({ run: 1, here: index + 1, late: false, again: false, astray: () => {}, profiles, pool: FULL_STOCK }, line, TONGUE), ...stageOf(guests + 1, index + 1, true) };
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
        if (party.heed(0.016) !== null && party.ready) {
          walk(stage.seats[party.here], party.order({ ...STILL, input: { ...STILL.input, move: { x: asked.x, y: 0 } }, own: 0.016, seconds: 0.016 }));
          party.sent();
        }
      }
    }
  };

  host.party.begin(host.stage);
  others.forEach(({ party, stage }) => party.begin(stage));

  return { host, others, asked, pass, links };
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

    return readValue(new Reader(writer.bytes), TONGUE, true);
  };

  it("carries the game's own things across", () => {
    const color = new Color(12, 200, 7, 1);
    const unlocks = ARMORY.map(({ key }) => key);

    expect(through(unlocks)).toEqual(unlocks);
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
    writer.count(9);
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
    const late = new HostParty({ run: 1, here: 0, profiles: [PROFILE], guests: [{ seat: 1, who: "1", profile: PROFILE, line: new Line(end, 1000) }] }, TONGUE);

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

  it("knows who's there: those heard from lately, and those who dropped out a moment ago, but none who left", () => {
    const { host: { party }, others: [guest, other], pass } = sessionOf(2);
    const there = (): boolean[] => [0, 1, 2, 3].map(seat => party.there(seat));

    pass(20);
    expect(there()).toEqual([true, true, true, false]);
    other?.line.close();
    pass(5);
    expect(there()).toEqual([true, true, true, false]);
    pass(8000 / 16);
    expect(there()).toEqual([true, true, false, false]);

    // One whose page went out of sight for long is back once it shows again.
    const heed = vi.spyOn(guest?.party ?? { heed: () => null }, "heed").mockReturnValue(null);

    pass(11_000 / 16);
    expect(there()).toEqual([true, false, false, false]);
    heed.mockRestore();
    pass(20);
    expect(there()).toEqual([true, true, false, false]);
  });

  it("lets someone in while the run is on, once they've caught up with it", async () => {
    const { host, others: [guest], pass } = sessionOf(1);

    pass(20);
    host.doors.set(3, "open");
    pass(200);

    const lis: TProfile = { ...PROFILE, survivor: "lis" };
    const [end, theirs] = loopback({ delay: 40, jitter: 0, loss: 0 });
    const { profiles = [], back } = await host.party.admit({ seat: 2, who: "late", profile: lis, line: new Line(end, 0x10000) }) ?? {};

    expect(profiles.map(profile => profile?.survivor)).toEqual(["sam", "sam", "lis"]);
    expect(back).toBe(false);
    expect(host.came).toEqual(["2 lis anew"]);

    const late = { party: new GuestParty({ run: 1, here: 2, late: true, again: false, astray: () => {}, profiles, pool: host.party.pool }, new Line(theirs, 0x100000), TONGUE), ...stageOf(3, 2, true) };
    const seat = { ...host.stage.seats[1], id: 2, away: true, player: { ...stageOf(3, 2, false).stage.seats[2]?.player, dead: false } } as unknown as Seat;
    const both = (frames: number): void => {
      for (let frame = 0; frame < frames; frame++) {
        pass(1);
        late.party.heed(0.016);
      }
    };

    (host.stage.seats as Seat[]).push(seat);
    late.run.growing = true;
    late.party.begin(late.stage);
    host.party.tell({ id: "roundCleared", seat: 0, about: [] });
    both(30);
    // Told everything, but not in before their town stands.
    expect([...late.doors.keys()]).toEqual([3]);
    expect(late.party.ready).toBe(false);
    expect(host.party.there(2)).toBe(false);
    late.run.growing = false;
    both(10);
    expect(host.party.there(2)).toBe(true);
    seat.away = false;
    both(20);
    expect(late.party.ready).toBe(true);
    expect(late.came).toEqual(["entered"]);
    expect(late.played).toEqual([]);
    // It's nothing to anyone else.
    expect(guest?.party.ready).toBe(true);
  });

  it("doesn't take a newcomer for whoever had their seat, nor for being there before they are", async () => {
    const { host, others: [guest], pass } = sessionOf(1);
    const [end] = loopback({ delay: 40, jitter: 0, loss: 0 });
    const line = new Line(end, 1000);

    pass(20);
    guest?.line.close();
    pass(5);
    // Whoever dropped out may be back any moment.
    expect(host.party.there(1)).toBe(true);
    await host.party.admit({ seat: 1, who: "new", profile: PROFILE, line });
    expect(host.party.there(1)).toBe(false);
    line.close();
    pass(5);
    expect(host.party.there(1)).toBe(false);
  });

  it("leaves a seat to whoever had it when a newcomer is gone before they're let in", async () => {
    const { host, others: [guest], pass } = sessionOf(1);
    const line = new Line(loopback()[0], 1000);

    pass(20);
    guest?.line.close();
    pass(5);
    line.close();
    pass(5);
    expect(await host.party.admit({ seat: 1, who: "new", profile: { ...PROFILE, survivor: "nia" }, line })).toBeNull();
    expect(host.came).toEqual([]);

    const { back } = await host.party.admit({ seat: 1, who: "1", profile: PROFILE, line: new Line(loopback()[0], 1000) }) ?? {};

    expect(back).toBe(true);
  });

  it("has whoever dropped out go on as who they were, and no one else", async () => {
    const { host, others: [guest], pass } = sessionOf(1);
    const again = async (who: string): Promise<string | undefined> => {
      const admitted = await host.party.admit({ seat: 1, who, profile: { ...PROFILE, survivor: "nia" }, line: new Line(loopback()[0], 1000) });

      return admitted?.profiles[1]?.survivor;
    };

    pass(20);
    guest?.line.close();
    pass(5);
    // Their place is held for a moment, so nobody sees them go.
    expect(await again("1")).toBe("sam");
    expect(host.came).toEqual([]);
    Object.assign(host.stage.seats[1] ?? {}, { away: true });
    expect(await again("1")).toBe("sam");
    expect(await again("someone")).toBe("nia");
    expect(host.came).toEqual(["1 sam back", "1 nia anew"]);
    host.run.over = true;
    expect(await again("someone")).toBeUndefined();
  });

  /**
   * Has the host of three drop out, and the first guest take the run over with the other on their way back to it.
   *
   * @param gone Who the other plays as if they had long dropped out by then, or `null` when they were still there
   * @returns All of it, and a way to have the other come back
   */
  function takeoverOf(gone: TProfile | null = null) {
    const { host, others: [heir, other], pass } = sessionOf(2, gone ?? PROFILE);

    if (!heir || !other) {
      throw new Error("There's no one to take over");
    }

    host.doors.set(3, "open");
    host.scars.set(1, "deep");
    host.purse[2] = 70;
    pass(150);

    if (gone) {
      other.line.close();
      pass(10_000 / 16);
      // Whoever takes over may never have seen them, and only has the host's word on who they are.
      [host, heir].forEach(({ stage }) => Object.assign(stage.seats[2] ?? {}, { away: true }));
      pass(100);
    }

    host.party.cede();
    heir.line.close();
    other.line.close();

    const { profiles, ...from } = heir.party.known;
    const led = new HostParty({ run: 1, here: 1, profiles, guests: [], from: { ...from, awaited: gone ? [] : [2] } }, TONGUE);
    const astray = vi.fn();

    heir.stage.turn.follows = false;
    heir.stage.turn.lags.length = 0;
    led.recognize(2, "2");
    led.begin(heir.stage);

    const comeBack = async (frames: number): Promise<GuestParty> => {
      const [end, theirs] = loopback({ delay: 40, jitter: 0, loss: 0 });
      const admitted = await led.admit({ seat: 2, who: "2", profile: PROFILE, line: new Line(end, 0x10000) });
      const again = new GuestParty({ run: 1, here: 2, late: true, again: admitted?.back === true, astray, profiles, pool: from.pool }, new Line(theirs, 0x100000), TONGUE);

      again.begin(other.stage);

      for (let frame = 0; frame < frames; frame++) {
        vi.advanceTimersByTime(16);
        led.report();
        again.heed(0.016);
      }

      return again;
    };

    return { host, heir, other, led, astray, comeBack };
  }

  it("goes on in place when the host drops out, with everyone as they were", async () => {
    const { host, heir, other, led, astray, comeBack } = takeoverOf();

    expect(host.party.held).toBe("apart");
    expect(led.held).toBe("gathering");
    expect(heir.purse).toEqual([0, 0, 70]);
    expect([0, 1, 2].map(seat => led.there(seat))).toEqual([false, true, true]);
    heir.doors.delete(3);
    heir.doors.set(5, "open");
    heir.scars.set(2, "fresh");

    const again = await comeBack(40);

    expect(led.held).toBeNull();
    expect(again.ready).toBe(true);
    expect(again.held).toBeNull();
    expect([...other.doors.keys()]).toEqual([5]);
    expect([...other.scars.keys()]).toEqual([1, 2]);
    // They never left, so they don't turn up anywhere anew.
    expect(other.came).toEqual([]);
    expect(astray).not.toHaveBeenCalled();
  });

  it("gives someone who dropped out before the host changed what they had, once they're back", async () => {
    const { heir, led } = takeoverOf({ ...PROFILE, survivor: "lis" });

    expect(led.there(2)).toBe(false);

    const { back, profiles: brought } = await led.admit({ seat: 2, who: "2", profile: PROFILE, line: new Line(loopback()[0], 0x10000) }) ?? {};

    expect(back).toBe(true);
    expect(brought?.[2]?.survivor).toBe("lis");
    expect(heir.came).toEqual(["2 lis back"]);
    expect(heir.purse).toEqual([0, 0, 70]);
  });

  it("tells whoever comes in what those who are gone had, for them to have it back whoever hosts by then", async () => {
    const lis: TProfile = { ...PROFILE, survivor: "lis" };
    const { heir, led } = takeoverOf(lis);
    const [end, theirs] = loopback({ delay: 40, jitter: 0, loss: 0 });

    await led.admit({ seat: 0, who: "0", profile: PROFILE, line: new Line(end, 0x10000) });

    const { stage } = stageOf(3, 0, true);
    const next = new GuestParty({ run: 1, here: 0, late: true, again: false, astray: () => {}, profiles: led.profiles, pool: led.pool }, new Line(theirs, 0x100000), TONGUE);

    Object.assign(stage.seats[2] ?? {}, { away: true });
    next.begin(stage);

    for (let frame = 0; frame < 200; frame++) {
      vi.advanceTimersByTime(16);
      led.report();
      next.heed(0.016);
    }

    expect(heir.stage.seats[2]?.away).toBe(true);
    expect(next.known.spares.has(2)).toBe(true);
    expect(next.known.profiles[2]?.survivor).toBe("lis");
  });

  it("has a guest whose town can't go back to how it is come into the run anew", async () => {
    const { other, astray, comeBack } = takeoverOf();

    // Told of by the old host alone, before anyone else heard of it.
    other.scars.set(9, "elsewhere");

    const again = await comeBack(40);

    expect(astray).toHaveBeenCalledOnce();
    expect(again.held).toBe("apart");
  });

  it("tells a guest who had too much on its way to them what everyone has all over again", () => {
    const { host, others: [heir], pass, links: [[link] = []] } = sessionOf(2);

    host.purse[2] = 70;
    pass(150);

    const jam = vi.spyOn(link ?? { waiting: 0 }, "waiting", "get").mockReturnValue(100_000);

    host.purse[2] = 90;
    pass(150);
    expect([...heir?.party.known.spares.get(2)?.news.values() ?? []]).toEqual([["score", 0, 70, null]]);
    jam.mockRestore();
    pass(150);
    expect([...heir?.party.known.spares.get(2)?.news.values() ?? []]).toEqual([["score", 0, 90, null]]);
  });

  it("tells of all a newcomer has at once, and of nothing left by whoever had their seat", async () => {
    const { host, others: [heir, other], pass } = sessionOf(2);
    const known = () => heir?.party.known.spares.get(2);

    host.tallies[2]?.set("kills", 5);
    pass(400);
    expect([...known()?.news.keys() ?? []]).toEqual(["score 0", "stats kills"]);
    other?.line.close();
    pass(10_000 / 16);
    await host.party.admit({ seat: 2, who: "new", profile: { ...PROFILE, survivor: "nia" }, line: new Line(loopback()[0], 0x10000) });
    host.tallies[2]?.clear();
    host.tallies[2]?.set("helps", 1);
    // What they have to themselves is told every second.
    pass(70);
    expect([...known()?.news.keys() ?? []]).toEqual(["score 0", "stats helps"]);
    expect(known()?.profile.survivor).toBe("nia");
  });

  it("goes on without whoever doesn't come back in time", () => {
    const { heir, led } = takeoverOf();

    led.report();
    expect(led.held).toBe("gathering");
    vi.advanceTimersByTime(8100);
    led.report();
    expect(led.held).toBeNull();
    expect(led.there(2)).toBe(false);
    expect(led.alone).toBe(true);
    expect(heir.came).toEqual([]);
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
