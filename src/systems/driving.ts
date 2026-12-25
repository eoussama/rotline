import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TCarSpot, TVehicleId } from "../content/vehicles";
import type { TCarPose, TDriverAsks, TKnock, TMotion, TRoad } from "../core/driving";
import type { TLedgerSection } from "../core/ledger";
import type { TPlaces } from "../core/ride";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Cars, TCarSight } from "./cars";
import type { TWalker } from "./horde";

import { isDefined } from "@eoussama/core";

import { VEHICLES } from "../content/vehicles";
import { driveCar, onCar, wayFromCar } from "../core/driving";
import { ledgerSection } from "../core/ledger";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../core/ride";
import { runOver } from "../core/run-over";
import { fromGround, UPRIGHT } from "../core/slant";
import { freeOffer } from "../core/stations";
import { boxAround, length, sub, ZERO } from "../core/vec";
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
  /** Lists the zombies on their feet around a point, and how far off */
  readonly walkers: (at: TVec, reach: number) => readonly TWalker[];
  /** Whether nothing's in the way of someone standing at a spot, or going there from another */
  readonly fits: (ground: TBox) => boolean;
  readonly open: (from: TVec, to: TVec) => boolean;
  /** Whether whoever's turn it is may drive a make */
  readonly may: (make: TVehicleId) => boolean;
  /** A car ran into something */
  readonly crashed: (car: number, knock: TKnock) => void;
  /** A car ran into a zombie */
  readonly ranOver: (hit: TRunDown) => void;
}

/**
 * A zombie a car ran into: how much that takes, as a share of a walker's health, which way it sends it, and how fast.
 */
export interface TRunDown {
  readonly zombie: Zombie;
  readonly harm: number;
  readonly way: TVec;
  readonly speed: number;
}

/**
 * The cars people get into: who's in which, and how each moves, by its driver's hand or on its own once they've
 * jumped out. A driver's own device drives ahead of whoever runs the game, as it does with walking.
 */
export class Driving {
  readonly #needs: TDrivingNeeds;
  readonly #rides = new Map<number, TRide>();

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
    put: (id, { places, rests }, motion) => {
      const car = this.#needs.cars.find(Number(id));

      if (car) {
        this.#place({ ...this.#rideOf(car), places }, rests ? { ...rests, velocity: ZERO, spin: 0 } : motion, rests !== null);
      }

      return isDefined(car);
    },
    drop: (id) => {
      this.#rides.delete(Number(id));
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
   * Finds where someone in a car is.
   *
   * @param seat Their seat, the player's by default
   * @returns Where, or `null` while they're on foot
   */
  aboard(seat = this.#needs.turn.seat): TNullable<TAboard> {
    for (const ride of this.#rides.values()) {
      const place = ride.places.indexOf(seat);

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
    const at = ride && this.#wayOut(ride);

    if (!ride || !at) {
      return null;
    }

    this.#vacate(ride);

    return { at, going: fromGround(ride.motion.velocity) };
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
   * Lets the cars no one drives anymore roll to a stop, on the device that runs the game.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    if (this.#needs.turn.follows) {
      return;
    }

    for (const { id, places: [driver] } of this.going) {
      if (!isDefined(driver)) {
        this.#step(id, NOTHING, seconds);
      }
    }
  }

  /**
   * Takes a car on for a while.
   *
   * @param id The car's map object
   * @param asked What's asked of it
   * @param seconds How long
   */
  #step(id: number, asked: TDriverAsks, seconds: number): void {
    const { road, walkers, cars, crashed, ranOver } = this.#needs;
    const ride = this.#rides.get(id);

    if (!ride || seconds <= 0) {
      return;
    }

    const { build } = VEHICLES[ride.make];
    const { motion: driven, knock, rammed } = driveCar(ride.motion, asked, build, road(id), seconds);
    const { motion, struck } = runOver(driven, build, walkers(driven.at, build.size.length / 2), seconds);
    const { crash: { from, wear }, felt, runOver: { fells, wear: each } } = SETTINGS.cars;

    this.#place({ ...ride, asked }, motion, !isDefined(ride.places[0]) && hasStopped(motion));

    if (knock && knock.speed > from) {
      cars.knock(id, (knock.speed - from) * wear);
      crashed(id, knock);
    }

    for (const { thing, at, sent, lost } of rammed) {
      thing.give(sent, id);

      if (lost > felt) {
        cars.knock(id, lost * wear);
        crashed(id, { at, speed: lost });
      }
    }

    for (const { body: { zombie, mass }, speed, way } of struck) {
      cars.knock(id, mass * Math.min(1, speed / fells) * each);
      ranOver({ zombie, harm: build.heft * (speed / fells) ** 2, way, speed });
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
    const places = leavePlace(ride.places, this.#needs.turn.seat);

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

