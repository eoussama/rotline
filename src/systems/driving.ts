import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TCarSpot, TVehicleId } from "../content/vehicles";
import type { TCarFit, TCarSupply, TCarWorks } from "../core/car-parts";
import type { TCarBuild, TCarPose, TDriverAsks, TKnock, TMotion, TOtherCar, TRoad, TShoved } from "../core/driving";
import type { TCarKit, TGaragePick } from "../core/garage";
import type { TLedgerSection } from "../core/ledger";
import type { TPlaces } from "../core/ride";
import type { TBody } from "../core/run-over";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Cars, TCarSight } from "./cars";
import type { TCarCore, TRideLook } from "./looks";
import type { TStreet } from "./road";

import { isDefined } from "@eoussama/core";

import { vehicleOf } from "../content/vehicles";
import { fitted, lackText, supplyText } from "../core/car-parts";
import { driveCar, fade, offBy, onCar, partOf, shifted, wayFromCar } from "../core/driving";
import { PLAIN_KIT, ramShare, shockOf, soundKit, tunedBuild, wearShare, worked } from "../core/garage";
import { ledgerSection } from "../core/ledger";
import { Moments } from "../core/past";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../core/ride";
import { runOver } from "../core/run-over";
import { fromGround, UPRIGHT } from "../core/slant";
import { freeOffer } from "../core/stations";
import { UNHEARD } from "../core/turn";
import { boxAround, length, sub, ZERO } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * How much nearer the viewer whoever rides on a car is drawn than it is, and one farther down the screen than another
 * for each world unit.
 */
const OVER = { car: 0.0005, below: 0.00001 } as const;

/**
 * What a car no one drives is asked: nothing, so it rolls to a stop. One left standing has its brakes on.
 */
const NOTHING: TDriverAsks = { move: ZERO, keys: false, handbrake: false };
const BRAKED: TDriverAsks = { ...NOTHING, handbrake: true };

/**
 * How long a car that was shoved is on the go, however little it moves, in seconds: one that's pushed along slowly
 * doesn't come to rest between two pushes.
 */
const SHOVED = 0.25;

/**
 * How long a car that someone here ran into goes on by what this device foresees, once that has it standing still, in
 * seconds: by then the one that runs the game has told where it really came to rest.
 */
const FORESEEN = 0.7;

/**
 * Where a car's driver is, for all that looks for them: its middle.
 */
const INSIDE: TCarSpot = { x: 0, y: 0, up: 0 };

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
 * A car someone has got into since the town parked it.
 */
export interface TRide extends TRideLook {
  readonly make: TVehicleId;
  readonly armored: boolean;
  readonly places: TPlaces;
  /** What's fitted to it of all it takes to go, besides the gas it has left */
  readonly fit: TCarFit;
  /** What repair stations did to it */
  readonly kit: TCarKit;
  /** How many times anyone got into it or out of it, which tells newer word of who's in it from older */
  readonly changes: number;
  /** Whether it stands still with no one at the wheel */
  readonly rests: boolean;
}

/**
 * How a car stands at rest, and how much gas it has left.
 */
type TAtRest = Pick<TMotion, "fuel" | keyof TCarPose>;

/**
 * All that's kept of a car someone has got into, or put something in.
 */
interface TKept {
  ride: TRide;
  /** What it ran into lately, and for how many seconds of its driver's time it leaves that be */
  readonly met: Map<object, number>;
  /** Who last drove it or shoved it, whose doing it is what that runs into on its own */
  drove: TNullable<number>;
  /** Whether it was left standing with its brakes on, so that it slides when it's shoved, and how long that's still going on, in seconds */
  braked: boolean;
  shoved: number;
  /** How it moves, driven from another device, on the one that runs the game */
  ahead: TNullable<TAhead>;
  /** Where it comes to rest, moved by another device, once it's shown to have got there */
  due: TNullable<TAtRest>;
  /** Whether it was driven on this device till now, ahead of the word of the one that runs the game */
  led: boolean;
  /** Seconds this device still moves it ahead of that word though no one drives it, as someone here ran into it, and whether that word ever told of it at all */
  foreseen: number;
  told: boolean;
  /** How far off where that has it one let go of here still is */
  parted: TNullable<TCarPose>;
  /** Seconds until its shock hull is charged again */
  charging: number;
}

/**
 * What's true of a car someone has got into, or put something in: who's in it, what's fitted to it, what was done to
 * it, and how it stands once it's at rest.
 */
