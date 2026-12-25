import type { TVehicleId } from "../src/content/vehicles";
import type { TCarPose, TDriverAsks, TKnock, TRoad } from "../src/core/driving";
import type { TBox, TVec } from "../src/core/vec";
import type { TDrivingNeeds, TRide } from "../src/systems/driving";

import { Actor } from "excalibur";
import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { carGround, wayFromCar } from "../src/core/driving";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../src/core/ride";
import { Turn } from "../src/core/turn";
import { boxAround, boxesOverlap, inBox, length } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { Driving } from "../src/systems/driving";



const RIGHT: TDriverAsks = { move: { x: 1, y: 0 }, handbrake: false };
const BESIDE: TVec = { x: 400, y: 325 };

/**
 * A garage of a few cars, the rest of a game stood in for, and the driving that goes with it.
 */
interface TGarage {
  readonly driving: Driving;
  readonly turn: Turn;
  /** How each car was last stood, and whether it came to rest */
  readonly stood: Map<number, { pose: TCarPose | null; rests: boolean }>;
  readonly knocks: { car: number; amount: number }[];
  readonly crashes: { car: number; knock: TKnock }[];
}

/**
 * Parks a pickup (7) at 400, 300 and a sports car (8) a long way off, both lying across.
 *
 * @param walls What's in the way of cars and of whoever gets out
 * @param may Who may drive what
 * @returns The garage
 */
function garage(walls: readonly TBox[] = [], may: (seat: number, make: TVehicleId) => boolean = () => true): TGarage {
  const turn = new Turn();
  const home: ReadonlyMap<number, { make: TVehicleId; pose: TCarPose }> = new Map([[7, { make: "pickup", pose: { at: { x: 400, y: 300 }, heading: 0 } }], [8, { make: "sports", pose: { at: { x: 2000, y: 300 }, heading: 0 } }]]);
  const stood: TGarage["stood"] = new Map();
  const knocks: TGarage["knocks"] = [];
  const crashes: TGarage["crashes"] = [];
  const cars: TDrivingNeeds["cars"] = {
    find: (id) => {
      const car = home.get(id);

      return car ? { id, car: { ...car, armored: false } as never, health: 40, most: 48, pose: stood.get(id)?.pose ?? car.pose, depth: 0, view: new Actor() } : null;
    },
    nearest: (at, reach) => [...home.keys()].map(id => cars.find(id)!).find(({ pose, car: { make } }) => length(wayFromCar(pose, VEHICLES[make].build.size, at)) <= reach) ?? null,
    stand: (id, pose, rests) => {
      stood.set(id, { pose, rests });
    },
    knock: (car, amount) => {
      knocks.push({ car, amount });
    },
  };
  const road: TRoad = { hold: 1, around: area => ({ blocks: walls.filter(wall => boxesOverlap(wall, area)), gives: [] }) };
  const driving = new Driving({
    cars,
    turn,
    road: () => road,
    walkers: () => [],
    fits: ground => !walls.some(wall => boxesOverlap(wall, ground)),
    open: () => true,
    may: make => may(turn.seat, make),
    crashed: (car, knock) => {
      crashes.push({ car, knock });
    },
    ranOver: () => {},
  });

  return { driving, turn, stood, knocks, crashes };
}

/**
 * Drives for a while.
 *
 * @param driving The driving
 * @param asked What the driver asks
 * @param seconds How long
 */
function hold(driving: Driving, asked: TDriverAsks, seconds: number): void {
  for (let frame = 0; frame < seconds * 60; frame++) {
    driving.drive(asked, 1 / 60);
    driving.update(1 / 60);
  }
}

/**
 * Finds a car someone has got into.
 *
 * @param driving The driving
 * @param seat Whoever's in it
 * @returns It
 */
function rideOf(driving: Driving, seat = 0): TRide {
  return driving.aboard(seat)!.ride;
}

describe("the places in a car", () => {
  it("has whoever comes first and may drive at the wheel, and the rest ride along", () => {
    const { body } = VEHICLES.pickup;
    const first = takePlace(placesOf(body), 2, true)!;
    const second = takePlace(first, 0, true)!;

    expect(first).toEqual([2, null, null, null]);
    expect(second).toEqual([2, 0, null, null]);
    expect(leavePlace(second, 2)).toEqual([null, 0, null, null]);
    expect(takePlace(second, 0, true)).toBeNull();
  });

  it("leaves the wheel to someone who may drive, and turns away whoever there's no place for", () => {
    const { body } = VEHICLES.sports;
    const driven = takePlace(placesOf(body), 0, true)!;
    const ridden = takePlace(driven, 1, false)!;

    expect(ridden).toEqual([0, 1]);
    expect(takePlace(ridden, 2, true)).toBeNull();
    expect(takePlace(leavePlace(ridden, 0), 2, true)).toEqual([2, 1]);
  });

  it("takes no one along who can't drive it while no one does", () => {
    const empty = placesOf(VEHICLES.pickup.body);

    expect(takePlace(empty, 1, false)).toBeNull();
    expect(takePlace([null, 0, null, null], 1, false)).toBeNull();
  });

  it("tells a car that rolls or spins from one that stands", () => {
    const still = { at: BESIDE, heading: 0, velocity: { x: 0, y: 0 }, spin: 0 };

    expect(hasStopped(still)).toBe(true);
    expect(hasStopped({ ...still, velocity: { x: 40, y: 0 } })).toBe(false);
    expect(hasStopped({ ...still, spin: -1 })).toBe(false);
  });
});

