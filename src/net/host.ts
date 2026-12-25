import type { TNullable } from "@eoussama/core";
import type { TStock } from "../core/armory";
import type { TBox, TVec } from "../core/vec";
import type { TAsk, THold, THostParty, TStage } from "../systems/company";
import type { TCue, TFlight } from "../systems/cues";
import type { TPlayerLook } from "../systems/looks";
import type { Seat, TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TLedgerNews } from "./ledger";
import type { Line } from "./line";
import type { TSpare, TSpares } from "./spares";
import type { TTongue } from "./values";

import { deferred, isDefined } from "@eoussama/core";

import { Player } from "../actors/characters/player";
import { Zombie } from "../actors/characters/zombie";
import { pooled } from "../core/armory";
import { boxMiddle, closestInBox, distance, isSpot } from "../core/vec";
import { CUES, FLIGHTS, isCue, isMomentous, isNews, placeOf } from "../systems/cues";
import { sentProfile } from "../systems/profiles";
import { STILL } from "../systems/seat";
import { countsOf, countsOff, putRight, revise } from "../systems/spent";
import { Writer } from "./bytes";
import { LedgerKeeper, LedgerTeller } from "./ledger";
import { TALKS } from "./line";
import { OrderQueue } from "./order-queue";
import { readOrders } from "./orders";
import { writeSnapshot } from "./snapshot";
import { FarPlayer, FarZombie } from "./tongue";
import { writeValue } from "./values";



/**
 * How often guests are told what: where everything is, what happened and changed, in milliseconds, and how
 * their run went so far, in as many tellings of that. How many tellings it takes to look through all of the
 * town for what changed. How far around where a guest looks they're told of zombies, and of what happens,
 * in pixels. How far back their shots may strike, in milliseconds. How large a screen of theirs may be, and
 * how far from its middle they may be, in pixels. And how many bytes may wait to be sent to them before
 * where things are is left out. How long the run waits for everyone's town to stand, in milliseconds: anyone
 * slower joins it under way. How long there may be no word from a guest before they're taken for gone, in
 * milliseconds. And how often everyone's told what the others have to themselves, in milliseconds, with how their runs went in as
 * many tellings.
 */
const RULES = { snapshots: 50, talks: 15, stats: 60, shares: 3, bodies: 2048, cues: 2600, lag: 350, screen: 4096, stray: 1600, jam: 60_000, patience: 20_000, absence: 10_000, spares: 1000, reckoned: 5 } as const;

/**
 * How long the place of someone whose connection was lost is held, in milliseconds, and how long a run that was taken
 * over waits for them. They may still come back after.
 */
export const RETURNING = 8000;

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
 * Someone who comes into a run from another device.
 */
export interface TComer {
  readonly seat: number;
  /** What they alone say of themselves, so whoever drops out of a run and comes back goes on where they were */
  readonly who: string;
  readonly profile: TProfile;
  readonly line: Line;
}

/**
 * Who had a seat in the run last, there or not. What tells them apart from anyone else isn't known of someone who had
 * it as another device ran the game, until they're back.
 */
interface TSitter {
  readonly who: TNullable<string>;
  readonly profile: TProfile;
  /** Until when their seat is held for them, having lost their connection, in milliseconds */
  readonly until: number;
  /** Tells the others what they have to themselves, once it has been told at all */
  readonly teller: TNullable<LedgerTeller>;
}

/**
 * A run that was going on already, as it comes to a device that takes it over.
 */
export interface TInheritance {
  /** What the town holds */
  readonly pool: TStock;
  /** What each player had to themselves, as last told */
  readonly spares: TSpares;
  /** The seats of those who are on their way to this device, now that it's the one */
  readonly awaited: readonly number[];
}

/**
 * What a run is hosted with.
 */
export interface THostedRun {
  /** What number the run is, which tells its messages from those of the last one */
  readonly run: number;
  /** The seat of the host's own player */
  readonly here: number;
  /** What those who are in it but aren't connected bring, by seat: the host's own player, and whoever is awaited */
  readonly profiles: readonly TNullable<TProfile>[];
  /** Everyone else who's in it from the start */
  readonly guests: readonly TComer[];
  /** What's taken over, for a run that was on already */
  readonly from?: TInheritance;
}

/**
 * How someone who came into a run finds it.
 */