interface TRideState extends Pick<TRide, "changes" | "fit" | "kit" | "places"> {
  readonly rests: TNullable<TAtRest>;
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
 * Which car someone is in, which of its places they have, and whether that's the one at the wheel.
 */
export interface TRiding {
  readonly ride: TRide;
  readonly place: number;
  readonly drives: boolean;
}

/**
 * Where someone in a car is: where they're drawn, and where an animal that comes along with them rides.
 */
export interface TAboard extends TRiding, TPerch {
  readonly pet: TPerch;
  /** Finds where the car's side comes nearest to a point */
  readonly edge: (point: TVec) => TVec;
}

/**
 * A car someone got out of, and how many times anyone had got in or out of it by then.
 */
export interface TLeft {
  readonly car: number;
  readonly changes: number;
}

/**
 * How someone gets out of a car: where to, how fast the car had them going, in the world, and which it was.
 */
export interface TWayOut {
  readonly at: TVec;
  readonly going: TVec;
  readonly left: TLeft;
}

/**
 * Tells what a car has of all it takes to go.
 *
 * @param ride The car
 * @returns It
 */
function worksOf(ride: TRide): TCarWorks {
  return { ...ride.fit, fuel: ride.motion.fuel };
}

/**
 * Works out how a car drives, with all that's built into it.
 *
 * @param ride The car
 * @returns How
 */
export function buildOf(ride: TRide): TCarBuild {
  return tunedBuild(vehicleOf(ride).build, ride.kit);
}

/**
 * Works out how much running into something that doesn't give wears a car, in pistol hits.
 *
 * @param speed How fast it did
 * @returns How much, nothing for a mere bump
 */
function crashWear(speed: number): number {
  const { from, wear } = SETTINGS.cars.crash;

  return Math.max(0, speed - from) * wear;
}

/**
 * Works out how much one of two cars that ran into each other wears for it, in pistol hits: more the heavier the other
 * is, and far more for one that was run into than for one that did it nose first.
 *
 * @param speed How fast the two met
 * @param doing How much of that was its own doing, from 0 to 1
 * @param ride The car
 * @param other The other one
 * @returns How much
 */
function ramWear(speed: number, doing: number, ride: TRide, other: TRide): number {
  const { doing: gives, done: takes } = SETTINGS.cars.ram;
  const [{ heft }, { heft: its }] = [buildOf(ride), buildOf(other)];

  return crashWear(speed) * ((2 * its) / (heft + its)) * (gives * ramShare(ride.kit) * doing + takes * (1 - doing));
}

/**
 * What driving needs from the rest of the game.
 */
export interface TDrivingNeeds {
  readonly cars: Pick<Cars, "around" | "find" | "knock" | "mend" | "nearest" | "renew" | "rig" | "stand">;
  readonly turn: Turn;
  /** What cars drive over and into, besides each other */
  readonly street: () => TStreet;
  /** Lists whoever is on their feet around a point, and how far off */
  readonly walkers: (at: TVec, reach: number) => readonly TInTheWay[];
  /** A car ran into one of them */
  readonly ranInto: (who: object, blow: TRunDown) => void;
  /** Whether nothing's in the way of someone standing at a spot, or going there from another */
  readonly fits: (ground: TBox) => boolean;
  readonly open: (from: TVec, to: TVec) => boolean;
  /** Whether whoever's turn it is may drive a make, and whether anyone in the run may */
  readonly may: (make: TVehicleId) => boolean;
  readonly driven: (make: TVehicleId) => boolean;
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
export interface TInTheWay extends TBody {
  /** Whoever it is, for a car that ran into them to know them by */
  readonly who: object;
}

/**
 * How a car moves by orders from another device, ahead of where it's shown, and how far, in seconds.
 */
interface TAhead {
  readonly motion: TMotion;
  readonly by: number;
}

/**
 * The cars people get into: who's in which, and how each moves, by its driver's hand or on its own once they've
 * jumped out. A driver's own device drives ahead of whoever runs the game, as it does with walking.
 */
export class Driving {
  readonly #needs: TDrivingNeeds;
  /** Every car someone has got into or put something in, by its map object */
  readonly #kept = new Map<number, TKept>();
  /** Where the cars on the go were over the last moments, for the shots of those who ride on them and see them late */
  readonly #past = new Moments<TMotion>();

  /**
   * Starts with every car where the town parked it.
   *
   * @param needs What it needs from the rest of the game
   */
  constructor(needs: TDrivingNeeds) {
    this.#needs = needs;
  }

