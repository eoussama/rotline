import type { TBox, TVec } from "../core/vec";
import type { TAsk, THostParty, TStage } from "../systems/company";
import type { TCue, TFlight } from "../systems/cues";
import type { TPlayerLook } from "../systems/looks";
import type { Seat, TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TLedgerNews } from "./ledger";
import type { Line } from "./line";
import type { TTongue } from "./values";

import { Zombie } from "../actors/characters/zombie";
import { closestInBox, distance } from "../core/vec";
import { CUES, isMomentous, isSpot, placeOf } from "../systems/cues";
import { STILL } from "../systems/seat";
import { countsOf, revise } from "../systems/spent";
import { Writer } from "./bytes";
import { LedgerTeller } from "./ledger";
import { TALKS } from "./line";
import { OrderQueue } from "./order-queue";
import { readOrders } from "./orders";
import { writeSnapshot } from "./snapshot";
import { FarZombie } from "./tongue";
import { writeValue } from "./values";



/**
 * How often guests are told what: where everything is, what happened and changed, in milliseconds, and how
 * their run went so far, in as many tellings of that. How many tellings it takes to look through all of the
 * town for what changed. How far around where a guest looks they're told of zombies, and of what happens,
 * in pixels. How far back their shots may strike, in milliseconds. How large a screen of theirs may be, and
 * how far from its middle they may be, in pixels. And how many bytes may wait to be sent to them before
 * where things are is left out. How long the run waits for everyone's town to stand, in milliseconds: anyone
 * slower joins it under way.
 */
const RULES = { snapshots: 50, talks: 15, stats: 60, shares: 3, bodies: 2048, cues: 2600, lag: 350, screen: 4096, stray: 1600, jam: 60_000, patience: 20_000 } as const;

/**
 * Something that happened, as it was the moment it did.
 */
interface TTold {
  readonly told: TCue | TFlight;
  /** Where, or `null` for what's everywhere */
  readonly at: TVec | null;
  /** What it's about, with what may change or go since kept as it was */
  readonly about: readonly unknown[];
}

/**
 * One guest, as the host sees them.
 */
interface TGuest {
  readonly seat: number;
  readonly line: Line;
  readonly queue: OrderQueue;
  /** What their screen shows, once they said */
  view: TBox | null;
  /** Whether their town stands, and they can be told what changes in it */
  ready: boolean;
  /** Tells them what's theirs alone, once they're ready */
  own: LedgerTeller | null;
}

/**
 * Keeps what a cue tells as it was the moment it was told.
 *
 * @param value What it tells
 * @returns It, with a zombie by its tag and a spot that may move by where it was
 */
function kept(value: unknown): unknown {
  if (value instanceof Zombie) {
    return new FarZombie(value.tag % 0x10000);
  }

  if (Array.isArray(value)) {
    return value.map(kept);
  }

  return isSpot(value) && Object.keys(value).length !== 2 ? { x: value.x, y: value.y } : value;
}

/**
 * Describes a player as others see them.
 *
 * @param seat Their seat
 * @returns What they look like
 */
function lookOf(seat: Seat): TPlayerLook {
  const { id, player, companion, standing } = seat;

  return {
    ...player.seen,
    seat: id,
    standing: standing.state,
    bleed: standing.state === "down" ? standing.bleed : 0,
    helped: standing.state === "down" ? standing.helped : 0,
    pet: companion.seen,
  };
}

/**
 * The end of a game with others that runs it: it has their orders carried out, and tells them what came of
 * them and of everything else.
 */
export class HostParty implements THostParty {
  readonly here = 0;
  readonly follows = false;
  readonly live = true;
  readonly profiles: readonly TProfile[];
  readonly #run: number;
  readonly #tongue: TTongue;
  readonly #guests: readonly TGuest[];
  #stage: TStage | null = null;
  #shared: LedgerTeller | null = null;
  #cues: TTold[] = [];
  #begun = 0;
  #snapshotAt = 0;
  #talkAt = 0;
  #talks = 0;

