import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TCarSpot, TVehicleId } from "../content/vehicles";
import type { TCarPose, TDriverAsks, TKnock, TMotion, TRoad } from "../core/driving";
import type { TLedgerSection } from "../core/ledger";
import type { TPlaces } from "../core/ride";
import type { TBody } from "../core/run-over";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Cars, TCarSight } from "./cars";
import type { TCarCore, TCarLook } from "./looks";

import { isDefined } from "@eoussama/core";

import { VEHICLES } from "../content/vehicles";
import { driveCar, offBy, onCar, shifted, wayFromCar } from "../core/driving";
import { ledgerSection } from "../core/ledger";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../core/ride";
import { runOver } from "../core/run-over";
import { fromGround, UPRIGHT } from "../core/slant";
import { freeOffer } from "../core/stations";
import { boxAround, length, scale, sub, ZERO } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * How much nearer the viewer whoever rides on a car is drawn than it is, and one farther down the screen than another
 * for each world unit.
 */
const OVER = { car: 0.0005, below: 0.00001 } as const;

/**
 * What a car no one drives is asked: nothing, so it rolls to a stop.
 */
const NOTHING: TDriverAsks = { move: ZERO, handbrake: false };

/**
 * Where a car's driver is, for all that looks for them: its middle.
 */
const INSIDE: TCarSpot = { x: 0, y: 0, up: 0 };

/**
 * How long a car driven here ahead of another device's word leaves be what it ran into that gave, in seconds: that
 * device sends it off a moment later, or never does, and then it's in the way again.
 */
const GIVEN = 1.5;

/**
 * How fast a car someone here just let go of is brought to where whoever runs the game has it, the share of the way
 * left after a second being next to nothing, and how near it is right there, in world units.
 */
const PARTED = { ease: 8, close: 0.5 } as const;

/**
 * How far behind its driver's orders a car driven from another device is shown on the one that runs the game, in
 * seconds, so that it goes evenly though they come in fits and starts: what that settles at and how fast, and the most.
 */
const BEHIND = { even: 0.014, settles: 2, most: 0.04 } as const;

/**
 * How long where cars were is remembered, in milliseconds, for the shots of those who ride on them and see them late.
 */
const REMEMBERED = 450;

/**
 * A car someone has got into since the town parked it.
 */
export interface TRide {
  readonly id: number;
  readonly make: TVehicleId;
  readonly places: TPlaces;
  readonly motion: TMotion;
  /** Whether it stands still with no one at the wheel */
  readonly rests: boolean;
  /** What its driver last asked of it, for its sound and the marks it leaves */
  readonly asked: TDriverAsks;
}

/**
 * What's true of a car someone has got into: who's in it, and how it stands once it's at rest.
 */
interface TRideState {
  readonly places: TPlaces;
  readonly rests: TNullable<TCarPose>;
}

/**
 * What the player can do about a car where they stand, or in the one they're in.
 */
export interface TRideInReach {
  readonly offer: TOffer;
  readonly distance: number;
  readonly view: TNullable<Actor>;
  /** The car's map object */
  readonly car: number;
}

/**
 * A spot on a car: where it's drawn, and how deep, in front of the car it's on.
 */
export interface TPerch {
  readonly at: TVec;
  readonly depth: number;
}

/**
 * Where someone in a car is: where they're drawn, whether they're at the wheel, inside it, and where an animal that
 * comes along with them rides.
 */
export interface TAboard extends TPerch {
  readonly ride: TRide;
  readonly drives: boolean;
  readonly pet: TPerch;
  /** Finds where the car's side comes nearest to a point */
  readonly edge: (point: TVec) => TVec;
}

/**
 * How someone gets out of a car: where to, and how fast the car had them going, in the world.
 */
export interface TWayOut {
  readonly at: TVec;
  readonly going: TVec;
}

/**
 * What driving needs from the rest of the game.
 */
