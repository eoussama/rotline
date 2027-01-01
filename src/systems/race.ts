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
import { inWorld } from "../core/props";
import { AT_START, gatePay, legSeconds, LINED_UP, passGate, raceOrder, stepRace } from "../core/race";
import { fromGround } from "../core/slant";
import { freeOffer } from "../core/stations";
import { alongTrack, onTrack, trackThrough } from "../core/track";
import { MOST_SEATS } from "../core/turn";
import { add, boxAround, boxAroundAll, circleTouchesBox, inBox, rotate, scale } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";
import { gateTiles, lanesAt, nodeMiddle } from "../world/course";
import { waysAlong } from "../world/lattice";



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
  /** How long the run has gone on for, in seconds */
  readonly now: () => number;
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
  /** How far along the way each checkpoint is, the last of them the finish, from 0 to 1 */
  readonly checkpoints: readonly number[];
  readonly #needs: TRaceNeeds;
  readonly #on: TRaceListeners;
  /** The way, in the world, and how long all of it is over the ground */
  readonly #track: TTrack;
  readonly #whole: number;
  /** The crossings it turns at, by their place along it */
  readonly #turns: readonly number[];
  /** How long each leg may take, in seconds */
  readonly #legs: readonly number[];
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
    const { course, cars, make, tier } = needs;
    const { tileSize } = SETTINGS;

    this.#needs = needs;
    this.#on = on;
    this.#track = trackThrough(course.nodes.map(node => scale(nodeMiddle(node), tileSize)));

    const { marks } = this.#track;
    const ways = waysAlong(course.nodes);

    this.#whole = marks.at(-1) ?? 0;
    this.#turns = course.nodes.flatMap((_, index) => (index > 0 && isDefined(ways[index]) && ways[index] !== ways[index - 1] ? [index] : []));
    this.#gates = course.gates.map(gate => inWorld(gateTiles(course, gate), tileSize));
    this.#legs = course.gates.map((gate, index) => legSeconds((marks[gate] ?? 0) - (marks[course.gates[index - 1] ?? 0] ?? 0), VEHICLES[make].build.top, index + 1, tier));
    this.checkpoints = course.gates.map(gate => (marks[gate] ?? 0) / this.#whole);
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
   * What the clock shows: what's left on it, or before they're off what it starts with.
   *
   * @returns The seconds
   */
  get clock(): number {
    const { phase, timer } = this.#race;

    return phase === "ready" ? RACE.clock.start + this.#secondsFor(1) : timer;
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
    return this.#race.home.includes(seat);
  }

  /**
   * Checks whether nothing harms a racer's car: they're home, or only just back at a checkpoint.
   *
   * @param seat Their seat
   * @returns Whether nothing does
   */
  isSafe(seat: number): boolean {
    return this.isHome(seat) || this.racer(seat).held > 0;
  }

  /**
   * Everyone in it, whoever's ahead first, along with those who got home before they left.
   *
   * @returns Their seats
   */
  get order(): readonly number[] {
    return this.#race.final.length > 0 ? this.#race.final : raceOrder(this.#race, this.#needs.seats().map(({ id }) => ({ seat: id, passed: this.racer(id).passed, along: this.#alongOf(id) })));
  }

  /**
   * How much of the way a racer has behind them.
   *
   * @param seat Their seat
   * @returns The share, from 0 to 1
   */
  share(seat: number): number {
    return this.#alongOf(seat) / this.#whole;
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
    const { phase } = this.#race;

    this.#race = stepRace(this.#race, seconds, seats().map(({ id }) => id), this.#secondsFor(1));
    this.#trace();

    if (phase === "ready" && this.#race.phase === "on") {
      this.#on.off();
    }

    // Everyone's own device has them a little farther on than others do, so who came in where is said just once.
    if (phase === "on" && this.#race.phase === "over") {
      this.#race = { ...this.#race, final: this.order };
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

    this.#needs.seats().forEach(({ id, player }) => this.#age(id, player.dead, seconds));
    this.#trace();
  }

  /**
   * What a racer can do about being stuck: be back at the last checkpoint.
   *
   * @returns The offer, or `null` before they're off, for whoever's just back there, and for whoever's home
   */
  get offer(): TNullable<TOffer> {
    return this.#race.phase === "on" && !this.isSafe(this.#needs.turn.seat) ? { ...freeOffer("ride", t("Back to the last checkpoint")), hold: true } : null;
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

    if (isDefined(car) && driving.lineUp(car, this.#poseFor(racer.passed, seat, car), RACE.built)) {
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
      // Whoever had their seat before may have got home, and keeps their place.
      this.#race = { ...this.#race, home: this.#race.home.map((home, index) => (home === seat ? MOST_SEATS + index : home)) };
      // How often that one was brought back goes on, or the others could miss that someone else is here.
      this.#racers.set(seat, { ...AT_START, backs: this.racer(seat).backs, passed: Math.min(RACE.legs - 1, ...others) });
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
    const from = this.#alongOf(seat) + ahead;

    // Past the finish there's no more road, and whoever's home is at the end of it.
    if (from >= this.#whole) {
      return null;
    }

    for (let tries = 0; tries < ASTRAY.tries; tries++) {
      const along = from + Math.random() * over;
      const { at, way } = onTrack(this.#track, along);
      const spot = add(at, fromGround(scale(rotate(way, Math.PI / 2), (Math.random() * 2 - 1) * ASTRAY.aside * SETTINGS.tileSize)));

      if (along < this.#whole && !views.some(view => circleTouchesBox(spot, UNSEEN, view)) && clear(boxAround(spot, ROOM))) {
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
    const along = this.#alongOf(seat);
    const { passed } = onTrack(this.#track, along);
    const its = alongTrack(this.#track, at, Math.max(0, passed - 4), Math.min(this.#track.points.length - 1, passed + 5));

    return its.along < along - RACE.swarm.behind || its.off > RACE.swarm.over;
  }

  /**
   * Where a racer goes next: the next turn, or the next checkpoint if that's sooner, and right by one, what's after it.
   *
   * @param seat Their seat
   * @returns Where, or `null` once they're home
   */
  next(seat: number): TNullable<TRaceMark> {
    const { passed } = this.racer(seat);
    const goal = this.#needs.course.gates[passed];

    if (!isDefined(goal)) {
      return null;
    }

    const start = onTrack(this.#track, this.#alongOf(seat) + TURNING).passed;
    const to = Math.min(goal, this.#turns.find(turn => turn > start) ?? goal);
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
        put: (_, { phase, reached, home, final }, timer) => {
          this.#race = { phase, reached, home, final, timer };

          return true;
        },
      })],
      ["racers", ledgerSection<Pick<TRacer, "backs" | "homeAt" | "passed">, number>({
        list: () => Array.from(this.#racers, ([seat, { passed, backs, homeAt, held }]) => [seat, { passed, backs, homeAt }, held]),
        put: (seat, { passed, backs, homeAt }, held) => {
          this.#racers.set(Number(seat), { passed, backs, homeAt, held, down: this.racer(Number(seat)).down });

          return true;
        },
        drop: seat => this.#racers.delete(Number(seat)),
      })],
    ];
  }

  /**
   * How long a leg may take.
   *
   * @param leg Which, from 1
   * @returns The seconds, or 0 past the last
   */
  #secondsFor(leg: number): number {
    return this.#legs[leg - 1] ?? 0;
  }

  /**
   * How far along the way a racer is.
   *
   * @param seat Their seat
   * @returns How far, over the ground
   */
  #alongOf(seat: number): number {
    return this.#along.get(seat) ?? 0;
  }

  /**
   * Counts down how long a racer's wheels are still held, and up how long they've been down.
   *
   * @param seat Their seat
   * @param dead Whether they're down
   * @param seconds The seconds that passed
   * @returns How they do then
   */
  #age(seat: number, dead: boolean, seconds: number): TRacer {
    const was = this.racer(seat);
    const racer = { ...was, held: Math.max(0, was.held - seconds), down: dead ? was.down + seconds : 0 };

    this.#racers.set(seat, racer);

    return racer;
  }

  /**
   * Notes how far along the way everyone is, on the leg they're on.
   */
  #trace(): void {
    const { course: { gates }, seats } = this.#needs;

    for (const { id } of seats()) {
      const { passed } = this.racer(id);

      this.#along.set(id, this.isHome(id) ? this.#whole : alongTrack(this.#track, this.#spotOf(id), gates[passed - 1] ?? 0, gates[passed]).along);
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
    const racer = this.#age(seat, dead, seconds);
    const gate = this.#gates[racer.passed];

    if (this.#race.phase !== "on") {
      return;
    }

    if (racer.down >= RACE.back.down && this.#needs.returns()) {
      this.bring();
    }
    else if (gate && !dead && inBox(this.#spotOf(seat), gate)) {
      this.#pass(racer);
    }
  }

  /**
   * Has whoever's turn it is through the next checkpoint.
   *
   * @param racer How they do
   */
  #pass(racer: TRacer): void {
    const { turn: { seat }, now } = this.#needs;
    const { timer } = this.#race;
    const passed = passGate(this.#race, racer, seat, this.#secondsFor(racer.passed + 2), now());

    this.#race = passed.race;
    this.#racers.set(seat, passed.racer);
    this.#on.passed(passed.racer.passed, passed.gained, gatePay(passed.race, passed.racer.passed, seat, this.order.length - 1, timer));
  }

  /**
   * Finds where a racer is put back: where the cars line up at the last checkpoint they got through, each in a place of
   * their own if it's free, or wherever along the way after it there's room.
   *
   * @param passed How many they got through
   * @param seat Their seat
   * @param car The car they're put back in
   * @returns How it stands there
   */
  #poseFor(passed: number, seat: number, car: number): TCarPose {
    const { course, course: { gates } } = this.#needs;
    const from = gates[passed - 1] ?? 0;
    const { spots, heading } = lanesAt(course, from);
    const usual = [...spots.slice(seat, seat + 1), ...spots].map(spot => ({ at: scale(spot, SETTINGS.tileSize), heading }));
    const start = this.#track.marks[from] ?? 0;
    const farther = Array.from({ length: FARTHER.most / FARTHER.step }, (_, index) => {
      const { at, way } = onTrack(this.#track, start + (index + 1) * FARTHER.step * SETTINGS.tileSize);

      return { at, heading: Math.atan2(way.y, way.x) };
    });

    return [...usual, ...farther].find(pose => this.#hasRoom(pose, car)) ?? usual[0] ?? { at: this.#track.points[from] ?? { x: 0, y: 0 }, heading };
  }

  /**
   * Checks whether there's room for a car to stand somewhere.
   *
   * @param pose How it would
   * @param car The car
   * @returns Whether there is
   */
  #hasRoom(pose: TCarPose, car: number): boolean {
    const { cars, clear, make } = this.#needs;
    const ground = carGround(pose, VEHICLES[make].build.size);
    const near = cars.around(boxAroundAll(ground));

    // Where it stands itself isn't clear for it being there, but it got there, so only another car could be in its way.
    return near.every(({ id }) => id === car) && (near.length > 0 || ground.every(clear));
  }
}
