import type { TNullable } from "@eoussama/core";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Fx } from "../fx/fx";
import type { TRide } from "./driving";
import type { Synth, TEngineRun } from "./synth";

import { isDefined } from "@eoussama/core";

import { vehicleOf } from "../content/vehicles";
import { handling, onCar, slideOf } from "../core/driving";
import { revsAt } from "../core/gears";
import { fromGround, UPRIGHT } from "../core/slant";
import { distance, dot, length, wayOf } from "../core/vec";
import { buildOf } from "./driving";



/**
 * What cars on the go are shown and heard with.
 */
export interface TWheelStage {
  readonly fx: Fx;
  /** The synthesized voices, or `null` while nothing can be heard */
  readonly synth: () => TNullable<Synth>;
  /** How loud something somewhere in the world is where the player stands, from 0 to 1, by how far it carries */
  readonly heard: (at: TVec, reach: number) => number;
  readonly random: TRandom;
}

/**
 * The cars on the go, which one the player is in, and whether the streets are wet.
 */
export interface TTraffic {
  readonly cars: readonly TRide[];
  readonly own: TNullable<number>;
  readonly wet: boolean;
}

/**
 * How far off a car is heard, in world units.
 */
const HEARD = 620;

/**
 * Where a car's back wheels are, as shares of half its length and width.
 */
const REAR = { x: -0.62, y: 0.78 } as const;

/**
 * How fast tires slide sideways, over the ground in world units a second, before they leave marks and squeal, and
 * how much faster still till they do it at their most.
 */
const SKID = { from: 62, over: 210 } as const;

/**
 * How hard they skid with the handbrake on, or braking hard, from 0 to 1, how fast a car goes for either, and how far
 * down the brakes are for it.
 */
const LOCKED = { handbrake: 0.6, brakes: 0.42, from: 90, pushed: 0.6 } as const;

/**
 * How far a wheel rolls between two marks, in world units.
 */
const TREAD = 7;

/**
 * How often a wheel throws up dust as it skids, or spray on a wet street, a second, and how fast a car goes, as a
 * share of its top speed, for its wheels to spray without skidding.
 */
const THROWN = { dust: 26, spray: 22, from: 0.35 } as const;

/**
 * Seconds between two puffs of exhaust, idling and pulling away.
 */
const PUFFS = { idle: 0.55, pulling: 0.13 } as const;

/**
 * How loud an engine is with nothing asked of it, as a share of how loud it is pulling.
 */
const COASTING = 0.62;

/**
 * What a car on the go was at when last seen: the gear it was in, where each back wheel last left a mark, and the
 * seconds until its next puff of exhaust.
 */
interface TRolling {
  gear: number;
  treads: TNullable<readonly TVec[]>;
  puff: number;
}

/**
 * What cars on the go look and sound like: their engines, the marks and dust of their tires, and their exhaust. Every
 * device works it out by the cars it shows, so none has to be told.
 */
export class Wheels {
  readonly #stage: TWheelStage;
  readonly #rolling = new Map<number, TRolling>();

  /**
   * Starts with no car going.
   *
   * @param stage What they're shown and heard with
   */
  constructor(stage: TWheelStage) {
    this.#stage = stage;
  }

  /**
   * Shows the cars on the go for a frame, and has them heard: the player's own, and the loudest of the others.
   *
   * @param traffic The cars
   * @param seconds The frame time, none while the world stands still
   */
  update(traffic: TTraffic, seconds: number): void {
    const { heard, synth } = this.#stage;
    const going = new Set(traffic.cars.map(({ id }) => id));
    let own: TNullable<TEngineRun> = null;
    let near: TNullable<TEngineRun> = null;
    let squeal = 0;

    for (const id of this.#rolling.keys()) {
      if (!going.has(id)) {
        this.#rolling.delete(id);
      }
    }

    for (const car of traffic.cars) {
      const loud = car.id === traffic.own ? 1 : heard(car.motion.at, HEARD);

      if (loud <= 0) {
        continue;
      }

      const { asked, motion: { heading, velocity } } = car;
      const speed = dot(velocity, wayOf(heading));
      const { gas } = handling(asked, heading, speed);
      const { rolling, revs } = this.#rev(car);
      const skid = this.#skid(car, gas * Math.sign(speed));

      if (seconds > 0) {
        this.#mark(car, rolling, skid);
        this.#throwUp(car, skid, traffic.wet, seconds);
        this.#smoke(car, rolling, gas !== 0, seconds);
      }

      squeal = Math.max(squeal, skid * loud * (traffic.wet ? 0.4 : 1));

      // One no one drives anymore rolls on in silence.
      if (isDefined(car.places[0])) {
        const engine = { loud: loud * (COASTING + (1 - COASTING) * Math.abs(gas)), power: revs, note: vehicleOf(car).note };

        if (car.id === traffic.own) {
          own = engine;
        }
        else if (!near || engine.loud > near.loud) {
          near = engine;
        }
      }
    }

    synth()?.engine("own", own);
    synth()?.engine("near", near);
    synth()?.squeal(seconds > 0 ? squeal : 0);
  }