export interface TDrivingNeeds {
  readonly cars: Pick<Cars, "find" | "knock" | "nearest" | "stand">;
  readonly turn: Turn;
  /** What a car drives over and into */
  readonly road: (car: number) => TRoad;
  /** Lists whoever is on their feet around a point, and how far off */
  readonly walkers: (at: TVec, reach: number) => readonly TInTheWay[];
  /** Whether nothing's in the way of someone standing at a spot, or going there from another */
  readonly fits: (ground: TBox) => boolean;
  readonly open: (from: TVec, to: TVec) => boolean;
  /** Whether whoever's turn it is may drive a make */
  readonly may: (make: TVehicleId) => boolean;
  /** A car ran into something */
  readonly crashed: (car: number, knock: TKnock) => void;
}

/**
 * How a car ran into someone: how much that takes, as a share of a walker's health, which way it sends them, and how
 * fast it went.
 */
export interface TRunDown {
  readonly harm: number;
  readonly way: TVec;
  readonly speed: number;
}

/**
 * Someone on their feet, for a car to run into.
 */
export interface TInTheWay extends Omit<TBody, "fresh"> {
  /** Whoever it is, for a car that ran into them to know them by */
  readonly who: object;
  /** Has them take it */
  readonly hit: (blow: TRunDown) => void;
}

/**
 * How a car moves by orders from another device, ahead of where it's shown, and how far, in seconds.
 */
interface TAhead {
  readonly motion: TMotion;
  readonly by: number;
}

/**
 * Where every car that moved was at one moment.
 */
interface TMoment {
  readonly time: number;
  readonly motions: ReadonlyMap<number, TMotion>;
}

/**
 * The cars people get into: who's in which, and how each moves, by its driver's hand or on its own once they've
 * jumped out. A driver's own device drives ahead of whoever runs the game, as it does with walking.
 */
export class Driving {
  readonly #needs: TDrivingNeeds;
  readonly #rides = new Map<number, TRide>();
  /** What each car ran into lately, and for how many seconds of its driver's time it leaves that be */
  readonly #met = new Map<number, Map<object, number>>();
  /** Who last drove each car, whose doing it is what that runs into on its own */
  readonly #drove = new Map<number, number>();
  /** How the cars driven from other devices move, on the one that runs the game */
  readonly #ahead = new Map<number, TAhead>();
  /** Where cars come to rest that another device moves, once they're shown to have got there */
  readonly #due = new Map<number, TCarPose>();
  /** The cars driven on this device ahead of the word of the one that runs the game */
  readonly #led = new Set<number>();
  /** How far off cars let go of here still are from where that has them */
  readonly #parted = new Map<number, TCarPose>();
  /** Where cars were over the last moments, the newest last */
  #moments: readonly TMoment[] = [];

  /**
   * Starts with every car where the town parked it.
   *
   * @param needs What it needs from the rest of the game
   */
  constructor(needs: TDrivingNeeds) {
    this.#needs = needs;
  }