  /**
   * Readies one for a run.
   *
   * @param run What number the run is, which tells its messages from those of the last one
   * @param profiles What everyone brings, by seat, the host's own first
   * @param lines The connection to each guest, by seat, the first of them in seat 1
   * @param tongue What messages are written in
   */
  constructor(run: number, profiles: readonly TProfile[], lines: readonly Line[], tongue: TTongue) {
    this.#run = run % 0x100;
    this.#tongue = tongue;
    this.profiles = profiles;
    this.#guests = lines.map((line, index): TGuest => ({ seat: index + 1, line, queue: new OrderQueue(), view: null, ready: false, own: null }));

    for (const guest of this.#guests) {
      guest.line.on(TALKS.orders, reader => this.#ask(guest, reader));
      guest.line.on(TALKS.ready, (reader) => {
        guest.ready ||= reader.u8() === this.#run;
      });
    }
  }

  /**
   * Whether everyone's town stands, or has had the time to.
   *
   * @returns Whether the run can go on
   */
  get ready(): boolean {
    return this.#guests.every(({ line, ready }) => ready || !line.open) || performance.now() - this.#begun > RULES.patience;
  }

  /**
   * Tells how long nothing has been heard from a player.
   *
   * @param seat Their seat
   * @returns How long, in milliseconds, or `Infinity` once they're gone
   */
  silence(seat: number): number {
    const line = this.#guests[seat - 1]?.line;

    return seat === this.here ? 0 : line?.open ? line.silence : Infinity;
  }

  /**
   * Takes over once the run is set up.
   *
   * @param stage What of the run guests are told of
   */
  begin(stage: TStage): void {
    this.#stage = stage;
    this.#begun = performance.now();
    this.#shared = new LedgerTeller(stage.ledger.shared);
    stage.turn.lags.push(...this.profiles.map(() => 0));
  }

  /**
   * Takes what a guest has their player do.
   *
   * @param guest The guest
   * @param reader Their message
   */
  #ask(guest: TGuest, reader: Reader): void {
    if (reader.u8() !== this.#run) {
      return;
    }

    const left = reader.whole();
    const top = reader.whole();

    guest.view = { left, top, right: left + Math.min(RULES.screen, reader.u16()), bottom: top + Math.min(RULES.screen, reader.u16()) };
    guest.queue.add(readOrders(reader, guest.queue.newest, performance.now()));
  }

  /**
   * Lists what a guest has their player do this frame.
   *
   * @param seat Their seat
   * @param own The frame's seconds
   * @param seconds The seconds the world goes on for
   * @returns The orders, and what their screen shows
   */
  ask(seat: Seat, own: number, seconds: number): TAsk {
    const guest = this.#guests[seat.id - 1];

    if (!guest?.line.open) {
      return { orders: [{ ...STILL, own, seconds }], view: seat.view };
    }

    const taken = guest.queue.take(own);
    const last = taken.at(-1);

    if (last && this.#stage) {
      this.#stage.turn.lags[seat.id] = Math.min(RULES.lag, Math.max(0, performance.now() - last.seen));
    }

    const pace = own > 0 ? seconds / own : 1;
    const orders = taken.map(({ seq, order }) => ({ ...order, seconds: order.own * pace, seq }));

    return { orders: orders.length === 0 && guest.queue.silent ? [{ ...STILL, own, seconds }] : orders, view: this.#viewOf(guest, seat) };
  }

  /**
   * Works out what a guest's screen shows, by their word as long as it can be.
   *
   * @param guest The guest
   * @param seat Their seat
   * @returns The rectangle, in pixels
   */
  #viewOf(guest: TGuest, seat: Seat): TBox {
    const { view } = guest;

    if (!view) {
      return seat.view;
    }

    const watched = seat.standing.state === "out" ? this.#stage?.seats ?? [seat] : [seat];

    return watched.some(({ player }) => distance(closestInBox(player.pos, view), player.pos) < RULES.stray) ? view : seat.view;
  }

  /**
   * Notes something that happened, to tell the guests.
   *
   * @param told What
   */
  tell(told: TCue | TFlight): void {
    if (this.#guests.length > 0) {
      const { id, seat, about } = told;
      const flight = id === "fired" || id === "lobbed" || id === "reacted";
      const place = placeOf(about);
      const everywhere = !flight && (isMomentous({ ...told, id }) || (CUES[id] === "all" && !place));

      this.#cues.push({ told, at: everywhere ? null : place ?? this.#stage?.seats[seat]?.player.pos ?? null, about: about.map(kept) });
    }
  }

  /**
   * Tells the guests how things are after a frame.
   */
  report(): void {
    const now = performance.now();
    const stage = this.#stage;
    const over = stage?.over() === true;

    if (!stage) {
      return;
    }

    if (now >= this.#talkAt || over) {
      this.#talkAt = now + RULES.talks;
      this.#talk(stage, now, over);
    }

    if (now >= this.#snapshotAt) {
      // A frame that came late doesn't have the next ones come early.
      this.#snapshotAt = Math.max(this.#snapshotAt + RULES.snapshots, now + RULES.snapshots / 2);
      this.#show(stage, now);
    }
  }