export interface TAdmission {
  /** What everyone who's there brings, by seat, the one who came among them */
  readonly profiles: readonly TNullable<TProfile>[];
  /** Whether they were in it before, and go on as they were */
  readonly back: boolean;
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
  /** Whether they're in the run: whoever comes into one that's on only is once they've caught up with it */
  settled: boolean;
  /** Whether they came into a run that was on */
  readonly late: boolean;
  /** When there was last word of what they do */
  asked: number;
  /** Tells them what's theirs alone, once they're ready */
  own: LedgerTeller | null;
  /** Whether they were told what the others have to themselves */
  spared: boolean;
}

/**
 * Keeps what a cue tells as it was the moment it was told.
 *
 * @param value What it tells
 * @returns It, with a zombie by its tag, a player by their seat, and a spot that may move by where it was
 */
function kept(value: unknown): unknown {
  if (value instanceof Zombie) {
    return new FarZombie(value.tag % 0x10000);
  }

  if (value instanceof Player) {
    return new FarPlayer(value.seat);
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
  const { id, player, companion, standing, loud } = seat;

  return {
    ...player.seen,
    seat: id,
    loud: loud > 0,
    standing: standing.state,
    due: standing.state === "out" && standing.due === true,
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
  readonly here: number;
  readonly follows = false;
  readonly live = true;
  readonly pool: TStock;
  readonly #run: number;
  readonly #tongue: TTongue;
  /** Everyone who comes from another device, by seat */
  readonly #guests = new Map<number, TGuest>();
  /** Who has each seat, or had it last */
  readonly #sitters = new Map<number, TSitter>();
  /** The seats of those the run waits for, now that this device took it over */
  readonly #awaited: Set<number>;
  readonly #from: TInheritance | null;
  /** Stop listening for each guest's connection to end */
  readonly #ears: (() => void)[] = [];
  /** Whether another device took the run over from this one */
  #ceded = false;
  #stage: TStage | null = null;
  /** Done waiting once the town stands on this device, or never will */
  readonly #built = deferred();
  #shared: LedgerTeller | null = null;
  #cues: TTold[] = [];
  #begun = 0;
  /** When the run went on for the first time, as word of what players do is only due from then */
  #opened = 0;
  #snapshotAt = 0;
  #talkAt = 0;
  #talks = 0;
  #spareAt = 0;
  /** When a frame was last told of */
  #reportedAt = 0;
  #spared = 0;

  /**
   * Readies one for a run.
   *
   * @param hosted The run
   * @param tongue What messages are written in
   */
  constructor(hosted: THostedRun, tongue: TTongue) {
    const { run, here, profiles, guests, from = null } = hosted;

    this.here = here;
    this.#run = run % 0x100;
    this.#tongue = tongue;
    this.#from = from;
    this.#awaited = new Set(from?.awaited);
    profiles.forEach((profile, seat) => profile && this.#sitters.set(seat, { who: null, profile, until: 0, teller: null }));
    guests.forEach(guest => this.#seat(guest, false));
    this.pool = from?.pool ?? pooled(this.profiles.flatMap(profile => (profile ? [profile.stock] : [])));
  }

  /**
   * Tells what everyone in the run brings.
   *
   * @returns It by seat, with nothing for a seat no one ever had
   */
  get profiles(): readonly TNullable<TProfile>[] {
    return Array.from({ length: Math.max(...this.#sitters.keys()) + 1 }, (_, seat) => this.#sitters.get(seat)?.profile ?? null);
  }

  /**
   * Gives a guest their seat.
   *
   * @param comer The guest
   * @param late Whether the run is on already
   */
  #seat(comer: TComer, late: boolean): void {
    const { seat, who, profile, line } = comer;
    const guest: TGuest = { seat, line, queue: new OrderQueue(), view: null, ready: false, settled: false, late, asked: performance.now(), own: null, spared: false };

    this.#guests.set(seat, guest);
    this.#sitters.set(seat, { who, profile, until: 0, teller: null });
    line.on(TALKS.orders, reader => this.#ask(guest, reader));
    line.on(TALKS.ready, (reader) => {
      if (reader.u8() === this.#run) {
        const caughtUp = reader.u8() > 0;

        guest.ready = true;

        if (!guest.settled && (caughtUp || !late)) {
          guest.settled = true;
          guest.asked = performance.now();
          this.#awaited.delete(seat);
        }
      }
    });
    this.#ears.push(line.whenClosed(() => {
      // One who said they're leaving isn't waited for, nor one who was still on their way in.
      if (this.#guests.get(seat) === guest && (guest.settled || !late)) {
        this.#hold(seat);
      }
    }));
  }

  /**
   * Holds the place of someone who's about to be back, right where they stand.
   *
   * @param seat Their seat
   * @param until Until when, in milliseconds
   */
  #hold(seat: number, until: number = performance.now() + RETURNING): void {
    const sitter = this.#sitters.get(seat);

    if (sitter) {
      this.#sitters.set(seat, { ...sitter, until });
    }
  }

  /**
   * Notes that a guest left for good, so their place isn't held.
   *
   * @param seat Their seat
   */
  dismiss(seat: number): void {
    this.#guests.delete(seat);
    this.#hold(seat, 0);
    this.forgo(seat);
  }

  /**
   * Has the run go on without someone who was on their way back to it and won't be there soon, whose place is held
   * all the same.
   *
   * @param seat Their seat
   */
  forgo(seat: number): void {
    this.#awaited.delete(seat);
  }

  /**
   * Learns who it is that had a seat as another device ran the game, now that they're back.
   *
   * @param seat Their seat
   * @param who What tells them from anyone else
   */
  recognize(seat: number, who: string): void {
    const sitter = this.#sitters.get(seat);

    if (sitter?.who === null) {
      this.#sitters.set(seat, { ...sitter, who });
    }
  }

  /**
   * Lets go of the run, which another device decides from now on: here, it stands still.
   */
  cede(): void {
    this.#ceded = true;
    this.end();
  }

  /**
   * Has nothing more to do with those who came into the run, as it's over. They may stay connected for many more, and
   * would keep all of this one in memory.
   */
  end(): void {
    this.#built.resolve();
    this.#ears.splice(0).forEach(forget => forget());
  }

  /**
   * What the run waits for, on a device that took it over or that it was taken over from.
   *
   * @returns It, or `null` while the run goes on
   */
  get held(): TNullable<THold> {
    return this.#ceded ? "apart" : this.#awaited.size > 0 ? "gathering" : null;
  }

  /**
   * Checks whether a player is in the run, rather than on their way in, or gone.
   *
   * @param seat Their seat
   * @returns Whether they are
   */
  aboard(seat: number): boolean {
    const guest = this.#guests.get(seat);

    return seat === this.here || (guest?.line.open === true && guest.settled);
  }

  /**
   * Lets someone into the run while it's on: whoever was in it before goes on as they were, and anyone else starts
   * out in it.
   *
   * @param comer Who, with the seat they get
   * @returns How they find it, or `null` if there's no coming in
   */
  async admit(comer: TComer): Promise<TNullable<TAdmission>> {
    const { seat, who, line } = comer;

    await this.#built.promise;

    const stage = this.#stage;
    const before = this.#sitters.get(seat);
    const back = before?.who === who;
    const profile = back ? before.profile : comer.profile;
    // One whose place is still held is right where they were.
    const stayed = back && stage?.seats[seat]?.away === false;

    if (!stage || (!stayed && !(await stage.admit(seat, profile, !back, () => line.open))) || !line.open) {
      return null;
    }

    this.#seat({ ...comer, profile }, true);

    if (stayed) {
      this.#hold(seat);
    }

    stage.turn.lags[seat] = 0;

    return { back, profiles: this.profiles.map((brought, index) => (index === seat || stage.seats[index]?.away === false ? brought : null)) };
  }

  /**
   * Checks whether a player is there to play on.
   *
   * @param seat Their seat
   * @returns Whether they are, or are about to be again, and not on their way in, gone, or silent for long
   */
  there(seat: number): boolean {
    return (this.aboard(seat) && (this.#opened === 0 || this.silence(seat) < RULES.absence)) || this.#isHeld(seat);
  }

  /**
   * Checks whether a player's place is held for them.
   *
   * @param seat Their seat
   * @returns Whether it is
   */
  #isHeld(seat: number): boolean {
    return performance.now() < (this.#sitters.get(seat)?.until ?? 0);
  }

  /**
   * Whether everyone's town stands, or has had the time to.
   *
   * @returns Whether the run can go on
   */
  get ready(): boolean {
    return [...this.#guests.values()].every(({ line, ready, late }) => ready || late || !line.open) || performance.now() - this.#begun > RULES.patience;
  }

  /**
   * Tells how long there has been no word of what a player does.
   *
   * @param seat Their seat
   * @returns How long, in milliseconds, or `Infinity` once they're gone
   */
  silence(seat: number): number {
    const guest = this.#guests.get(seat);

    if (seat === this.here) {
      return 0;
    }

    return guest?.line.open || this.#isHeld(seat) ? performance.now() - Math.max(guest?.asked ?? 0, this.#opened) : Infinity;
  }

  /**
   * Takes over once the run is set up.
   *
   * @param stage What of the run guests are told of
   */
  begin(stage: TStage): void {
    this.#stage = stage;
    this.#built.resolve();
    this.#begun = performance.now();
    this.#shared = new LedgerTeller(stage.ledger.shared);
    stage.turn.lags.push(...stage.seats.map(() => 0));
    // Whoever is gone has theirs too, for once they're back.
    this.#from?.spares.forEach((spare, seat) => this.#endow(stage, seat, spare));
    this.#awaited.forEach(seat => this.#hold(seat));
  }

  /**
   * Gives a player what they had to themselves as another device ran the game, which this one was only told of.
   *
   * @param stage The run
   * @param id Their seat
   * @param spare What they had
   */
  #endow(stage: TStage, id: number, spare: TSpare): void {
    const seat = stage.seats[id];

    if (!seat || id === this.here) {
      return;
    }

    stage.turn.as(id, () => {
      const { player } = seat;
      const { current, max } = player.health;

      new LedgerKeeper(stage.ledger.own).settle([...spare.news.values()]);

      const counts = countsOf(seat);

      if (counts.length === spare.counts.length) {
        putRight(seat, countsOff(spare.counts, counts));
      }

      // What they have may make them tougher, but no less hurt.
      player.health = { ...player.health, current: player.health.max * (current / max) };
    });
  }

  /**
   * Goes on without those who took too long to come back to a run that was taken over.
   *
   * @param now When it is
   */
  #goOn(now: number): void {
    if (this.#awaited.size > 0 && now > this.#begun + RETURNING) {
      this.#awaited.clear();
    }

    // No one has had anything to say while it stood still.
    if (this.#awaited.size > 0) {
      this.#opened = now;
    }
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

    guest.asked = performance.now();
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
    const guest = this.#guests.get(seat.id);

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

    const watched = seat.standing.state === "out" ? this.#there(this.#stage?.seats ?? [seat]) : [seat];

    return watched.some(({ player }) => distance(closestInBox(player.pos, view), player.pos) < RULES.stray) ? view : seat.view;
  }

  /**
   * Lists who's in the run right now.
   *
   * @param seats Everyone who ever was
   * @returns Those of them who are there
   */
  #there(seats: readonly Seat[]): readonly Seat[] {
    return seats.filter(({ away }) => !away);
  }

  /**
   * Notes something that happened, to tell the guests.
   *
   * @param told What
   */
  tell(told: TCue | TFlight): void {
    if (this.#guests.size > 0) {
      const { id, seat, about } = told;
      const place = placeOf(about);
      const everywhere = isCue(id) && (isMomentous({ ...told, id }) || isNews(id) || (CUES[id] === "all" && !place));

      this.#cues.push({ told, at: everywhere ? null : place ?? this.#stage?.seats[seat]?.player.pos ?? null, about: about.map(kept) });
    }
  }

  /**
   * Whether no one else is there, nor held a place or waited for.
   *
   * @returns Whether that's so
   */
  get alone(): boolean {
    return this.#awaited.size === 0 && ![...this.#guests.values()].some(({ line, seat }) => line.open || this.#isHeld(seat));
  }

  /**
   * How long the run has stood still here once it was going on, as it does on a page that isn't drawn anymore.
   *
   * @returns Milliseconds
   */
  get stood(): number {
    return this.#opened === 0 ? 0 : performance.now() - this.#reportedAt;
  }

  /**
   * Tells the guests how things are after a frame.
   */
  report(): void {
    const now = performance.now();
    const stage = this.#stage;
    const over = stage?.over() === true;

    this.#reportedAt = now;

    if (!stage || this.#ceded) {
      return;
    }

    this.#opened ||= now;
    this.#goOn(now);

    if (now >= this.#talkAt || over) {
      this.#talkAt = now + RULES.talks;
      this.#talk(stage, now, over);
    }

    if (now >= this.#snapshotAt) {
      // A frame that came late doesn't have the next ones come early.
      this.#snapshotAt = Math.max(this.#snapshotAt + RULES.snapshots, now + RULES.snapshots / 2);
      this.#show(stage, now);
    }

    if (now >= this.#spareAt) {
      this.#spareAt = now + RULES.spares;
      this.#spare(stage);
    }
  }

  /**
   * Tells every guest what the others have to themselves, for whichever of them it is that takes the run over
   * should this device be gone.
   *
   * @param stage What there is to tell of
   */
  #spare(stage: TStage): void {
    const { ledger: { own }, seats, turn } = stage;
    const guests = [...this.#guests.values()];
    const heirs = guests.filter(({ ready, line }) => ready && line.open && line.waiting < RULES.jam);

    if (heirs.length === 0) {
      return;
    }

    const names = [...own.keys()].filter(name => name !== "stats" || this.#spared % RULES.reckoned === 0);
    // Whoever is gone may be back once another of them hosts.
    const spares = seats.flatMap((seat) => {
      const { id } = seat;
      const sitter = this.#sitters.get(id);

      if (!sitter) {
        return [];
      }

      const { profile, teller: known } = sitter;
      const teller = known ?? new LedgerTeller(own);

      this.#sitters.set(id, { ...sitter, teller });

      return [turn.as(id, () => ({ id, profile, fresh: !known, news: teller.news(known ? names : undefined), counts: countsOf(seat), whole: () => turn.as(id, () => teller.whole()) }))];
    });

    this.#spared += 1;

    for (const heir of heirs) {
      const others = spares.filter(({ id }) => id !== heir.seat);
      const writer = new Writer();

      writer.u8(TALKS.spares);
      writer.u8(this.#run);
      writeValue(writer, this.#tongue, others.map(({ id, profile, fresh, news, counts, whole }) => fresh || !heir.spared ? [id, sentProfile(profile), whole(), counts] : [id, null, news, counts]));
      heir.line.sure(writer.bytes);
    }

    // Whoever's left out misses what's new, and is told everything the next time.
    guests.forEach(guest => (guest.spared = heirs.includes(guest)));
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

    for (const guest of this.#guests.values()) {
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
    const fresh = guest.own === null;
    const shared = fresh ? this.#shared?.whole() ?? [] : news;
    const own = guest.own ??= new LedgerTeller(ledger.own);
    const mine = turn.as(seat, () => own.news([...ledger.own.keys()].filter(name => reckoned || fresh || name !== "stats")));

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

    if ((isCue(id) ? CUES[id] : FLIGHTS[id]) === "own") {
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
    const own = stage.seats[guest.seat];
    // Until they're in, they're shown what goes on around whoever they'll turn up beside.
    const seat = own?.away ? stage.seats.find(({ away, player }) => !away && !player.dead) ?? stage.seats.find(({ away }) => !away) : own;

    if (!seat) {
      return null;
    }

    return seat.standing.state === "out" ? boxMiddle(seat.view) : { x: seat.player.pos.x, y: seat.player.pos.y };
  }

  /**
   * Tells the guests where everything is.
   *
   * @param stage What there is to tell of
   * @param now When it is
   */
  #show(stage: TStage, now: number): void {
    const { seats, horde, driving, turn } = stage;
    const players = this.#there(seats).map(lookOf);
    // Should there be more than can be told of, those with someone at the wheel come first.
    const cars = driving.going.toSorted((one, other) => Number(isDefined(other.places[0])) - Number(isDefined(one.places[0])));
    // Nothing moves until everyone's back.
    const speed = this.#awaited.size > 0 ? 0 : stage.speed();

    for (const guest of this.#guests.values()) {
      const { line, queue } = guest;
      const seat = seats[guest.seat];
      const near = this.#eyesOf(guest, stage);

      if (seat && near && guest.ready && line.open && line.waiting < RULES.jam) {
        const spent = turn.as(guest.seat, () => ({ rev: revise(seat), counts: countsOf(seat) }));
        const snapshot = { time: now, ack: queue.last, speed, alive: horde.count, near, core: seat.player.core, aboard: driving.core(guest.seat), spent, players, cars, bodies: horde.looks(near, RULES.bodies) };

        writeSnapshot([TALKS.snapshot, this.#run], snapshot).forEach(piece => line.quick(piece));
      }
    }
  }
}