  /**
   * Forgets every car, for a fresh run.
   */
  reset(): void {
    this.#rolling.clear();
  }

  /**
   * Works out how a car's engine runs, changing gear as it goes.
   *
   * @param car The car
   * @returns What it's at, and how fast its engine turns over
   */
  #rev(car: TRide): { readonly rolling: TRolling; readonly revs: number } {
    const { id, motion: { velocity } } = car;
    const rolling = this.#rolling.get(id) ?? { gear: 0, treads: null, puff: 0 };
    const { gear, revs } = revsAt(length(velocity) / buildOf(car).top, rolling.gear);

    rolling.gear = gear;
    this.#rolling.set(id, rolling);

    return { rolling, revs };
  }

  /**
   * Works out how hard a car's tires skid: as they slide, and with its wheels held as it goes.
   *
   * @param car The car
   * @param pushed How hard its engine pushes it on, or less than 0 for against the way it goes
   * @returns How hard, from 0 to 1
   */
  #skid(car: TRide, pushed: number): number {
    const { motion, asked } = car;
    const sideways = Math.min(1, Math.max(0, slideOf(motion) - SKID.from) / SKID.over);

    if (length(motion.velocity) < LOCKED.from) {
      return sideways;
    }

    return Math.max(sideways, asked.handbrake ? LOCKED.handbrake : 0, pushed < -LOCKED.pushed ? LOCKED.brakes : 0);
  }

  /**
   * Leaves the marks of a car's back tires on the street as they skid.
   *
   * @param car The car
   * @param rolling What it's at
   * @param skid How hard they skid
   */
  #mark(car: TRide, rolling: TRolling, skid: number): void {
    if (skid <= 0) {
      rolling.treads = null;

      return;
    }

    const now = this.#wheelsOf(car);
    const { treads } = rolling;

    if (!treads) {
      rolling.treads = now;
    }
    else if (now.some((spot, wheel) => distance(spot, treads[wheel] ?? spot) >= TREAD)) {
      now.forEach((spot, wheel) => this.#stage.fx.tread(treads[wheel] ?? spot, spot, skid));
      rolling.treads = now;
    }
  }

  /**
   * Throws up dust from under a car's back tires as they skid, or on a wet street, spray at any speed.
   *
   * @param car The car
   * @param skid How hard they skid
   * @param wet Whether the streets are wet
   * @param seconds The frame time
   */
  #throwUp(car: TRide, skid: number, wet: boolean, seconds: number): void {
    const { fx, random } = this.#stage;
    const { motion: { velocity } } = car;
    const fast = Math.max(0, length(velocity) / buildOf(car).top - THROWN.from);
    const share = wet ? Math.max(skid, fast) : skid;

    if (share <= 0) {
      return;
    }

    const back = fromGround(velocity);

    for (const spot of this.#wheelsOf(car)) {
      if (random() < share * (wet ? THROWN.spray : THROWN.dust) * seconds) {
        fx.kickedUp(spot, Math.atan2(-back.y, -back.x), wet);
      }
    }
  }

  /**
   * Puffs a car's exhaust, thicker as it pulls away.
   *
   * @param car The car
   * @param rolling What it's at
   * @param pulls Whether its driver steps on it
   * @param seconds The frame time
   */
  #smoke(car: TRide, rolling: TRolling, pulls: boolean, seconds: number): void {
    const { motion, places: [driver] } = car;

    if (!isDefined(driver)) {
      return;
    }

    rolling.puff -= seconds;

    if (rolling.puff <= 0) {
      const { exhaust } = vehicleOf(car).body;
      const { x, y } = onCar(motion, exhaust);
      const back = fromGround(wayOf(motion.heading + Math.PI));

      rolling.puff = pulls && rolling.gear === 0 ? PUFFS.pulling : PUFFS.idle;
      this.#stage.fx.exhaust({ x, y: y - exhaust.up * UPRIGHT }, Math.atan2(back.y, back.x));
    }
  }

  /**
   * Finds where a car's back wheels stand.
   *
   * @param car The car
   * @returns The left one, then the right one
   */
  #wheelsOf(car: TRide): TVec[] {
    const { motion } = car;
    const { length: long, width } = vehicleOf(car).build.size;

    return [-1, 1].map(side => onCar(motion, { x: REAR.x * long / 2, y: side * REAR.y * width / 2 }));
  }
}