  /**
   * Tells the guests what happened and what changed.
   *
   * @param stage What there is to tell of
   * @param now When it is
   * @param over Whether the run is, and this is the last of it
   */
  #talk(stage: TStage, now: number, over: boolean): void {
    const cues = this.#cues;
    const names = [...stage.ledger.shared.keys()].filter((_, index) => over || index % RULES.shares === this.#talks % RULES.shares);
    const news = this.#shared?.news(names) ?? [];
    const reckoned = over || this.#talks % RULES.stats === 0;

    this.#cues = [];
    this.#talks += 1;

    for (const guest of this.#guests) {
      if (guest.ready && guest.line.open) {
        this.#talkTo(stage, guest, now, cues, news, reckoned);
      }
    }
  }

  /**
   * Tells one guest what happened and what changed.
   *
   * @param stage What there is to tell of
   * @param guest The guest
   * @param now When it is
   * @param cues What happened
   * @param news What changed for everyone
   * @param reckoned Whether it's time to tell how their run went so far
   */
  #talkTo(stage: TStage, guest: TGuest, now: number, cues: readonly TTold[], news: readonly TLedgerNews[], reckoned: boolean): void {
    const { seat, line } = guest;
    const { ledger, turn } = stage;
    const heard = cues.filter(cue => this.#concerns(cue, guest, stage)).map(({ told: { id, seat: of }, about }) => [id, of, ...about]);
    // One who's only just ready is told everything.
    const shared = guest.own ? news : this.#shared?.whole() ?? [];
    const own = guest.own ??= new LedgerTeller(ledger.own);
    const mine = turn.as(seat, () => own.news([...ledger.own.keys()].filter(name => reckoned || name !== "stats")));

    if (heard.length === 0 && shared.length === 0 && mine.length === 0) {
      return;
    }

    const writer = new Writer();

    writer.u8(TALKS.talk);
    writer.u8(this.#run);
    writer.u32(now);
    writeValue(writer, this.#tongue, [heard, [...shared, ...mine]]);
    line.sure(writer.bytes);
  }

  /**
   * Says whether a guest is told of something that happened.
   *
   * @param cue What happened
   * @param guest The guest
   * @param stage Who's where
   * @returns Whether they are: not of what they saw coming, what's another's alone, or what's too far off
   */
  #concerns(cue: TTold, guest: TGuest, stage: TStage): boolean {
    const { told: { id, seat, foretold }, at } = cue;
    const mine = seat === guest.seat;

    if (mine) {
      return !foretold;
    }

    if (id === "reacted" || (id !== "fired" && id !== "lobbed" && CUES[id] === "own")) {
      return false;
    }

    const eyes = this.#eyesOf(guest, stage);

    return !at || !eyes || distance(at, eyes) < RULES.cues;
  }

  /**
   * Finds where a guest looks.
   *
   * @param guest The guest
   * @param stage Who's where
   * @returns The middle of their screen, in pixels
   */
  #eyesOf(guest: TGuest, stage: TStage): TVec | null {
    const seat = stage.seats[guest.seat];

    if (!seat) {
      return null;
    }

    const { left, top, right, bottom } = seat.view;

    return seat.standing.state === "out" ? { x: (left + right) / 2, y: (top + bottom) / 2 } : { x: seat.player.pos.x, y: seat.player.pos.y };
  }

  /**
   * Tells the guests where everything is.
   *
   * @param stage What there is to tell of
   * @param now When it is
   */
  #show(stage: TStage, now: number): void {
    const { seats, horde, turn } = stage;
    const players = seats.map(lookOf);
    const speed = stage.speed();

    for (const guest of this.#guests) {
      const { line, queue } = guest;
      const seat = seats[guest.seat];
      const near = this.#eyesOf(guest, stage);

      if (seat && near && guest.ready && line.open && line.waiting < RULES.jam) {
        const spent = turn.as(guest.seat, () => ({ rev: revise(seat), counts: countsOf(seat) }));
        const snapshot = { time: now, ack: queue.last, speed, alive: horde.count, near, core: seat.player.core, spent, players, bodies: horde.looks(near, RULES.bodies) };

        writeSnapshot([TALKS.snapshot, this.#run], snapshot).forEach(piece => line.quick(piece));
      }
    }
  }
}