  /**
   * Every car someone has got into or put something in: who's in it, what's fitted to it, how it stands, and on the go,
   * how it moves.
   */
  readonly ledger: TLedgerSection = ledgerSection<TRideState, TMotion>({
    list: () => Array.from(this.#kept.values(), ({ ride: { id, places, fit, kit, changes, rests, motion } }) => [id, { places, fit, kit, changes, rests: rests ? { at: motion.at, heading: motion.heading, fuel: motion.fuel } : null }, motion] as const),
    put: (key, { places, fit, kit, changes, rests }, motion) => {
      const { cars, turn: { follows } } = this.#needs;
      const id = Number(key);
      const car = cars.find(id);

      if (!car) {
        return false;
      }

      const known = this.#kept.has(id);
      const ride = { ...this.#rideOf(car), places, fit, kit: soundKit(kit), changes };

      const { at, heading } = ride.motion;
      const sent = follows && !known && !rests && !isDefined(places[0]);

      // One that's known here goes on as it does, and one that was sent off sets off from where it stands: who's in it
      // is so at once, but it's seen a moment after it was.
      const kept = follows && known
        ? this.#place(ride, ride.motion, false)
        : this.#place(ride, rests ? { ...rests, velocity: ZERO, spin: 0 } : { ...motion, ...(sent ? { at, heading } : {}) }, rests !== null);

      // Even one that's new here may yet be shown on the go, before it came to rest.
      kept.due = follows ? rests : null;
      kept.told = true;

      return true;
    },
    drop: id => this.#forget(Number(id)),
  });

  /**
   * Every car that isn't at rest.
   *
   * @returns The cars
   */
  get going(): readonly TRide[] {
    return Array.from(this.#kept.values(), ({ ride }) => ride).filter(({ rests }) => !rests);
  }

  /**
   * Every car a device that follows another's game moves ahead of the word of that: the one its own player drives, and
   * those no one drives that they ran into.
   *
   * @returns The cars
   */
  get led(): readonly TRide[] {
    return Array.from(this.#kept.values()).filter(kept => this.#leads(kept)).map(({ ride }) => ride);
  }

  /**
   * Tells whether this device moves a car ahead of the word of the one that runs the game.
   *
   * @param kept The car
   * @returns Whether it does
   */
  #leads(kept: TKept): boolean {
    return kept.ride.places[0] === this.#needs.turn.here || kept.foreseen > 0;
  }

  /**
   * Finds how a car really moves by now, which is ahead of where it's shown while another device drives it.
   *
   * @param ride The car
   * @returns How
   */
  #motionOf(ride: TRide): TMotion {
    return this.#kept.get(ride.id)?.ahead?.motion ?? ride.motion;
  }

  /**
   * Has a car stand as the town parked it again.
   *
   * @param id The car's map object
   */
  #forget(id: number): void {
    const { cars } = this.#needs;

    this.#kept.delete(id);
    cars.stand(id, null, true);
    cars.rig(id, null);
  }

  /**
   * Finds the car someone is in, and exactly how it moves by their hand.
   *
   * @param seat Their seat
   * @returns It, or `null` while they're on foot
   */
  core(seat: number): TNullable<TCarCore> {
    const riding = this.riding(seat);

    return riding && { car: riding.ride.id, motion: riding.drives ? this.#motionOf(riding.ride) : null };
  }

  /**
   * Finds which car someone is in.
   *
   * @param seat Their seat, the player's by default
   * @returns It, or `null` while they're on foot
   */
  riding(seat = this.#needs.turn.seat): TNullable<TRiding> {
    for (const { ride } of this.#kept.values()) {
      const place = ride.places.indexOf(seat);

      if (place !== -1) {
        return { ride, place, drives: place === 0 };
      }
    }

    return null;
  }

  /**
   * Finds where someone in a car is, or was a while ago in the one they're in now.
   *
   * @param seat Their seat, the player's by default
   * @param lag How long ago, in milliseconds
   * @returns Where, or `null` while they're on foot
   */
  aboard(seat = this.#needs.turn.seat, lag = 0): TNullable<TAboard> {
    const riding = this.riding(seat);

    if (!riding) {
      return null;
    }

    const { ride: now, place, drives } = riding;
    const then = drives ? null : this.#past.at(lag)?.get(now.id);
    const ride = then ? { ...now, motion: then } : now;
    const { body: { deck, pet }, build: { size } } = vehicleOf(ride);

    return {
      ride,
      place,
      drives,
      ...this.#perch(ride, deck[place - 1] ?? INSIDE),
      pet: this.#perch(ride, pet),
      edge: point => sub(point, fromGround(wayFromCar(ride.motion, size, point))),
    };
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
    return this.#kept.get(car)?.ride.places.filter(isDefined) ?? [];
  }

  /**
   * Finds the car the player can get into where they stand, or the way out of the one they're in.
   *
   * @param feet Where they stand
   * @returns It, or `null`
   */
  nearest(feet: TVec): TNullable<TRideInReach> {
    const riding = this.riding();

    if (riding) {
      const { ride: { id, motion } } = riding;

      return { offer: freeOffer("ride", length(motion.velocity) > SETTINGS.cars.jump.safe ? t("Jump out") : t("Get out")), distance: 0, view: null, car: id };
    }

    const { cars } = this.#needs;
    const { reach } = SETTINGS.cars;
    // One that won't go never hides another right by it that does.
    const car = cars.nearest(feet, reach, sight => this.#offerOf(sight)?.blocked === null) ?? cars.nearest(feet, reach, sight => this.#offerOf(sight) !== null);
    const offer = car && this.#offerOf(car);

    return offer && this.#inReach(car, feet, offer);
  }

  /**
   * Tells what getting into a car comes to for the player.
   *
   * @param car The car
   * @returns It, or `null` with no place left in it
   */
  #offerOf(car: TCarSight): TNullable<TOffer> {
    const { turn: { seat }, may } = this.#needs;
    const ride = this.#rideOf(car);
    const { drive, ride: along } = vehicleOf(ride);
    const wheel = !isDefined(ride.places[0]);

    if (wheel && !may(ride.make)) {
      return freeOffer("ride", drive, "armory");
    }

    if (!takePlace(ride.places, seat, true)) {
      return null;
    }

    const needs = wheel ? lackText(worksOf(ride)) : null;

    return { ...freeOffer("ride", wheel ? drive : along), ...(needs !== null && { blocked: "parts", needs }) };
  }

  /**
   * Finds the car the player can put something into where they stand, of a make someone in the run may drive.
   *
   * @param feet Where they stand
   * @param supply What they have for it
   * @returns It, or `null` with none that's short of it
   */
  taking(feet: TVec, supply: TCarSupply): TNullable<TRideInReach> {
    const { cars, driven } = this.#needs;
    const car = cars.nearest(feet, SETTINGS.cars.reach, sight => driven(sight.car.make) && fitted(worksOf(this.#rideOf(sight)), supply) !== null);

    return car && this.#inReach(car, feet, { ...freeOffer("fit", supplyText(supply)), throws: true });
  }

  /**
   * Tells what can be done about a car near the player.
   *
   * @param car The car
   * @param feet Where they stand
   * @param offer What can be done
   * @returns It, and how far off the car is
   */
  #inReach(car: TCarSight, feet: TVec, offer: TOffer): TRideInReach {
    return { offer, distance: length(fromGround(wayFromCar(car.pose, vehicleOf(car.car).build.size, feet))), view: car.view, car: car.id };
  }

  /**
   * Puts something into a car, whoever's in it by then.
   *
   * @param id The car's map object
   * @param supply What's put in
   * @returns Whether there was room for it
   */
  fit(id: number, supply: TCarSupply): boolean {
    const car = this.#needs.cars.find(id);
    const ride = car && this.#rideOf(car);
    const works = ride && fitted(worksOf(ride), supply);

    if (!ride || !works) {
      return false;
    }

    const { flats, engine, fuel } = works;

    this.#fill(this.#place({ ...ride, fit: { flats, engine } }, ride.motion, ride.rests), fuel);

    return true;
  }

  /**
   * Has a repair station do something for a car: fix it, fill its tank, or build something into it.
   *
   * @param id The car's map object
   * @param pick What it does
   * @returns Whether there's such a car to do it for
   */
  service(id: number, pick: TGaragePick): boolean {
    const { cars } = this.#needs;
    const car = cars.find(id);
    const ride = car && this.#rideOf(car);

    if (!ride) {
      return false;
    }

    const kept = this.#place({ ...ride, kit: worked(ride.kit, pick) }, ride.motion, ride.rests);

    if (pick.kind === "fill") {
      this.#fill(kept, 1);
    }
    else if (pick.kind === "fix") {
      cars.mend(id);
    }

    return true;
  }

  /**
   * Has a car as good as new as it goes, with its tank full, and for nothing.
   *
   * @param id The car's map object
   */
  overhaul(id: number): void {
    const kept = this.#kept.get(id);

    if (kept) {
      this.#needs.cars.mend(id);
      this.#fill(kept, 1);
    }
  }

  /**
   * Has a car's tank hold as much as it was filled to, on its way ahead of where it's shown too.
   *
   * @param kept The car
   * @param fuel How full it is, from 0 to 1
   */
  #fill(kept: TKept, fuel: number): void {
    const { ride, ahead } = kept;

    kept.ride = { ...ride, motion: { ...ride.motion, fuel } };

    if (ahead) {
      kept.ahead = { ...ahead, motion: { ...ahead.motion, fuel } };
    }
  }

  /**
   * Sets off a car's shock hull, if it has one that's charged and there's someone for it to reach.
   *
   * @param id The car's map object
   * @param reaches Whether anyone's that close to it
   * @returns How that hits, or `null` when it doesn't go off
   */
  discharge(id: number, reaches: (radius: number) => boolean): ReturnType<typeof shockOf> {
    const kept = this.#kept.get(id);
    const shock = kept && kept.charging <= 0 ? shockOf(kept.ride.kit) : null;

    if (!kept || !shock || !reaches(shock.radius)) {
      return null;
    }

    kept.charging = shock.every;

    return shock;
  }

  /**
   * Has the player get into a car: at the wheel if no one's there, they may drive it and it would go, or else on it.
   *
   * @param id The car's map object
   * @returns Whether there was a place for them
   */
  board(id: number): boolean {
    const { cars, turn, may } = this.#needs;
    const car = cars.find(id);
    const ride = car && !this.riding() ? this.#rideOf(car) : null;
    const places = ride && takePlace(ride.places, turn.seat, may(ride.make));

    if (!ride || !places || (places[0] === turn.seat && lackText(worksOf(ride)) !== null)) {
      return false;
    }

    // Off the ground the town parked it on, or it would stand in its own way.
    this.#place({ ...ride, places, changes: ride.changes + 1 }, ride.motion, false);

    return true;
  }

  /**
   * Puts the player at the wheel of a car somewhere, which stands there as good as new with its tank full, whatever
   * became of it before.
   *
   * @param id The car's map object
   * @param pose How it stands there
   * @param built What comes built into it where nothing was before, by its ranks
   * @returns Whether there's such a car
   */
  lineUp(id: number, pose: TCarPose, built: TCarKit["tunes"] = {}): boolean {
    const { cars, turn: { seat } } = this.#needs;

    this.vacate(seat);

    const car = cars.find(id);

    if (!car) {
      return false;
    }

    const { places, changes, kit, ...ride } = this.#rideOf(car);

    cars.renew(id);

    const kept = this.#place({ ...ride, kit: { ...kit, tunes: { ...built, ...kit.tunes } }, places: places.map((_, place) => (place === 0 ? seat : null)), fit: { flats: 0, engine: true }, changes: changes + 1, asked: NOTHING }, { ...pose, velocity: ZERO, spin: 0, fuel: 1 }, false);

    kept.ahead = null;

    return true;
  }

  /**
   * Has the player get out of the car they're in, by a door with room to stand, or jump off it while it goes.
   *
   * @returns Where they get to, or `null` when they're in none, or there's no room round it
   */
  leave(): TNullable<TWayOut> {
    const { seat } = this.#needs.turn;
    const ride = this.riding(seat)?.ride;
    const at = ride && this.#wayOut(ride);

    if (!ride || !at) {
      return null;
    }

    return { at, going: fromGround(ride.motion.velocity), left: this.#vacate(ride, seat) };
  }

  /**
   * Finds where there's room to stand beside the car someone is in.
   *
   * @param seat Their seat, the player's by default
   * @returns Where, or `null` when they're in none, or there's no room round it
   */
  beside(seat = this.#needs.turn.seat): TNullable<TVec> {
    const riding = this.riding(seat);

    return riding && this.#wayOut(riding.ride);
  }

  /**
   * Takes everyone out of a car that blew up, which goes nowhere anymore.
   *
   * @param id The car's map object
   * @returns The seats of those who were in it, and how each got out of it: beside it, or with no room there, in it
   */
  wreck(id: number): (TWayOut & { readonly seat: number })[] {
    const kept = this.#kept.get(id);

    if (!kept) {
      return [];
    }

    const { ride } = kept;
    const changes = ride.changes + 1;
    const at = this.#wayOut(ride) ?? ride.motion.at;
    const thrown = this.riders(id).map(seat => ({ seat, at, going: ZERO, left: { car: id, changes } }));

    kept.ahead = null;
    this.#place({ ...ride, places: ride.places.map(() => null), changes, asked: NOTHING }, ride.motion, true);

    return thrown;
  }

  /**
   * Takes someone out of whatever car they're in, wherever that leaves them, such as when they go from the run.
   *
   * @param seat Their seat
   */
  vacate(seat: number): void {
    const riding = this.riding(seat);

    if (riding) {
      this.#vacate(riding.ride, seat);
    }
  }

  /**
   * Has word that someone got out of a car hold on this device too, unless they're in one since: back in that one, or
   * in another.
   *
   * @param seat Their seat
   * @param left The car, and when
   * @returns Whether they're on foot now
   */
  letOut(seat: number, left: TLeft): boolean {
    const ride = this.riding(seat)?.ride;

    if (ride && (ride.id !== left.car || ride.changes > left.changes)) {
      return false;
    }

    this.vacate(seat);

    return true;
  }

  /**
   * Has the player drive the car they're at the wheel of.
   *
   * @param asked What they ask of it
   * @param seconds How long, by their own clock
   */
  drive(asked: TDriverAsks, seconds: number): void {
    const riding = this.riding();
    const kept = riding?.drives ? this.#kept.get(riding.ride.id) : null;

    if (kept) {
      this.#step(kept, asked, seconds);
    }
  }

  /**
   * Lets the cars no one drives anymore roll to a stop, on the device that runs the game, shows those driven from other
   * devices, and remembers where every car is. A device that follows another's game only does so for those someone here
   * ran into.
   *
   * @param seconds The frame time
   * @param own The frame time by the players' own clocks
   */
  update(seconds: number, own = seconds): void {
    const { turn } = this.#needs;

    if (turn.follows) {
      this.#foresee(seconds);

      return;
    }

    for (const kept of this.#kept.values()) {
      // Another device ran the game till now, and had it come to rest, unless it was run into here since.
      if (kept.due && kept.foreseen === 0) {
        this.#follow(kept, kept.due, NOTHING, true, Infinity);
      }

      kept.due = null;
      kept.foreseen = 0;

      const { ride: { places: [driver], rests }, ahead } = kept;

      kept.charging = Math.max(0, kept.charging - seconds);

      if (!rests && !isDefined(driver)) {
        this.#roll(kept, seconds);
      }
      else if (ahead) {
        const { motion, by } = ahead;
        const behind = Math.max(0, Math.min(BEHIND.most, fade(by - own, BEHIND.even, BEHIND.settles, own)));

        kept.ahead = { motion, by: behind };
        this.#place(kept.ride, shifted(motion, partOf({ at: fromGround(motion.velocity), heading: motion.spin }, -behind)), false);
      }
    }

    const { going } = this;

    if (going.length === 0) {
      this.#past.forget();
    }
    else if (turn.lags.some(lag => lag > 0)) {
      this.#past.remember(new Map(going.map(({ id, motion }) => [id, motion])));
    }
  }

  /**
   * Has a car no one drives go on by itself, which is the doing of whoever last had it going.
   *
   * @param kept The car
   * @param seconds The frame time
   */
  #roll(kept: TKept, seconds: number): void {
    const { turn, cars } = this.#needs;

    // Nothing's left to go on of a wreck that fell apart on its way.
    if (cars.find(kept.ride.id)?.gone) {
      this.#place(kept.ride, kept.ride.motion, true);

      return;
    }

    turn.as(kept.drove ?? turn.seat, () => this.#step(kept, kept.braked ? null : NOTHING, seconds));
  }

  /**
   * Has the cars someone here ran into go on by themselves, ahead of the word of the one that runs the game.
   *
   * @param seconds The frame time
   */
  #foresee(seconds: number): void {
    for (const kept of this.#kept.values()) {
      if (kept.foreseen > 0 && !kept.ride.rests) {
        this.#roll(kept, seconds);
      }
      else {
        kept.foreseen = Math.max(0, kept.foreseen - seconds);
      }
    }
  }

  /**
   * Has the cars that others drive go as they were told of, on a device that follows another's game. The one its own
   * player drives goes ahead of that, and so do those they ran into.
   *
   * @param told The cars on the go, by what's shown by now
   * @param seconds The frame time
   */
  follow(told: readonly TRideLook[], seconds: number): void {
    for (const kept of this.#kept.values()) {
      const { ride: { id }, due } = kept;
      const look = told.find(car => car.id === id);

      if (this.#leads(kept)) {
        kept.led = true;
      }
      else if (look) {
        this.#follow(kept, look.motion, look.asked, false, seconds);
      }
      else if (due) {
        this.#follow(kept, due, NOTHING, true, seconds);
      }
    }
  }

  /**
   * Puts a car that goes ahead of the word of whoever runs the game where it should be by that. One on the go takes up
   * its ground there as it goes on, the same frame.
   *
   * @param id The car's map object
   * @param motion How it moves
   */
  lead(id: number, motion: TMotion): void {
    const kept = this.#kept.get(id);

    if (kept?.ride.rests) {
      this.#place(kept.ride, motion, hasStopped(motion));
    }
    else if (kept) {
      kept.ride = { ...kept.ride, motion };
    }
  }

  /**
   * Moves a car another device drives to where that has it. One that was driven here was ahead of that, and gets there
   * a little each frame.
   *
   * @param kept The car
   * @param to How it moves there, or where it came to rest
   * @param asked What's asked of it
   * @param rests Whether it came to rest there
   * @param seconds The frame time
   */
  #follow(kept: TKept, to: TAtRest | TMotion, asked: TDriverAsks, rests: boolean, seconds: number): void {
    const { ride, led, parted } = kept;
    const off = led ? offBy(to, ride.motion) : parted;
    const by = off && partOf(off, Math.exp(-PARTED.ease * seconds));
    const motion = { velocity: ZERO, spin: 0, ...to };
    const apart = by !== null && length(by.at) > PARTED.close;

    kept.led = false;
    kept.parted = apart ? by : null;
    this.#place({ ...ride, asked }, apart ? shifted(motion, by) : motion, rests && !apart);

    if (rests && !apart) {
      kept.due = null;

      // It was run into here alone, so nothing ever became of it.
      if (!kept.told) {
        this.#forget(ride.id);
      }
    }
  }

  /**
   * Forgets what a car ran into a while ago, which it doesn't leave be any longer, as the time its driver took passes.
   *
   * @param kept The car
   * @param seconds How much passed
   */
  #settle(kept: TKept, seconds: number): void {
    const { met } = kept;

    for (const [what, left] of met) {
      if (left > seconds) {
        met.set(what, left - seconds);
      }
      else {
        met.delete(what);
      }
    }
  }

  /**
   * Takes a car on for a while.
   *
   * @param kept The car
   * @param asked What's asked of it, or `null` for one left standing with its brakes on
   * @param seconds How long
   */
  #step(kept: TKept, asked: TNullable<TDriverAsks>, seconds: number): void {
    const { street, walkers, ranInto, cars, crashed, turn } = this.#needs;

    if (seconds <= 0) {
      return;
    }

    this.#settle(kept, seconds);
    kept.shoved = Math.max(0, kept.shoved - seconds);

    const { ride: { id, places: [driver] }, met, ahead } = kept;
    const ride = { ...kept.ride, asked: asked ?? BRAKED };
    const build = buildOf(ride);
    const share = ramShare(ride.kit);
    const { crash: { wear }, felt, runOver: { again, fells, wear: each } } = SETTINGS.cars;
    const { hold, around } = street();

    const road: TRoad = {
      hold,
      around: (area) => {
        const others = this.#others(id, area);
        const { blocks, gives } = around(area, [id, ...others.map(other => other.id)]);

        return { blocks, gives: gives.filter(({ what }) => !met.has(what)), cars: others };
      },
    };

    const { motion: driven, knock, rammed, shoved } = driveCar(this.#motionOf(ride), asked, build, road, seconds);
    const { motion, struck } = runOver(driven, build, walkers(driven.at, build.size.length / 2), ({ who }) => !met.has(who), seconds);

    if (!turn.follows && isDefined(driver) && !turn.mine) {
      kept.ride = ride;
      kept.ahead = { motion, by: (ahead?.by ?? BEHIND.even) + seconds };
    }
    else {
      this.#place(ride, motion, !isDefined(driver) && kept.shoved === 0 && hasStopped(motion));
    }

    shoved.forEach(one => this.#shove(ride, one));

    if (knock && crashWear(knock.speed) > 0) {
      cars.knock(id, crashWear(knock.speed) * share);
      crashed(id, knock);
    }

    for (const { thing, at, sent, lost } of rammed) {
      // Till word comes that it gave, what breaks rather than flies would be run into over and over.
      if (turn.follows) {
        met.set(thing.what, UNHEARD);
      }

      thing.give(sent, id);

      if (lost > felt) {
        cars.knock(id, lost * wear * share);
        crashed(id, { at, speed: lost });
      }
    }

    for (const { body: { who, mass }, speed, way } of struck) {
      met.set(who, again);
      cars.knock(id, mass * Math.min(1, speed / fells) * each * share);
      ranInto(who, { harm: build.heft * (speed / fells) ** 2, way, speed });
    }
  }

  /**
   * Lists the other cars in some ground, for one to run into, each where it really is by now.
   *
   * @param id The one car's map object
   * @param area The ground
   * @returns The others
   */
  #others(id: number, area: TBox): TOtherCar[] {
    return this.#needs.cars.around(area).filter(car => car.id !== id).map((car) => {
      const ride = this.#rideOf(car);

      return { id: car.id, motion: this.#motionOf(ride), build: buildOf(ride) };
    });
  }

