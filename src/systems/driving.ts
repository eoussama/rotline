import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TVehicleId } from "../content/vehicles";
import type { TCarPose, TDriven, TDriverAsks, TKnock, TMotion, TRoad } from "../core/driving";
import type { TLedgerSection } from "../core/ledger";
import type { TPlaces } from "../core/ride";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Cars, TCarSight } from "./cars";

import { isDefined } from "@eoussama/core";

import { VEHICLES } from "../content/vehicles";
import { driveCar, onCar, wayFromCar } from "../core/driving";
import { ledgerSection } from "../core/ledger";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../core/ride";
import { fromGround, UPRIGHT } from "../core/slant";
import { freeOffer } from "../core/stations";
import { boxAround, length, ZERO } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * What a car no one drives is asked: nothing, so it rolls to a stop.
 */
const NOTHING: TDriverAsks = { move: ZERO, handbrake: false };

/**
 * A car someone has got into since the town parked it.
 */
interface TRide {
  readonly id: number;
  readonly make: TVehicleId;
  places: TPlaces;
  motion: TMotion;
  /** Whether it stands still with no one at the wheel */
  rests: boolean;
  /** What its driver last asked of it, and how fast its tires slide, for its sound and the marks it leaves */
  asked: TDriverAsks;
  slide: number;
}

/**
 * A car someone has got into, for whoever shows it or rides in it.
 */
export type TRideSight = Readonly<TRide>;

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
 * Where someone in a car is: where they stand for all that reaches for them, how high up, and whether they're at the
 * wheel, inside it.
 */
export interface TAboard {
  readonly ride: TRideSight;
  readonly at: TVec;
  readonly up: number;
  readonly drives: boolean;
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
  /** Whether nothing's in the way of someone standing at a spot, or going there from another */
  readonly fits: (ground: TBox) => boolean;
  readonly open: (from: TVec, to: TVec) => boolean;
  /** Whether whoever's turn it is may drive a make */
  readonly may: (make: TVehicleId) => boolean;
  /** A car ran into something */
  readonly crashed: (car: number, knock: TKnock) => void;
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
  get going(): readonly TRideSight[] {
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
        const spot = VEHICLES[ride.make].body.deck[place - 1];

        return { ride, at: spot ? onCar(ride.motion, spot) : ride.motion.at, up: (spot?.up ?? 0) * UPRIGHT, drives: place === 0 };
      }
    }

    return null;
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
    const places = car && takePlace(this.#placesIn(car), this.#needs.turn.seat, this.#needs.may(car.car.make));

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
    const places = car && !this.aboard() && takePlace(this.#placesIn(car), turn.seat, may(car.car.make));

    if (!car || !places) {
      return false;
    }

    const ride = this.#rideOf(car);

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
    const { road, cars, crashed } = this.#needs;
    const ride = this.#rides.get(id);

    if (!ride || seconds <= 0) {
      return;
    }

    const { motion, knock, slide }: TDriven = driveCar(ride.motion, asked, VEHICLES[ride.make].build, road(id), seconds);
    const { from, wear } = SETTINGS.cars.crash;

    this.#place({ ...ride, asked, slide }, motion, !isDefined(ride.places[0]) && hasStopped(motion));

    if (knock && knock.speed > from) {
      cars.knock(id, (knock.speed - from) * wear);
      crashed(id, knock);
    }
  }

  /**
   * Finds where there's room to get out of a car.
   *
   * @param ride The car
   * @returns The nearest spot to its driver's door someone can stand at and walk to from it, or `null` with none
   */
  #wayOut(ride: TRideSight): TNullable<TVec> {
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
  #vacate(ride: TRideSight): void {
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
    this.#rides.set(ride.id, { ...ride, motion: rests ? { ...motion, velocity: ZERO, spin: 0 } : motion, rests, slide: rests ? 0 : ride.slide });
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

    return this.#rides.get(id) ?? { id, make, places: placesOf(VEHICLES[make].body), motion: { at, heading, velocity: ZERO, spin: 0 }, rests: true, asked: NOTHING, slide: 0 };
  }

  /**
   * Finds who's in a car.
   *
   * @param car The car
   * @returns Its places
   */
  #placesIn(car: TCarSight): TPlaces {
    return this.#rideOf(car).places;
  }
}

