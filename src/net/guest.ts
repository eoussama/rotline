import type { TNullable } from "@eoussama/core";
import type { TStock } from "../core/armory";
import type { TVec } from "../core/vec";
import type { TGuestParty, THold, TStage } from "../systems/company";
import type { TCue, TFlight } from "../systems/cues";
import type { TSentProfile } from "../systems/profiles";
import type { Seat, TOrder, TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TLedgerNews } from "./ledger";
import type { Line } from "./line";
import type { TMirrored } from "./mirror";
import type { TSentOrder } from "./orders";
import type { TSnapshotPiece } from "./snapshot";
import type { TSpare, TSpares } from "./spares";
import type { TTongue } from "./values";

import { isDefined, tryCatchSync } from "@eoussama/core";
import { add } from "../core/vec";
import { readProfile } from "../systems/profiles";
import { countsOf, putRight } from "../systems/spent";
import { Writer } from "./bytes";
import { CarReckoning } from "./course";
import { LedgerKeeper } from "./ledger";
import { TALKS } from "./line";
import { Mirror } from "./mirror";
import { tidyOrder, writeOrders } from "./orders";
import { Playout } from "./playout";
import { Reckoning } from "./reckoning";
import { readSnapshotPiece } from "./snapshot";
import { spareAfter } from "./spares";
import { FarPlayer, FarZombie } from "./tongue";
import { readValue } from "./values";



/**
 * How often the host is told what this player does, in milliseconds, and how many of their latest orders are
 * told again each time until it's known they came. And how long ago something may have happened to still be
 * shown, in milliseconds, and how many such things wait at most: after a while away, it would all come at once.
 * And how long there may be no word from the host before the run stands still, in milliseconds: anything done
 * past that would only be undone.
 */
const RULES = { orders: 15, again: 40, stale: 1500, cues: 1000, quiet: 3000 } as const;

/**
 * What a guest is told of a run as they go on it.
 */
export type TGuestRun = Pick<TGuestParty, "here" | "late" | "profiles" | "pool"> & {
  /** What number the run is, by the host */
  readonly run: number;
  /** Whether it's still there on this device, as it was when word of it stopped, for them to go on in place */
  readonly again: boolean;
  /** Called should it have come apart from the host's meanwhile, with no going on in place */
  readonly astray: () => void;
};

/**
 * What a guest knows of a run that whoever takes it over needs.
 */
export interface TKnownRun {
  /** What everyone who's there brings, by seat */
  readonly profiles: readonly TNullable<TProfile>[];
  readonly pool: TStock;
  readonly spares: TSpares;
}

/**
 * What of the town shows up only once those far away are shown doing what brought it, and what goes only
 * then. Everything else is so at once, for this player to run into or pay for.
 */
const LATE_PUTS: ReadonlySet<string> = new Set(["barrels", "pickups", "powers", "pools"]);
const LATE_DROPS: ReadonlySet<string> = new Set(["pieces", "defenses", "mines", "pools"]);

/**
 * Something the host told of that's still to come here.
 */
interface TDue<T> {
  /** The host's time it happened at, in milliseconds */
  readonly time: number;
  readonly what: T;
}

/**
 * The end of a game with others that follows it: this player's own does what they ask at once, and is put
 * right by the host's word, while everyone else and everything else is shown as the host told of it, a
 * moment ago.
 */
export class GuestParty implements TGuestParty {
  readonly here: number;
  readonly follows = true;
  readonly live = true;
  readonly late: boolean;
  readonly profiles: readonly TNullable<TProfile>[];
  readonly pool: TStock;
  readonly #run: number;
  readonly #line: Line;
  readonly #tongue: TTongue;
  readonly #playout = new Playout();
  readonly #mirror = new Mirror();
  readonly #reckoning = new Reckoning();
  readonly #course = new CarReckoning();
  /** The same for each car they ran into, by its map object */
  readonly #shoved = new Map<number, CarReckoning>();
  readonly #writer = new Writer();
  #stage: TStage | null = null;
  #keeper: LedgerKeeper | null = null;
  #cues: TDue<TCue | TFlight>[] = [];
  #news: TDue<TLedgerNews>[] = [];
  #head: TSnapshotPiece["head"] = null;
  /** Whether the host told of how the town is */
  #told = false;
  /** Whether the host was told that this player's town caught up with theirs */
  #caughtUp = false;
  /** Whether this player is in the run, by the host's word */
  #in = false;
  /** Whether the run is still here as it was when word of it stopped */
  readonly #again: boolean;
  /** All that's so by now, for a run that's still here, until it's made so */
  #whole: TNullable<readonly TLedgerNews[]> = null;
  readonly #astray: () => void;
  /** Whether what's here has come apart from what the host has */
  #lost = false;
  /** Whether the host has everyone wait, by what's shown by now */
  #waits = false;
  /** What each of the others has to themselves, by seat */
  readonly #spares = new Map<number, TSpare>();
  #seq = 0;
  #orders: TSentOrder[] = [];
  #sentAt = 0;