  /**
   * Has a car that another ran into go off as that sent it, and both wear for it. Whatever it runs into on its way is the
   * doing of whoever's turn it is, unless someone's at its wheel. A device that follows another's game foresees that, but
   * for one someone else drives.
   *
   * @param by The one that ran into it
   * @param how How the two met, and how it goes off
   */
  #shove(by: TRide, how: TShoved): void {
    const { cars, turn, crashed } = this.#needs;
    const { car, motion, knock, knock: { speed }, theirs } = how;
    const { ram: { heard } } = SETTINGS.cars;
    const sight = cars.find(car);
    const ride = sight && this.#rideOf(sight);

    if (speed > heard) {
      crashed(by.id, knock);
    }

    if (!ride) {
      return;
    }

    cars.knock(by.id, ramWear(speed, 1 - theirs, by, ride));
    cars.knock(car, ramWear(speed, theirs, ride, by));

    const { places: [driver], rests, motion: { at, heading, fuel } } = ride;
    const { velocity, spin } = motion;

    // A wreck that fell apart by it goes nowhere.
    if ((turn.follows && isDefined(driver)) || cars.find(car)?.gone) {
      return;
    }

    const kept = this.#place(ride, { ...ride.motion, velocity, spin }, false);

    kept.shoved = SHOVED;