describe("getting out of a car", () => {
  it.each(VEHICLE_IDS)("is to spots clear of a %s, whichever way it points, reached from its edge", (id) => {
    const { size } = VEHICLES[id].build;

    for (let way = 0; way < 24; way++) {
      const pose = { at: { x: 500, y: 500 }, heading: (way / 24) * Math.PI * 2 };
      const ground = carGround(pose, size);

      for (const { from, to } of waysOut(pose, size)) {
        expect(ground.some(box => boxesOverlap(box, boxAround(to, SETTINGS.player.radius))), `${way}`).toBe(false);
        expect(ground.some(box => inBox(from, box)), `${way}`).toBe(false);
      }
    }
  });
});

describe("driving", () => {
  it("offers the car in reach, has the player drive it, and lets them out beside it", () => {
    const { driving, stood } = garage();

    expect(driving.nearest({ x: 400, y: 380 })).toBeNull();
    expect(driving.nearest(BESIDE)).toMatchObject({ car: 7, offer: { action: "ride" } });
    expect(driving.board(7)).toBe(true);
    expect(driving.board(8)).toBe(false);
    expect(driving.aboard()).toMatchObject({ drives: true, at: { x: 400, y: 300 } });

    hold(driving, RIGHT, 1);

    const { motion } = rideOf(driving);

    expect(motion.at.x).toBeGreaterThan(480);
    expect(stood.get(7)).toMatchObject({ pose: { at: motion.at }, rests: false });
    expect(driving.nearest(motion.at)).toMatchObject({ distance: 0, car: 7 });

    const out = driving.leave()!;

    expect(out.going.x).toBeCloseTo(motion.velocity.x);
    expect(carGround(motion, VEHICLES.pickup.build.size).some(box => inBox(out.at, box))).toBe(false);
    expect(driving.aboard()).toBeNull();
    expect(driving.leave()).toBeNull();
  });

  it("rolls on once its driver jumps out, then comes to rest for good", () => {
    const { driving, stood } = garage();

    driving.board(7);
    hold(driving, RIGHT, 1);
    driving.leave();

    const from = driving.going[0]!.motion.at.x;

    hold(driving, RIGHT, 0.5);
    expect(driving.going[0]!.motion.at.x).toBeGreaterThan(from + 20);

    hold(driving, RIGHT, 12);
    expect(driving.going).toEqual([]);
    expect(stood.get(7)?.rests).toBe(true);
  });

  it("only has those who may at the wheel, with the others riding along wherever the car goes", () => {
    const { driving, turn } = garage([], seat => seat === 0);

    turn.as(1, () => {
      expect(driving.nearest(BESIDE)).toBeNull();
      expect(driving.board(7)).toBe(false);
    });

    driving.board(7);
    turn.as(1, () => {
      expect(driving.board(7)).toBe(true);
    });
    expect(driving.riders(7)).toEqual([0, 1]);

    const [driver, rider] = [driving.aboard(0)!, driving.aboard(1)!];

    expect(rider.drives).toBe(false);
    // On the bed, and in front of the car it's on.
    expect(rider.at.y).toBeLessThan(driver.at.y);
    expect(rider.depth).toBeGreaterThan(0);

    // Nothing they ask moves it.
    turn.as(1, () => {
      driving.drive(RIGHT, 1);
    });
    expect(rideOf(driving, 1).motion.at.x).toBe(400);

    const before = driving.aboard(1)!.at.x;

    hold(driving, RIGHT, 1);
    expect(driving.aboard(1)!.at.x - before).toBeCloseTo(rideOf(driving).motion.at.x - 400);

    driving.vacate(1);
    expect(driving.riders(7)).toEqual([0]);
  });

  it("wears a car by how hard it runs into things, and not at all for a nudge", () => {
    const wall = { left: 760, top: 0, right: 800, bottom: 600 };
    const { driving, knocks, crashes } = garage([wall]);

    driving.board(7);
    hold(driving, RIGHT, 3);

    expect(crashes.length).toBeGreaterThan(0);
    expect(knocks).toHaveLength(crashes.length);
    expect(knocks[0]!.amount).toBeGreaterThan(0);
    expect(rideOf(driving).motion.at.x).toBeLessThan(wall.left);

    const { length: before } = knocks;

    // Leaning on it from right against it does nothing.
    hold(driving, RIGHT, 1);
    expect(knocks).toHaveLength(before);
  });

  it("lets no one out where there's no room", () => {
    const shut = garage([{ left: 0, top: 0, right: 900, bottom: 268 }, { left: 0, top: 332, right: 900, bottom: 600 }, { left: 0, top: 0, right: 330, bottom: 600 }, { left: 470, top: 0, right: 900, bottom: 600 }]).driving;

    shut.board(7);
    expect(shut.leave()).toBeNull();
    expect(shut.aboard()).not.toBeNull();

    // But for one that blows up.
    expect(shut.wreck(7)).toEqual([{ seat: 0, at: { x: 400, y: 300 } }]);
    expect(shut.aboard()).toBeNull();
    expect(shut.wreck(8)).toEqual([]);
  });

  it("is told to whoever joins, who sees the same cars with the same people in them", () => {
    const here = garage();
    const there = garage();

    here.driving.board(7);
    hold(here.driving, RIGHT, 0.5);
    here.turn.as(1, () => {
      here.driving.board(8);
      here.driving.leave();
    });

    for (const [id, what, when] of here.driving.ledger.list()) {
      expect(there.driving.ledger.put(id, what, when)).toBe(true);
    }

    expect(there.driving.riders(7)).toEqual([0]);
    expect(rideOf(there.driving).motion).toEqual(rideOf(here.driving).motion);
    expect(there.driving.riders(8)).toEqual([]);
    expect(there.driving.going).toHaveLength(1);

    there.driving.ledger.drop("7");
    expect(there.driving.aboard()).toBeNull();
    expect(there.stood.get(7)).toEqual({ pose: null, rests: true });
  });
});