  /**
   * Readies one for a run.
   *
   * @param run What's known of it
   * @param line The connection to the host
   * @param tongue What messages are written in
   */
  constructor(run: TGuestRun, line: Line, tongue: TTongue) {
    this.#run = run.run % 0x100;
    this.here = run.here;
    this.late = run.late;
    this.profiles = run.profiles;
    this.pool = run.pool;
    this.#again = run.again;
    this.#astray = run.astray;
    this.#line = line;
    this.#tongue = tongue;

    line.on(TALKS.snapshot, (reader, bytes) => this.#hearSnapshot(reader, bytes));
    line.on(TALKS.talk, reader => this.#hearTalk(reader));
    line.on(TALKS.spares, reader => this.#hearSpares(reader));
  }

  /**
   * Whether this player is in the run, and can be played.
   *
   * @returns Whether they are, by the host's word
   */
  get ready(): boolean {
    return this.#in;
  }

  /**
   * What the run waits for: word from the host, or everyone's way back to whoever is the host now.
   *
   * @returns It, or `null` while the run goes on
   */
  get held(): TNullable<THold> {
    return this.#lost || this.silence() > RULES.quiet ? "apart" : this.#waits ? "gathering" : null;
  }

  /**
   * What's known here of the run, for this device to take it over with.
   *
   * @returns It
   */
  get known(): TKnownRun {
    // Whoever is gone may still come back to what they had, even one who went before this player came along.
    return { profiles: this.#stage?.seats.map(({ id, away, profile }) => this.#spares.get(id)?.profile ?? (away ? null : profile)) ?? [], pool: this.pool, spares: this.#spares };
  }

  /**
   * Tells how long nothing has been heard from the host, who speaks for everyone.
   *
   * @returns How long, in milliseconds, or `Infinity` once they're gone
   */
  silence(): number {
    return this.#line.open ? this.#line.silence : Infinity;
  }

  /**
   * How far off this player's own was from where the host had them, still to be put right.
   *
   * @returns How far, in pixels
   */
  get owed(): TVec {
    return this.#reckoning.owed;
  }

  /**
   * Takes over once the run is set up, and lets the host know.
   *
   * @param stage What of the run the host decides
   */
  begin(stage: TStage): void {
    this.#stage = stage;
    this.#keeper = new LedgerKeeper(new Map([...stage.ledger.shared, ...stage.ledger.own]));
    this.#line.sure(new Uint8Array([TALKS.ready, this.#run, 0]));
  }

  /**
   * Takes a piece of where everything is.
   *
   * @param reader The message
   * @param bytes All of it
   */
  #hearSnapshot(reader: Reader, bytes: Uint8Array): void {
    if (reader.u8() !== this.#run) {
      return;
    }

    const piece = readSnapshotPiece(bytes, reader);
    const newest = piece.head !== null && piece.time >= this.#mirror.newest;

    this.#playout.hear(piece.time, performance.now());
    this.#mirror.add(piece);

    if (newest) {
      this.#head = piece.head;
    }
  }

  /**
   * Takes what the others have to themselves.
   *
   * @param reader The message
   */
  #hearSpares(reader: Reader): void {
    if (reader.u8() !== this.#run) {
      return;
    }

    // Who someone is comes along when all of it is told from the start.
    for (const [seat, brought, news, counts] of readValue(reader, this.#tongue, true) as readonly (readonly [number, TNullable<TSentProfile>, readonly TLedgerNews[], readonly number[]])[]) {
      const before = brought ? { profile: readProfile(brought), news: new Map(), counts } : this.#spares.get(seat);

      if (before) {
        this.#spares.set(seat, spareAfter(before, news, counts));
      }
    }
  }

  /**
   * Takes what happened and what changed.
   *
   * @param reader The message
   */
  #hearTalk(reader: Reader): void {
    if (reader.u8() !== this.#run) {
      return;
    }

    const time = reader.u32();
    const [cues, news] = readValue(reader, this.#tongue, true) as readonly [readonly (readonly [TCue["id"], number, ...unknown[]])[], readonly TLedgerNews[]];

    this.#playout.hear(time, performance.now());

    // The first word of a run that's still here tells all of it.
    if (this.#again && !this.#told && !this.#whole) {
      this.#whole = news;

      return;
    }

    this.#cues = [...this.#cues, ...cues.map(([id, seat, ...about]) => ({ time, what: { id, seat, about } }))].slice(-RULES.cues);
    this.#news.push(...news.map(what => ({ time, what })));
  }

  /**
   * Has everything stand as the host last told, as far as it's time to show it.
   *
   * @param own The frame's seconds
   * @returns How fast the world goes, or `null` with nothing told yet
   */
  heed(own: number): number | null {
    const stage = this.#stage;
    const shown = this.#playout.tick(performance.now());
    const mirrored = this.#mirror.at(shown);

    if (!stage || !mirrored || this.#lost) {
      return null;
    }

    this.#waits = mirrored.speed === 0;

    try {
      this.#follow(stage, mirrored, shown, own);
    }
    catch (error) {
      console.warn("Hung up on a host whose game made no sense.", error);
      this.#line.close();
    }

    return mirrored.speed;
  }

  /**
   * Shows everything as the host told of it.
   *
   * @param stage What to show it with
   * @param mirrored Where everyone and everything is
   * @param shown The host's time they are, in milliseconds
   * @param own The frame's seconds
   */
  #follow(stage: TStage, mirrored: TMirrored, shown: number, own: number): void {
    const { speed, players, cars, alive, bodies } = mirrored;

    this.#change(stage, shown);
    this.#play(stage, shown);
    stage.horde.follow(bodies, alive, stage.healthOf, own * speed);
    stage.driving.follow(cars, own);

    for (const look of players) {
      if (look.seat !== this.here) {
        stage.show(look, own);
      }
      else if (look.pet) {
        stage.heel(look.pet, own);
      }
    }

    this.#settle(stage, own);
  }

  /**
   * Makes the changes the host told of that are due. With all that came before them made too, the host is told,
   * who has waited for that to let in a player who came late.
   *
   * @param stage What to make them in
   * @param shown The host's time the others are shown at, in milliseconds
   */
  #change(stage: TStage, shown: number): void {
    if (this.#whole) {
      this.#rejoin(this.#whole);
      this.#whole = null;
    }

    const held = new Set<string>();
    const due: TLedgerNews[] = [];

    this.#news = this.#news.filter((news) => {
      const { time, what } = news;
      const [name, key, ...told] = what;
      const about = `${name} ${key}`;
      const late = (told.length > 0 ? LATE_PUTS : LATE_DROPS).has(name);

      // What's told of the same thing keeps its order.
      if (time > shown && (late || held.has(about))) {
        held.add(about);

        return true;
      }

      due.push(what);

      return false;
    });

