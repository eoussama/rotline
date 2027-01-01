import type { TNullable } from "@eoussama/core";
import type { TVehicleId } from "../content/vehicles";
import type { TCarPose } from "../core/driving";
import type { TLedgerSection } from "../core/ledger";
import type { TOutcome } from "../core/modes";
import type { TRace, TRacer } from "../core/race";
import type { TOffer } from "../core/stations";
import type { TTrack } from "../core/track";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TCourse } from "../world/course";
import type { Cars } from "./cars";
import type { Driving } from "./driving";
import type { THordeRoad } from "./horde";
import type { Seat } from "./seat";

import { isDefined } from "@eoussama/core";

import { RACE } from "../content/race";
import { VEHICLES } from "../content/vehicles";
import { carGround } from "../core/driving";
import { ledgerSection } from "../core/ledger";
import { AT_START, gatePay, legSeconds, LINED_UP, passGate, raceOrder, stepRace } from "../core/race";
import { fromGround } from "../core/slant";
import { freeOffer } from "../core/stations";
import { alongTrack, onTrack, trackThrough } from "../core/track";
import { add, boxAround, boxAroundAll, circleTouchesBox, distance, inBox, rotate, scale } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";
import { gateTiles, lanesAt, nodeMiddle, wayBetween } from "../world/course";



/**
 * How often the clock is told again to devices that follow the race, in seconds of it, as theirs drift.
 */
const BEAT = 4;

/**
 * How far past the edge of anyone's screen the dead turn up, in world units.
 */
const UNSEEN = 48;

/**
 * How far off the middle of the road they do at most, either way, in tiles, and how many spots are tried for each.
 */
const ASTRAY = { aside: 2.2, tries: 6 } as const;

/**
 * How much room one of them takes up where it turns up, in world units.
 */
const ROOM = 14;

/**
 * How near the next turn a racer is as they're shown the one after, in world units over the ground.
 */
const TURNING = 150;

/**
 * How far on from its usual places a car is put down where there's no room in any of them, in tiles along the way, and
 * how far apart the spots looked at are.
 */
const FARTHER = { most: 24, step: 2 } as const;

/**
 * A racer as the race has to do with them.
 */
export type TRaceSeat = Pick<Seat, "id" | "player">;

/**
 * What a race works with.
 */
export interface TRaceNeeds {
  readonly turn: Turn;
  readonly course: TCourse;
  /** The make of car it's run in */
  readonly make: TVehicleId;
  /** The tier of threat, 0 for none */
  readonly tier: number;
  readonly cars: Pick<Cars, "around">;
  readonly driving: Pick<Driving, "lineUp" | "riders" | "riding">;
  /** Everyone who's in it */
  readonly seats: () => readonly TRaceSeat[];
  /** Whether those who fall are back by themselves, as they are with others in it */
  readonly returns: () => boolean;
  /** Whether nothing's in the way on some ground */
  readonly clear: (ground: TBox) => boolean;
}

/**
 * Told how a race goes, on the device that runs it.
 */
export interface TRaceListeners {
  /** They're off */
  readonly off: () => void;
  /** Someone got through a checkpoint, in their turn: how many that makes, the seconds it put on the clock, and the points it pays */
  readonly passed: (passed: number, gained: number, pay: number) => void;
  /** Someone's back at the last checkpoint in a car as good as new, in their turn, and out of harm's way for some seconds */
  readonly back: (guard: number) => void;
}

/**
 * Where a racer goes next, for the HUD to point at: a turn, or the next checkpoint.
 */
export interface TRaceMark {
  readonly at: TVec;
  /** Which checkpoint it is, from 1, or `null` for a turn */
  readonly gate: TNullable<number>;
}

/**
 * A race through town from its start to its finish: who got how far, the clock, and the road the dead come down. The
 * device that runs the game decides it all; the others are told, and only count the clock down in between.
 */