    if (kept.ahead) {
      kept.ahead = { ...kept.ahead, motion };
    }

    if (!isDefined(driver)) {
      kept.drove = turn.seat;
    }

    if (turn.follows) {
      kept.foreseen = FORESEEN;

      // Should nothing have become of it where the game is run, it goes back to where it stood.
      if (rests) {
        kept.due ??= { at, heading, fuel };
      }
    }
  }

  /**
   * Finds where there's room to get out of a car.
   *
   * @param ride The car
   * @returns The nearest spot to its driver's door someone can stand at and walk to from it, or `null` with none
   */
  #wayOut(ride: TRide): TNullable<TVec> {
    const { motion } = ride;
    const { fits, open } = this.#needs;
    const way = waysOut(motion, vehicleOf(ride).build.size).find(({ from, to }) => fits(boxAround(to, SETTINGS.player.radius)) && open(from, to));

    return way?.to ?? null;
  }

  /**
   * Has someone out of a car. With no one at the wheel, it rolls on by itself, or rests where it stands.
   *
   * @param ride The car
   * @param seat Their seat
   * @returns What tells their getting out of it from any other time
   */
  #vacate(ride: TRide, seat: number): TLeft {
    const drove = ride.places[0] === seat;
    const changes = ride.changes + 1;
    const places = leavePlace(ride.places, seat);
    const kept = this.#place({ ...ride, places, changes, asked: drove ? NOTHING : ride.asked }, ride.motion, !isDefined(places[0]) && hasStopped(ride.motion));