  /**
   * Every car someone has got into: who's in it, how it stands, and on the go, how it moves.
   */
  readonly ledger: TLedgerSection = ledgerSection<TRideState, TMotion>({
    list: () => Array.from(this.#rides.values(), ({ id, places, rests, motion }) => [id, { places, rests: rests ? { at: motion.at, heading: motion.heading } : null }, motion] as const),
    put: (key, { places, rests }, motion) => {
      const id = Number(key);
      const car = this.#needs.cars.find(id);

      if (!car) {
        return false;
      }

      const ride = this.#rideOf(car);

      // One that's known here goes on as it does: who's in it is so at once, but it's seen a moment after it was.
      if (this.#needs.turn.follows && this.#rides.has(id)) {
        this.#place({ ...ride, places }, ride.motion, false);

        if (rests) {
          this.#due.set(id, rests);
        }
        else {
          this.#due.delete(id);
        }
      }
      else {
        this.#place({ ...ride, places }, rests ? { ...rests, velocity: ZERO, spin: 0 } : motion, rests !== null);
      }

      return true;
    },
    drop: (id) => {
      this.#forget(Number(id));
      this.#needs.cars.stand(Number(id), null, true);
    },
  });

  /**
   * Every car someone has got into that isn't at rest.
   *
   * @returns The cars
   */
  get going(): readonly TRide[] {
    return [...this.#rides.values()].filter(({ rests }) => !rests);
  }

  /**
   * What everyone's shown of the cars on the go, wherever they are.
   *
   * @returns Each car
   */
  get looks(): TCarLook[] {
    return this.going.map(({ id, motion, asked }) => ({ id, motion, asked }));
  }

  /**
   * Finds the car someone is in, and exactly how it moves by their hand.
   *
   * @param seat Their seat
   * @returns It, or `null` while they're on foot
   */
  core(seat: number): TNullable<TCarCore> {
    const aboard = this.aboard(seat);

    return aboard && { car: aboard.ride.id, motion: aboard.drives ? this.#ahead.get(aboard.ride.id)?.motion ?? aboard.ride.motion : null };
  }

  /**
   * Finds where someone in a car is, or was a while ago in the one they're in now.
   *
   * @param seat Their seat, the player's by default
   * @param lag How long ago, in milliseconds
   * @returns Where, or `null` while they're on foot
   */
  aboard(seat = this.#needs.turn.seat, lag = 0): TNullable<TAboard> {
    for (const now of this.#rides.values()) {
      const place = now.places.indexOf(seat);
      const ride = place > 0 && lag > 0 ? { ...now, motion: this.#past(now, lag) } : now;

      if (place !== -1) {
        const { body: { deck, pet }, build: { size } } = VEHICLES[ride.make];

        return {
          ride,
          ...this.#perch(ride, deck[place - 1] ?? INSIDE),
          drives: place === 0,
          pet: this.#perch(ride, pet),
          edge: point => sub(point, fromGround(wayFromCar(ride.motion, size, point))),
        };
      }
    }

    return null;
  }

  /**
   * Finds where something on a car is drawn.
   *
   * @param ride The car
   * @param spot Where on it
   * @returns Where, and how deep
   */
  #perch(ride: TRide, spot: TCarSpot): TPerch {
    const { at } = ride.motion;
    const { x, y } = onCar(ride.motion, spot);

    return { at: { x, y: y - spot.up * UPRIGHT }, depth: (this.#needs.cars.find(ride.id)?.depth ?? 0) + OVER.car + (y - at.y) * OVER.below };
  }

  /**
   * Lists whoever is in a car.
   *
   * @param car The car's map object
   * @returns Their seats, the driver's first
   */
  riders(car: number): number[] {
    return this.#rides.get(car)?.places.filter(isDefined) ?? [];
  }

  /**
   * Finds the car the player can get into where they stand, or the way out of the one they're in.
   *
   * @param feet Where they stand
   * @returns It, or `null`
   */
  nearest(feet: TVec): TNullable<TRideInReach> {
    const aboard = this.aboard();

    if (aboard) {
      const { ride: { id, motion } } = aboard;

      return { offer: freeOffer("ride", length(motion.velocity) > SETTINGS.cars.jump.safe ? t("Jump out") : t("Get out")), distance: 0, view: null, car: id };
    }

    const car = this.#needs.cars.nearest(feet, SETTINGS.cars.reach);
    const places = car && takePlace(this.#rideOf(car).places, this.#needs.turn.seat, this.#needs.may(car.car.make));

    if (!car || !places) {
      return null;
    }

    const { drive, ride, build: { size } } = VEHICLES[car.car.make];

    return {
      offer: freeOffer("ride", places[0] === this.#needs.turn.seat ? drive : ride),
      distance: length(fromGround(wayFromCar(car.pose, size, feet))),
      view: car.view,
      car: car.id,
    };
  }

  /**
   * Has the player get into a car: at the wheel if no one's there and they may drive it, or else on it.
   *
   * @param id The car's map object
   * @returns Whether there was a place for them
   */
  board(id: number): boolean {
    const { cars, turn, may } = this.#needs;
    const car = cars.find(id);
    const ride = car && !this.aboard() ? this.#rideOf(car) : null;
    const places = ride && takePlace(ride.places, turn.seat, may(ride.make));

    if (!ride || !places) {
      return false;
    }

    // Off the ground the town parked it on, or it would stand in its own way.
    this.#place({ ...ride, places }, ride.motion, false);

    return true;
  }

  /**
   * Has the player get out of the car they're in, by a door with room to stand, or jump off it while it goes.
   *
   * @returns Where they get to, or `null` when they're in none, or there's no room round it
   */
  leave(): TNullable<TWayOut> {
    const ride = this.aboard()?.ride;
    const at = this.beside();

    if (!ride || !at) {
      return null;
    }

    this.#vacate(ride);

    return { at, going: fromGround(ride.motion.velocity) };
  }

  /**
   * Finds where there's room to stand beside the car someone is in.
   *
   * @param seat Their seat, the player's by default
   * @returns Where, or `null` when they're in none, or there's no room round it
   */
  beside(seat = this.#needs.turn.seat): TNullable<TVec> {
    const aboard = this.aboard(seat);

    return aboard && this.#wayOut(aboard.ride);
  }

  /**
   * Takes everyone out of a car that blew up, which goes nowhere anymore.
   *
   * @param id The car's map object
   * @returns The seats of those who were in it, and where each ends up: beside it, or with no room there, in it
   */
  wreck(id: number): { readonly seat: number; readonly at: TVec }[] {
    const ride = this.#rides.get(id);

    if (!ride) {
      return [];
    }

    const at = this.#wayOut(ride) ?? ride.motion.at;
    const thrown = this.riders(id).map(seat => ({ seat, at }));

    this.#ahead.delete(id);
    this.#place({ ...ride, places: ride.places.map(() => null), asked: NOTHING }, ride.motion, true);

    return thrown;
  }

  /**
   * Takes someone out of whatever car they're in, wherever that leaves them, such as when they go from the run.
   *
   * @param seat Their seat
   */
  vacate(seat: number): void {
    const aboard = this.aboard(seat);

    if (aboard) {
      this.#needs.turn.as(seat, () => this.#vacate(aboard.ride));
    }
  }

  /**
   * Has the player drive the car they're at the wheel of.
   *
   * @param asked What they ask of it
   * @param seconds How long, by their own clock
   */
  drive(asked: TDriverAsks, seconds: number): void {
    const aboard = this.aboard();

    if (aboard?.drives) {
      this.#step(aboard.ride.id, asked, seconds);
    }
  }

  /**
   * Lets the cars no one drives anymore roll to a stop, on the device that runs the game, shows those driven from other
   * devices, and remembers where every car is.
   *
   * @param seconds The frame time
   * @param own The frame time by the players' own clocks
   */
  update(seconds: number, own = seconds): void {
    const { turn } = this.#needs;

    if (turn.follows) {
      return;
    }

    // Another device ran the game till now, and had these come to rest.
    for (const [id, pose] of this.#due) {
      this.#follow(id, pose, NOTHING, true, Infinity);
    }

    for (const { id, places: [driver] } of this.going) {
      if (!isDefined(driver)) {
        turn.as(this.#drove.get(id) ?? turn.seat, () => this.#step(id, NOTHING, seconds));
      }
    }

    for (const [id, { motion, by }] of this.#ahead) {
      const ride = this.#rides.get(id);
      const behind = Math.max(0, Math.min(BEHIND.most, BEHIND.even + (by - own - BEHIND.even) * Math.exp(-BEHIND.settles * own)));

      if (ride) {
        this.#ahead.set(id, { motion, by: behind });
        this.#place(ride, shifted(motion, { at: scale(fromGround(motion.velocity), -behind), heading: -motion.spin * behind }), false);
      }
    }

    if (turn.lags.some(lag => lag > 0)) {
      this.#remember(performance.now());
    }
  }

  /**
   * Has the cars that others drive go as they were told of, on a device that follows another's game. The one its own
   * player drives goes ahead of that.
   *
   * @param told The cars on the go, by what's shown by now
   * @param seconds The frame time
   */
  follow(told: readonly TCarLook[], seconds: number): void {
    for (const { id, places: [driver] } of [...this.#rides.values()]) {
      const look = told.find(car => car.id === id);
      const rest = this.#due.get(id);

      if (driver === this.#needs.turn.here) {
        this.#led.add(id);
      }
      else if (look) {
        this.#follow(id, look.motion, look.asked, false, seconds);
      }
      else if (rest) {
        this.#follow(id, rest, NOTHING, true, seconds);
      }
    }
  }

  /**
   * Puts the car the player drives where it should be, by the word of whoever runs the game.
   *
   * @param motion How it moves
   */
  lead(motion: TMotion): void {
    const aboard = this.aboard();

    if (aboard?.drives) {
      this.#place(aboard.ride, motion, false);
    }
  }

  /**
   * Moves a car another device drives to where that has it. One that was driven here was ahead of that, and gets there
   * a little each frame.
   *
   * @param id The car's map object
   * @param to How it moves there, or where it came to rest
   * @param asked What's asked of it
   * @param rests Whether it came to rest there
   * @param seconds The frame time
   */
  #follow(id: number, to: TCarPose | TMotion, asked: TDriverAsks, rests: boolean, seconds: number): void {
    const ride = this.#rides.get(id);

    if (!ride) {
      return;
    }

    if (this.#led.delete(id)) {
      this.#parted.set(id, offBy(to, ride.motion));
    }

    const off = this.#parted.get(id);
    const left = Math.exp(-PARTED.ease * seconds);
    const by = off && { at: scale(off.at, left), heading: off.heading * left };
    const motion = { velocity: ZERO, spin: 0, ...to };

    if (by && length(by.at) > PARTED.close) {
      this.#parted.set(id, by);
      this.#place({ ...ride, asked }, shifted(motion, by), false);

      return;
    }

    this.#parted.delete(id);
    this.#place({ ...ride, asked }, motion, rests);

    if (rests) {
      this.#due.delete(id);
    }
  }

  /**
   * Remembers where every car on the go is.
   *
   * @param now The time, in milliseconds
   */
  #remember(now: number): void {
    const motions = new Map(this.going.map(({ id, motion }) => [id, motion]));

    this.#moments = [...this.#moments.filter(({ time }) => now - time < REMEMBERED), { time: now, motions }];
  }

  /**
   * Finds how a car moved a while ago, or as long ago as is remembered.
   *
   * @param ride The car
   * @param lag How long ago, in milliseconds
   * @returns How it moved then, or how it does now if it stood still
   */
  #past(ride: TRide, lag: number): TMotion {
    const then = performance.now() - lag;
    const moment = this.#moments.findLast(({ time }) => time <= then) ?? this.#moments[0];

    return moment?.motions.get(ride.id) ?? ride.motion;
  }

  /**
   * Forgets all about a car, which stands where the town parked it.
   *
   * @param id The car's map object
   */
  #forget(id: number): void {
    [this.#rides, this.#met, this.#drove, this.#ahead, this.#due, this.#led, this.#parted].forEach(known => known.delete(id));
  }

  /**
   * Finds what a car ran into so lately that it leaves it be, as the time its driver took passes.
   *
   * @param id The car's map object
   * @param seconds How much passed
   * @returns All of it, to add to
   */
  #lately(id: number, seconds: number): Map<object, number> {
    const met = new Map([...this.#met.get(id) ?? []].flatMap(([what, left]) => (left > seconds ? [[what, left - seconds]] : [])));

    this.#met.set(id, met);

    return met;
  }

  /**
   * Takes a car on for a while.
   *
   * @param id The car's map object
   * @param asked What's asked of it
   * @param seconds How long
   */
  #step(id: number, asked: TDriverAsks, seconds: number): void {
    const { road, walkers, cars, crashed, turn } = this.#needs;
    const ride = this.#rides.get(id);

    if (!ride || seconds <= 0) {
      return;
    }

    const { build } = VEHICLES[ride.make];
    const { crash: { from, wear }, felt, runOver: { again, fells, wear: each } } = SETTINGS.cars;
    const met = this.#lately(id, seconds);
    const { hold, around } = road(id);

    const clear: TRoad = {
      hold,
      around: (area) => {
        const { blocks, gives } = around(area);

        return { blocks, gives: gives.filter(({ what }) => !met.has(what)) };
      },
    };

    const ahead = this.#ahead.get(id);
    const { motion: driven, knock, rammed } = driveCar(ahead?.motion ?? ride.motion, asked, build, clear, seconds);
    const { motion, struck } = runOver(driven, build, walkers(driven.at, build.size.length / 2).map(body => ({ ...body, fresh: !met.has(body.who) })), seconds);

    if (!turn.follows && isDefined(ride.places[0]) && !turn.mine) {
      this.#rides.set(id, { ...ride, asked });
      this.#ahead.set(id, { motion, by: (ahead?.by ?? BEHIND.even) + seconds });
    }
    else {
      this.#place({ ...ride, asked }, motion, !isDefined(ride.places[0]) && hasStopped(motion));
    }

    if (knock && knock.speed > from) {
      cars.knock(id, (knock.speed - from) * wear);
      crashed(id, knock);
    }

    for (const { thing, at, sent, lost } of rammed) {
      // Till word comes that it gave, it would be run into over and over.
      if (turn.follows) {
        met.set(thing.what, GIVEN);
      }

      thing.give(sent, id);

      if (lost > felt) {
        cars.knock(id, lost * wear);
        crashed(id, { at, speed: lost });
      }
    }

    for (const { body: { who, hit, mass }, speed, way } of struck) {
      met.set(who, again);
      cars.knock(id, mass * Math.min(1, speed / fells) * each);
      hit({ harm: build.heft * (speed / fells) ** 2, way, speed });
    }
  }

  /**
   * Finds where there's room to get out of a car.
   *
   * @param ride The car
   * @returns The nearest spot to its driver's door someone can stand at and walk to from it, or `null` with none
   */
  #wayOut(ride: TRide): TNullable<TVec> {
    const { motion, make } = ride;
    const { fits, open } = this.#needs;
    const way = waysOut(motion, VEHICLES[make].build.size).find(({ from, to }) => fits(boxAround(to, SETTINGS.player.radius)) && open(from, to));

    return way?.to ?? null;
  }

  /**
   * Has whoever's turn it is out of a car. With no one at the wheel, it rolls on by itself, or rests where it stands.
   *
   * @param ride The car
   */
  #vacate(ride: TRide): void {
    const { seat } = this.#needs.turn;
    const places = leavePlace(ride.places, seat);

    if (ride.places[0] === seat) {
      this.#drove.set(ride.id, seat);
      this.#ahead.delete(ride.id);
    }

    this.#place({ ...ride, places, asked: NOTHING }, ride.motion, !isDefined(places[0]) && hasStopped(ride.motion));
  }

  /**
   * Puts a car somewhere, and has it stand there.
   *
   * @param ride The car
   * @param motion How it moves
   * @param rests Whether it's at rest
   */
  #place(ride: TRide, motion: TMotion, rests: boolean): void {
    this.#rides.set(ride.id, { ...ride, motion: rests ? { ...motion, velocity: ZERO, spin: 0 } : motion, rests });
    this.#needs.cars.stand(ride.id, motion, rests);
  }

  /**
   * Finds what's known of a car as something to get into, which for one no one has yet is that it stands still.
   *
   * @param car The car
   * @returns It
   */
  #rideOf(car: TCarSight): TRide {
    const { id, pose: { at, heading }, car: { make } } = car;

    return this.#rides.get(id) ?? { id, make, places: placesOf(VEHICLES[make].body), motion: { at, heading, velocity: ZERO, spin: 0 }, rests: true, asked: NOTHING };
  }
}