    const { early = 0 } = this.#keeper ?? {};

    if (due.length > 0 || early > 0) {
      this.#keeper?.take(due);
    }

    // What they have in their hands is now as the host says, so what was off before doesn't count.
    if (due.some(([name]) => name === "loadout")) {
      this.#reckoning.forget();
    }

    this.#told ||= due.length > 0;

    if (this.#told && !this.#caughtUp && this.#keeper?.early === 0 && stage.settled()) {
      this.#caughtUp = true;
      this.#line.sure(new Uint8Array([TALKS.ready, this.#run, 1]));
    }
  }

  /**
   * Makes a run that's still here just as the host has it by now. Should the two have come apart for good, the
   * player goes into it anew.
   *
   * @param whole All that's so
   */
  #rejoin(whole: readonly TLedgerNews[]): void {
    const [failed, settled] = tryCatchSync(() => this.#keeper?.settle(whole) === true);

    this.#told = true;
    this.#reckoning.forget();

    if (failed || !settled) {
      this.#lost = true;
      this.#astray();
    }
  }

  /**
   * Shows what the host told of that's due: what this player did at once, and the rest as it's shown.
   *
   * @param stage What to show it with
   * @param shown The host's time the others are shown at, in milliseconds
   */
  #play(stage: TStage, shown: number): void {
    const due = this.#cues.filter(({ time, what }) => time <= shown || what.seat === this.here);

    if (due.length === 0) {
      return;
    }

    this.#cues = this.#cues.filter(({ time, what }) => time > shown && what.seat !== this.here);

    for (const { time, what } of due) {
      const { id, about } = what;
      const [first] = about;
      const found = about.map(value => (value instanceof FarZombie ? stage.horde.byId(value.tag) : value instanceof FarPlayer ? stage.seats[value.seat]?.player : value));

      if (id === "kill" && first instanceof FarZombie) {
        this.#mirror.fell(first.tag);
      }

      // Nothing that happened before they came in, or long ago by now, is news. And one about a zombie or
      // a player that isn't here is too far off, or too late.
      if ((this.#in || !this.late) && shown - time < RULES.stale && !about.some((value, index) => (value instanceof FarZombie || value instanceof FarPlayer) && !isDefined(found[index]))) {
        stage.play({ ...what, about: found });
      }
    }
  }

  /**
   * Puts this player's own right by the host's word, a little at a time.
   *
   * @param stage Where they are
   * @param own The frame's seconds
   */
  #settle(stage: TStage, own: number): void {
    const { [this.here]: seat } = stage.seats;
    const head = this.#head;
    const { driving } = stage;

    if (!seat) {
      return;
    }

    this.#track(driving);

    if (head) {
      this.#hear(stage, seat, head);
      this.#head = null;
    }

    for (const { id, motion } of driving.foreseen) {
      driving.lead(id, this.#shoved.get(id)?.ease(motion, own) ?? motion);
    }

    const riding = driving.riding(this.here);

    // In a car they're wherever that is.
    if (riding) {
      if (riding.drives) {
        driving.lead(riding.ride.id, this.#course.ease(riding.ride.motion, own));
      }

      return;
    }

    const { by, leaps } = this.#reckoning.ease(own);
    const { x, y } = seat.player.pos;
    const to = add({ x, y }, by);

    if (by.x === 0 && by.y === 0) {
      return;
    }

    if (leaps) {
      seat.player.pos.setTo(to.x, to.y);
      stage.leapt();
    }

    this.#reckoning.moved({ x, y }, leaps ? to : stage.nudge(to));
  }

  /**
   * Notes where the cars this player ran into have got to since their last order: a frame on from it, as they are on
   * the host by the time it tells of them.
   *
   * @param driving The cars
   */
  #track(driving: TStage["driving"]): void {
    const cars = driving.foreseen;

    for (const id of this.#shoved.keys()) {
      if (!cars.some(car => car.id === id)) {
        this.#shoved.delete(id);
      }
    }

    for (const { id, motion } of cars) {
      const course = this.#shoved.get(id) ?? new CarReckoning();

      course.note(this.#seq, id, motion);
      this.#shoved.set(id, course);
    }
  }

  /**
   * Takes the host's word on this player's own.
   *
   * @param stage Where they are
   * @param seat Their seat
   * @param head What the host told
   */
  #hear(stage: TStage, seat: Seat, head: NonNullable<TSnapshotPiece["head"]>): void {
    const { ack, core, aboard, spent, players, cars } = head;
    const look = players.find(player => player.seat === this.here);
    const off = this.#reckoning.hear(ack, aboard ? null : core.at, spent.rev === seat.rev ? spent.counts : null);
    const { motion = null } = stage.driving.core(this.here) ?? {};
    const driven = aboard?.motion && motion && this.#course.hear(ack, aboard.car, aboard.motion, motion);

    if (aboard && driven) {
      stage.driving.lead(aboard.car, driven);
    }

    for (const { id, motion: here } of stage.driving.foreseen) {
      const told = cars.find(car => car.id === id);
      const shoved = told && this.#shoved.get(id)?.hear(ack, id, told.motion, here);

      if (shoved) {
        stage.driving.lead(id, shoved);
      }
    }

    this.#orders = this.#orders.filter(({ seq }) => seq > ack);
    seat.player.settle(core);

    if (off) {
      putRight(seat, off);
    }

    if (!look) {
      return;
    }

    stage.show(look, 0);

    // They turn up beside a teammate, wherever that is by now, unless they never left.
    if (!this.#in && this.late && !this.#again) {
      seat.player.pos.setTo(core.at.x, core.at.y);
      stage.entered();
    }

    this.#in = true;
  }

  /**
   * Readies an order for the host, just as it will read it, so both carry out the same.
   *
   * @param order The order
   * @returns It, as the host reads it
   */
  order(order: TOrder): TOrder {
    this.#seq += 1;

    const sent = tidyOrder(this.#writer, { seq: this.#seq, seen: this.#playout.shown, order });

    this.#orders = [...this.#orders, sent].slice(-RULES.again);

    return { ...sent.order, seq: sent.seq };
  }

  /**
   * Notes what came of the last order here, and sends the host every one it may not have.
   */
  sent(): void {
    const stage = this.#stage;
    const seat = stage?.seats[this.here];
    const now = performance.now();

    if (!stage || !seat) {
      return;
    }

    const aboard = stage.driving.core(this.here);

    this.#reckoning.note(this.#seq, aboard ? null : seat.player.pos, countsOf(seat));

    if (aboard?.motion) {
      this.#course.note(this.#seq, aboard.car, aboard.motion);
    }
    else {
      this.#course.forget();
    }

    if (now < this.#sentAt + RULES.orders) {
      return;
    }

    const { view: { left, top, right, bottom } } = seat;
    const writer = this.#writer;

    this.#sentAt = now;
    writer.clear();
    writer.u8(TALKS.orders);
    writer.u8(this.#run);
    writer.whole(Math.round(left));
    writer.whole(Math.round(top));
    writer.u16(Math.min(0xFFFF, Math.round(right - left)));
    writer.u16(Math.min(0xFFFF, Math.round(bottom - top)));
    writeOrders(writer, this.#orders);
    this.#line.quick(writer.bytes);
  }
}