export class Race implements THordeRoad {
  readonly #needs: TRaceNeeds;
  readonly #on: TRaceListeners;
  /** The way, in the world */
  readonly #track: TTrack;
  /** The ground each checkpoint takes up, across the road */
  readonly #gates: readonly TBox[];
  readonly #racers = new Map<number, TRacer>();
  /** How far along the way each of them is */
  readonly #along = new Map<number, number>();
  /** The cars that stood at the start, by their map objects, those in front first */
  readonly #grid: readonly number[];
  #race: TRace = LINED_UP;
  /** Seconds until the next of the dead */
  #summon = 0;

  /**
   * Sets a race up, everyone's car at the start of it.
   *
   * @param needs What it works with
   * @param on Told how it goes
   */
  constructor(needs: TRaceNeeds, on: TRaceListeners) {
    const { course, cars } = needs;
    const { tileSize } = SETTINGS;

    this.#needs = needs;
    this.#on = on;
    this.#track = trackThrough(course.nodes.map(node => scale(nodeMiddle(node), tileSize)));
    this.#gates = course.gates.map((gate) => {
      const { left, top, right, bottom } = gateTiles(course, gate);

      return { left: left * tileSize, top: top * tileSize, right: right * tileSize, bottom: bottom * tileSize };
    });
    this.#grid = lanesAt(course, 0).spots.flatMap(spot => cars.around(boxAround(scale(spot, tileSize), 1)).slice(0, 1).map(({ id }) => id));
  }

  /**
   * How the race stands.
   *
   * @returns The race
   */
  get state(): TRace {
    return this.#race;
  }

  /**
   * The leg whoever's ahead is on, from 1.
   *
   * @returns The leg
   */
  get leg(): number {
    return Math.min(this.#race.reached + 1, RACE.legs);
  }

  /**
   * How it ended for whoever did best.
   *
   * @returns How, or `null` while it's on
   */
  get outcome(): TNullable<TOutcome> {
    return this.#race.phase === "over" ? this.#race.home.length > 0 ? "finished" : "late" : null;
  }

  /**
   * Seconds left on the clock.
   *
   * @returns The seconds, or `null` before they're off
   */
  get left(): TNullable<number> {
    const { phase, timer } = this.#race;

    return phase === "ready" ? null : timer;
  }

  /**
   * What the clock shows: what's left on it, or before they're off what it starts with.
   *
   * @returns The seconds
   */
  get clock(): number {
    return this.left ?? RACE.clock.start + this.#legSeconds(1);
  }

  /**
   * How far along the way each checkpoint is, the last of them the finish.
   *
   * @returns The shares of it, from 0 to 1
   */
  get checkpoints(): readonly number[] {
    const { marks } = this.#track;

    return this.#needs.course.gates.map(gate => (marks[gate] ?? 0) / (marks.at(-1) ?? 1));
  }

  /**
   * How a racer does.
   *
   * @param seat Their seat, that of whoever's turn it is by default
   * @returns How
   */
  racer(seat = this.#needs.turn.seat): TRacer {
    return this.#racers.get(seat) ?? AT_START;
  }

  /**
   * Whether a car's wheels are held: till they're off, and for a moment once it's back at a checkpoint.
   *
   * @returns Whether those of whoever's turn it is are
   */
  get holds(): boolean {
    return this.#race.phase === "ready" || this.racer().held > 0;
  }

  /**
   * Checks whether a racer got all the way, and only waits for the others.
   *
   * @param seat Their seat
   * @returns Whether they did
   */
  isHome(seat: number): boolean {
    return this.racer(seat).passed === RACE.legs;
  }

  /**
   * Everyone in it, whoever's ahead first.
   *
   * @returns Their seats
   */
  get order(): readonly number[] {
    return raceOrder(this.#race, this.#needs.seats().map(({ id }) => ({ seat: id, passed: this.racer(id).passed, along: this.#along.get(id) ?? 0 })));
  }

  /**
   * How much of the way a racer has behind them.
   *
   * @param seat Their seat
   * @returns The share, from 0 to 1
   */
  share(seat: number): number {
    return this.isHome(seat) ? 1 : (this.#along.get(seat) ?? 0) / (this.#track.marks.at(-1) ?? 1);
  }

  /**
   * Puts everyone at the wheel of a car at the start. It's the same on every device, before anyone's told a thing.
   */
  line(): void {
    const { turn, seats, course, driving } = this.#needs;
    const { spots, heading } = lanesAt(course, 0);

    seats().forEach(({ id }) => turn.as(id, () => {
      const { [id]: at } = spots;
      const { [id]: car } = this.#grid;

      if (at && isDefined(car)) {
        driving.lineUp(car, { at: scale(at, SETTINGS.tileSize), heading }, RACE.built);
      }
    }));
    this.#trace();
  }

  /**
   * Moves the race along, on the device that runs it.
   *
   * @param seconds The seconds that passed by the players' own clocks
   */
  update(seconds: number): void {
    const { turn, seats } = this.#needs;
    const { race, event } = stepRace(this.#race, seconds, seats().map(({ id }) => id), this.#legSeconds(1));

    this.#race = race;
    this.#trace();

    if (event === "off") {
      this.#on.off();
    }

    for (const { id, player } of seats()) {
      turn.as(id, () => this.#tend(player.dead, seconds));
    }
  }

  /**
   * Keeps the clocks running on a device that's told the rest, and for how long anyone's been down.
   *
   * @param seconds The seconds that passed
   */
  follow(seconds: number): void {
    const { phase, timer } = this.#race;

    this.#race = phase === "over" ? this.#race : { ...this.#race, timer: Math.max(0, timer - seconds) };

    for (const { id, player } of this.#needs.seats()) {
      const racer = this.racer(id);

      this.#racers.set(id, { ...racer, held: Math.max(0, racer.held - seconds), down: player.dead ? racer.down + seconds : 0 });
    }

    this.#trace();
  }

  /**
   * What someone on foot can do about it: be back at the last checkpoint.
   *
   * @returns The offer, or `null` before they're off, and for whoever's home
   */
  get offer(): TNullable<TOffer> {
    return this.#race.phase === "on" && !this.isHome(this.#needs.turn.seat) ? { ...freeOffer("ride", t("Back to the last checkpoint")), hold: true } : null;
  }

  /**
   * Puts whoever's turn it is back at the last checkpoint they got through, or the start, at the wheel of a car as good
   * as new.
   */
  bring(): void {
    const { turn: { seat }, driving } = this.#needs;
    const racer = this.racer();
    // Their own, or while someone else has that, one no one's in, of which there's always one.
    const car = [seat, ...this.#grid.keys()].map(place => this.#grid[place]).find(id => isDefined(id) && driving.riders(id).every(rider => rider === seat));

    if (isDefined(car) && driving.lineUp(car, this.#poseFor(racer.passed, seat), RACE.built)) {
      this.#racers.set(seat, { ...racer, held: RACE.back.held, down: 0, backs: racer.backs + 1 });
      this.#on.back(RACE.back.held);
    }
  }

  /**
   * Has someone join a race that's on, or come back to it: at the last checkpoint everyone else got through.
   *
   * @param anew Whether they weren't in it before
   */
  admit(anew: boolean): void {
    const { turn: { seat }, seats } = this.#needs;
    const others = seats().filter(({ id }) => id !== seat).map(({ id }) => this.racer(id).passed);

    if (anew) {
      this.#racers.set(seat, { ...AT_START, passed: Math.min(RACE.legs - 1, ...others) });
    }

    this.bring();
  }

  /**
   * Seconds until someone who's down is back at the last checkpoint.
   *
   * @param seat Their seat
   * @returns The seconds
   */
  backIn(seat: number): number {
    return Math.max(0, RACE.back.down - this.racer(seat).down);
  }

  /**
   * Whether it's time for another of the dead to come.
   *
   * @param alive How many are about
   * @param seconds The seconds that passed
   * @returns Whether one comes
   */
  summons(alive: number, seconds: number): boolean {
    const { most, more, all, every } = RACE.swarm;
    const racing = this.#needs.seats().filter(({ id }) => !this.isHome(id)).length;

    this.#summon = Math.max(0, this.#summon - seconds);

    if (this.#race.phase !== "on" || this.#summon > 0 || alive >= Math.min(all, racing * (most + more * (this.leg - 1)))) {
      return false;
    }

    this.#summon = every / Math.max(1, racing);

    return true;
  }

  /**
   * Finds where one of the dead turns up in a racer's way: out on the road ahead of them, past what anyone sees.
   *
   * @param seat Their seat
   * @param views What everyone sees, in world units
   * @returns Where, or `null` with nowhere right now, or for someone who's home
   */
  ahead(seat: number, views: readonly TBox[]): TNullable<TVec> {
    const { ahead, over } = RACE.swarm;
    const { clear } = this.#needs;
    const from = (this.#along.get(seat) ?? 0) + ahead;
    const most = this.#track.marks.at(-1) ?? 0;

    if (this.isHome(seat)) {
      return null;
    }

    for (let tries = 0; tries < ASTRAY.tries; tries++) {
      const along = from + Math.random() * over;
      const { at, way } = onTrack(this.#track, along);
      const spot = add(at, fromGround(scale(rotate(way, Math.PI / 2), (Math.random() * 2 - 1) * ASTRAY.aside * SETTINGS.tileSize)));

      if (along < most && !views.some(view => circleTouchesBox(spot, UNSEEN, view)) && clear(boxAround(spot, ROOM))) {
        return spot;
      }
    }

    return null;
  }

  /**
   * Whether a racer has left one of the dead behind them.
   *
   * @param seat Their seat
   * @param at Where it is
   * @returns Whether they have
   */
  behind(seat: number, at: TVec): boolean {
    const along = this.#along.get(seat) ?? 0;
    const { passed } = onTrack(this.#track, along);
    const its = alongTrack(this.#track, at, Math.max(0, passed - 4), Math.min(this.#track.points.length - 1, passed + 5));

    return its < along - RACE.swarm.behind || distance(at, onTrack(this.#track, its).at) > RACE.swarm.over;
  }

  /**
   * Where a racer goes next: the next turn, or the next checkpoint if that's sooner, and right by one, what's after it.
   *
   * @param seat Their seat
   * @returns Where, or `null` once they're home
   */
  next(seat: number): TNullable<TRaceMark> {
    const { course: { nodes, gates } } = this.#needs;
    const { passed } = this.racer(seat);
    const goal = gates[passed];

    if (!isDefined(goal)) {
      return null;
    }

    const along = this.#along.get(seat) ?? 0;
    const start = onTrack(this.#track, along + TURNING).passed;
    const turns = (index: number): boolean => {
      const [before, node, after] = nodes.slice(index - 1, index + 2);

      return before !== undefined && node !== undefined && after !== undefined && wayBetween(before, node) !== wayBetween(node, after);
    };
    let to = Math.min(start + 1, goal);

    while (to < goal && !turns(to)) {
      to += 1;
    }

    const at = this.#track.points[to];

    return at ? { at, gate: to === goal ? passed + 1 : null } : null;
  }

  /**
   * What other devices are told of the race: how it stands, and how everyone does.
   *
   * @returns The sections of the ledger, by name
   */
  get ledger(): readonly (readonly [string, TLedgerSection])[] {
    return [
      ["race", ledgerSection<Omit<TRace, "timer"> & { readonly beat: number }, number>({
        list: () => {
          const { timer, ...race } = this.#race;

          return [[0, { ...race, beat: Math.floor(timer / BEAT) }, timer]];
        },
        put: (_, { phase, reached, home }, timer) => {
          this.#race = { phase, reached, home, timer };

          return true;
        },
      })],
      ["racers", ledgerSection<Pick<TRacer, "backs" | "passed">, number>({
        list: () => Array.from(this.#racers, ([seat, { passed, backs, held }]) => [seat, { passed, backs }, held]),
        put: (seat, { passed, backs }, held) => {
          this.#racers.set(Number(seat), { passed, backs, held, down: this.racer(Number(seat)).down });

          return true;
        },
        drop: seat => this.#racers.delete(Number(seat)),
      })],
    ];
  }

  /**
   * Works out how long a leg may take.
   *
   * @param leg Which, from 1
   * @returns The seconds
   */
  #legSeconds(leg: number): number {
    const { course: { gates }, make, tier } = this.#needs;
    const { marks } = this.#track;
    const [from, to] = [gates[leg - 2] ?? 0, gates[leg - 1] ?? 0];

    return legSeconds((marks[to] ?? 0) - (marks[from] ?? 0), VEHICLES[make].build.top, leg, tier);
  }

  /**
   * Notes how far along the way everyone is, on the leg they're on.
   */
  #trace(): void {
    const { course: { gates }, seats } = this.#needs;

    for (const { id } of seats()) {
      const { passed } = this.racer(id);

      this.#along.set(id, passed === RACE.legs ? this.#track.marks.at(-1) ?? 0 : alongTrack(this.#track, this.#spotOf(id), gates[passed - 1] ?? 0, gates[passed]));
    }
  }

  /**
   * Finds where a racer is: where the car they're in is, if they're in one.
   *
   * @param seat Their seat
   * @returns Where
   */
  #spotOf(seat: number): TVec {
    const { driving, seats } = this.#needs;

    return driving.riding(seat)?.ride.motion.at ?? seats().find(({ id }) => id === seat)?.player.pos ?? { x: 0, y: 0 };
  }

  /**
   * Sees to whoever's turn it is: lets go of their wheels in time, has them through the checkpoint they're at, and back
   * at the last one once they've been down long enough.
   *
   * @param dead Whether they're down
   * @param seconds The seconds that passed
   */
  #tend(dead: boolean, seconds: number): void {
    const { turn: { seat } } = this.#needs;
    const racer = this.racer();
    const held = Math.max(0, racer.held - seconds);
    const down = dead ? racer.down + seconds : 0;
    const gate = this.#gates[racer.passed];

    this.#racers.set(seat, { ...racer, held, down });

    if (this.#race.phase !== "on") {
      return;
    }

    if (down >= RACE.back.down && this.#needs.returns()) {
      this.bring();
    }
    else if (gate && !dead && inBox(this.#spotOf(seat), gate)) {
      this.#pass({ ...racer, held, down });
    }
  }

  /**
   * Has whoever's turn it is through the next checkpoint.
   *
   * @param racer How they do
   */
  #pass(racer: TRacer): void {
    const { turn: { seat }, seats } = this.#needs;
    const { left } = this;
    const passed = passGate(this.#race, racer, seat, this.#legSeconds(racer.passed + 2));

    this.#race = passed.race;
    this.#racers.set(seat, passed.racer);
    this.#on.passed(passed.racer.passed, passed.gained, gatePay(passed.race, passed.racer.passed, seat, seats().length - 1, left ?? 0));
  }

  /**
   * Finds where a racer is put back: where the cars line up at the last checkpoint they got through, each in a place of
   * their own if it's free, or wherever along the way after it there's room.
   *
   * @param passed How many they got through
   * @param seat Their seat
   * @returns How their car stands there
   */
  #poseFor(passed: number, seat: number): TCarPose {
    const { course, course: { gates }, make } = this.#needs;
    const from = gates[passed - 1] ?? 0;
    const { spots, heading } = lanesAt(course, from);
    const usual = [...spots.slice(seat, seat + 1), ...spots].map(spot => ({ at: scale(spot, SETTINGS.tileSize), heading }));
    const start = this.#track.marks[from] ?? 0;
    const farther = Array.from({ length: FARTHER.most / FARTHER.step }, (_, index) => {
      const { at, way } = onTrack(this.#track, start + (index + 1) * FARTHER.step * SETTINGS.tileSize);

      return { at, heading: Math.atan2(way.y, way.x) };
    });

    return [...usual, ...farther].find(pose => this.#hasRoom(pose, make)) ?? usual[0] ?? { at: this.#track.points[from] ?? { x: 0, y: 0 }, heading };
  }

  /**
   * Checks whether there's room for a car to stand somewhere.
   *
   * @param pose How it would
   * @param make Its make
   * @returns Whether there is
   */
  #hasRoom(pose: TCarPose, make: TVehicleId): boolean {
    const { cars, clear } = this.#needs;
    const ground = carGround(pose, VEHICLES[make].build.size);

    return cars.around(boxAroundAll(ground)).length === 0 && ground.every(clear);
  }
}