    if (drove) {
      kept.drove = seat;
      kept.ahead = null;
    }

    return { car: ride.id, changes };
  }

  /**
   * Puts a car somewhere, and has it stand there.
   *
   * @param ride The car
   * @param motion How it moves
   * @param rests Whether it's at rest
   * @returns What's kept of it
   */
  #place(ride: TRide, motion: TMotion, rests: boolean): TKept {
    const placed = { ...ride, motion: rests ? { ...motion, velocity: ZERO, spin: 0 } : motion, rests };
    const kept = this.#kept.get(ride.id) ?? { ride: placed, met: new Map(), drove: null, braked: true, shoved: 0, ahead: null, due: null, led: false, foreseen: 0, told: !this.#needs.turn.follows, parted: null, charging: 0 };

    kept.ride = placed;
    // Whoever's at its wheel lets the brakes off, and it rolls on without them once they've jumped out, till it stands.
    kept.braked = isDefined(ride.places[0]) ? false : rests || kept.braked;
    // From then on, it goes by whoever's at the wheel.
    kept.foreseen = isDefined(ride.places[0]) ? 0 : kept.foreseen;
    this.#kept.set(ride.id, kept);
    this.#needs.cars.stand(ride.id, motion, rests);
    this.#needs.cars.rig(ride.id, { gutted: !ride.fit.engine, braced: wearShare(ride.kit) });

    return kept;
  }

  /**
   * Finds what's known of a car as something to get into, which for one no one has yet is that it stands still.
   *
   * @param car The car
   * @returns It
   */
  #rideOf(car: TCarSight): TRide {
    const { id, pose: { at, heading }, car: { make, armored }, works: { flats, engine, fuel } } = car;

    return this.#kept.get(id)?.ride ?? {
      id,
      make,
      armored,
      places: placesOf(vehicleOf(car.car).body),
      fit: { flats, engine },
      kit: PLAIN_KIT,
      changes: 0,
      motion: { at, heading, velocity: ZERO, spin: 0, fuel },
      rests: true,
      asked: NOTHING,
    };
  }
}

