import type { TVehicleId } from "../src/content/vehicles";
import type { TCarWorks } from "../src/core/car-parts";
import type { TCarPose, TDriverAsks, TGiving, TKnock } from "../src/core/driving";
import type { TBox, TVec } from "../src/core/vec";
import type { TCarRig } from "../src/systems/cars";
import type { TDrivingNeeds, TInTheWay, TRide, TRunDown } from "../src/systems/driving";
import type { TStreet } from "../src/systems/road";

import { Actor } from "excalibur";
import { describe, expect, it, vi } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { WHOLE_WORKS } from "../src/core/car-parts";
import { carGround, wayFromCar } from "../src/core/driving";
import { hasStopped, leavePlace, placesOf, takePlace, waysOut } from "../src/core/ride";
import { Turn } from "../src/core/turn";
import { boxAround, boxAroundAll, boxesOverlap, inBox, length } from "../src/core/vec";
import { LedgerKeeper, LedgerTeller } from "../src/net/ledger";
import { SETTINGS } from "../src/settings";
import { Driving } from "../src/systems/driving";



const RIGHT: TDriverAsks = { move: { x: 1, y: 0 }, keys: false, handbrake: false };
const BESIDE: TVec = { x: 400, y: 325 };

/**
 * A garage of a few cars, the rest of a game stood in for, and the driving that goes with it.
 */
interface TGarage {
  readonly driving: Driving;
  readonly turn: Turn;
  /** How each car was last stood, and whether it came to rest */
  readonly stood: Map<number, { pose: TCarPose | null; rests: boolean }>;
  /** What was last said to be done to each car, and the ones made as good as new */
  readonly rigs: Map<number, TCarRig | null>;
  readonly mended: number[];
  /** What each car wore, and the ones that fall apart as they wear at all */
  readonly knocks: { car: number; amount: number }[];
  readonly frail: Set<number>;
  readonly crashes: { car: number; knock: TKnock }[];
  /** Whoever stands about, and what lies about, for cars to run into, and how each of them was, by whose doing */
  readonly people: TInTheWay[];
  readonly hits: { who: object; blow: TRunDown; seat: number }[];
  readonly things: TGiving[];
}

/**
 * Parks a pickup (7) at 400, 300 and a sports car (8) a long way off, both lying across.
 *
 * @param walls What's in the way of cars and of whoever gets out
 * @param may Who may drive what
 * @param works What the pickup has of all it takes to go
 * @returns The garage
 */
function garage(walls: readonly TBox[] = [], may: (seat: number, make: TVehicleId) => boolean = () => true, works: TCarWorks = WHOLE_WORKS): TGarage {
  const turn = new Turn();
  const home: ReadonlyMap<number, { make: TVehicleId; pose: TCarPose }> = new Map([[7, { make: "pickup", pose: { at: { x: 400, y: 300 }, heading: 0 } }], [8, { make: "sports", pose: { at: { x: 2000, y: 300 }, heading: 0 } }]]);
  const stood: TGarage["stood"] = new Map();
  const rigs: TGarage["rigs"] = new Map();
  const mended: TGarage["mended"] = [];
  const knocks: TGarage["knocks"] = [];
  const crashes: TGarage["crashes"] = [];
  const people: TGarage["people"] = [];
  const hits: TGarage["hits"] = [];
  const things: TGarage["things"] = [];
  const frail: TGarage["frail"] = new Set();
  const gone = new Set<number>();
  const cars: TDrivingNeeds["cars"] = {
    find: (id) => {
      const car = home.get(id);

      return car ? { id, car: { ...car, armored: false } as never, health: 40, most: 48, pose: stood.get(id)?.pose ?? car.pose, works: id === 7 ? works : WHOLE_WORKS, gone: gone.has(id), depth: 0, view: new Actor() } : null;
    },
    around: area => [...home.keys()].filter(id => !gone.has(id)).map(id => cars.find(id)!).filter(({ car: { make }, pose }) => boxesOverlap(boxAroundAll(carGround(pose, VEHICLES[make].build.size)), area)),
    nearest: (at, reach, may = () => true) => [...home.keys()].map(id => cars.find(id)!).find(car => length(wayFromCar(car.pose, VEHICLES[car.car.make].build.size, at)) <= reach && may(car)) ?? null,
    stand: (id, pose, rests) => {
      stood.set(id, { pose: pose && { at: pose.at, heading: pose.heading }, rests });
    },
    rig: (id, rig) => {
      rigs.set(id, rig);
    },
    mend: (id) => {
      mended.push(id);
    },
    renew: (id) => {
      gone.delete(id);
    },
    knock: (car, amount) => {
      if (amount > 0) {
        knocks.push({ car, amount });

        if (frail.has(car)) {
          gone.add(car);
        }
      }
    },
  };
  const street: TStreet = { hold: 1, around: area => ({ blocks: walls.filter(wall => boxesOverlap(wall, area)), gives: things.filter(({ box }) => boxesOverlap(box, area)) }) };
  const driving = new Driving({
    cars,
    turn,
    street: () => street,
    walkers: () => people,
    ranInto: (who, blow) => {
      hits.push({ who, blow, seat: turn.seat });
    },
    fits: ground => !walls.some(wall => boxesOverlap(wall, ground)),
    open: () => true,
    may: make => may(turn.seat, make),
    driven: make => [0, 1, 2, 3].some(seat => may(seat, make)),
    crashed: (car, knock) => {
      crashes.push({ car, knock });
    },
  });

  return { driving, turn, stood, rigs, mended, knocks, crashes, people, hits, things, frail };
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
 * Tells a garage on another device all there is to tell of the cars in this one.
 *
 * @param from This one
 * @param to The other
 */
function tell(from: TGarage, to: TGarage): void {
  for (const [id, what, when] of from.driving.ledger.list()) {
    to.driving.ledger.put(id, what, when);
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
    const still = { at: BESIDE, heading: 0, velocity: { x: 0, y: 0 }, spin: 0, fuel: 1 };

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

  it("has a car go only once it's brought what it's missing", () => {
    const { driving, turn } = garage([], () => true, { flats: 1, engine: true, fuel: 0 });

    expect(driving.nearest(BESIDE)).toMatchObject({ car: 7, offer: { action: "ride", blocked: "parts", needs: "Needs a tire and gas" } });
    expect(driving.board(7)).toBe(false);
    expect(driving.taking(BESIDE, { part: "engine", count: 1 })).toBeNull();
    expect(driving.taking({ x: 400, y: 380 }, { part: "tire", count: 1 })).toBeNull();
    expect(driving.taking(BESIDE, { part: "tire", count: 1 })).toMatchObject({ car: 7, offer: { action: "fit", label: "Fit the tire", blocked: null } });

    expect(driving.fit(7, { part: "tire", count: 1 })).toBe(true);
    expect(driving.fit(7, { part: "tire", count: 1 })).toBe(false);
    expect(driving.nearest(BESIDE)).toMatchObject({ offer: { blocked: "parts", needs: "Needs gas" } });
    // It stands as it did all the while.
    expect(driving.going).toEqual([]);

    expect(driving.fit(7, { part: "fuel", count: 1 })).toBe(true);
    expect(driving.nearest(BESIDE)?.offer.blocked).toBeNull();
    expect(driving.board(7)).toBe(true);

    hold(driving, RIGHT, 1);
    expect(rideOf(driving).motion.at.x).toBeGreaterThan(480);

    // Whoever comes by can fill it up with someone at the wheel.
    const { motion: { fuel } } = rideOf(driving);

    turn.as(1, () => expect(driving.fit(7, { part: "fuel", count: 1 })).toBe(true));
    expect(rideOf(driving).motion.fuel).toBeGreaterThan(fuel);
  });

  it("takes a part from anyone, as long as someone in the run may drive its make", () => {
    const works = { flats: 0, engine: false, fuel: 0.5 };
    const engine = { part: "engine", count: 1 } as const;
    const { driving, turn, rigs } = garage([], seat => seat === 0, works);
    const locked = garage([], () => false, works);

    turn.as(1, () => {
      expect(driving.taking(BESIDE, engine)).toMatchObject({ car: 7, offer: { label: "Fit the engine", throws: true } });
      expect(driving.fit(7, engine)).toBe(true);
      expect(driving.nearest(BESIDE)?.offer.blocked).toBe("armory");
    });
    expect(driving.nearest(BESIDE)?.offer.blocked).toBeNull();
    // It no longer looks as if there's none in there.
    expect(rigs.get(7)?.gutted).toBe(false);

    expect(locked.driving.taking(BESIDE, engine)).toBeNull();
    // That comes before what it's missing: it would do them no good.
    expect(locked.driving.nearest(BESIDE)?.offer.blocked).toBe("armory");
  });

  it("offers a car that goes before a nearer one that won't, or that no one new fits on", () => {
    const { driving, turn, stood } = garage([], () => true, { flats: 0, engine: true, fuel: 0 });
    const beside = { pose: { at: { x: 400, y: 358 }, heading: 0 }, rests: true };

    expect(driving.nearest(BESIDE)).toMatchObject({ car: 7, offer: { blocked: "parts" } });
    stood.set(8, beside);
    expect(driving.nearest(BESIDE)).toMatchObject({ car: 8, offer: { blocked: null } });

    // With someone at its wheel and no place left beside them, what the other one lacks is said after all.
    driving.board(8);
    turn.as(1, () => driving.board(8));
    turn.as(2, () => expect(driving.nearest(BESIDE)).toMatchObject({ car: 7, offer: { blocked: "parts" } }));
  });

  it("rolls to a stop once it's out of gas, and takes no one new to its wheel", () => {
    const { driving } = garage([], () => true, { flats: 0, engine: true, fuel: 0.02 });

    driving.board(7);
    hold(driving, RIGHT, 20);

    const { motion } = rideOf(driving);

    expect(motion.at.x).toBeGreaterThan(700);
    expect(motion.fuel).toBe(0);
    expect(length(motion.velocity)).toBeLessThan(1);

    const { at } = driving.leave()!;

    driving.update(1);
    expect(driving.nearest(at)).toMatchObject({ offer: { blocked: "parts", needs: "Needs gas" } });
    expect(driving.board(7)).toBe(false);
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
      expect(driving.nearest(BESIDE)?.offer).toMatchObject({ label: "Drive the pickup", blocked: "armory" });
      expect(driving.board(7)).toBe(false);
    });

    driving.board(7);
    turn.as(1, () => {
      expect(driving.nearest(BESIDE)?.offer).toMatchObject({ label: "Ride on the pickup", blocked: null });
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
    expect(shut.wreck(7)).toEqual([{ seat: 0, at: { x: 400, y: 300 }, going: { x: 0, y: 0 }, left: { car: 7, changes: 2 } }]);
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

  it("is told what was put into a car, and forgets it with the car", () => {
    const works = { flats: 2, engine: true, fuel: 0 };
    const here = garage([], () => true, works);
    const there = garage([], () => true, works);

    here.driving.fit(7, { part: "tire", count: 2 });
    here.driving.fit(7, { part: "fuel", count: 1 });
    tell(here, there);
    expect(there.driving.nearest(BESIDE)?.offer.blocked).toBeNull();
    expect(there.driving.going).toEqual([]);

    there.driving.ledger.drop("7");
    expect(there.driving.nearest(BESIDE)).toMatchObject({ offer: { needs: "Needs two tires and gas" } });
    // It looks as it did when the town parked it.
    expect(there.rigs.get(7)).toBeNull();
  });

  it("goes faster and farther, and wears less, with what a repair station built into it", () => {
    const [plain, tuned] = [garage(), garage()];

    for (const id of ["engine", "tank", "plating"] as const) {
      expect(tuned.driving.service(7, { kind: "tune", id, price: 0 })).toBe(true);
    }

    expect(tuned.driving.service(99, { kind: "fix", price: 0 })).toBe(false);
    expect(tuned.rigs.get(7)?.braced).toBeLessThan(1);

    for (const { driving } of [plain, tuned]) {
      driving.board(7);
      hold(driving, RIGHT, 6);
    }

    const [before, after] = [rideOf(plain.driving).motion, rideOf(tuned.driving).motion];

    expect(after.velocity.x).toBeGreaterThan(before.velocity.x * 1.05);
    expect(after.fuel).toBeGreaterThan(before.fuel);
  });

  it("is fixed and filled at a repair station, wherever it goes ahead of where it's shown too", () => {
    const { driving, turn, mended } = garage([], () => true, { flats: 0, engine: true, fuel: 0.3 });

    turn.as(1, () => driving.board(7));

    for (let frame = 0; frame < 60; frame++) {
      turn.as(1, () => driving.drive(RIGHT, 1 / 60));
      driving.update(1 / 60);
    }

    driving.service(7, { kind: "fix", price: 0 });
    expect(mended).toEqual([7]);
    expect(rideOf(driving, 1).motion.fuel).toBeLessThan(0.3);

    driving.service(7, { kind: "fill", price: 0 });
    expect(rideOf(driving, 1).motion.fuel).toBe(1);
    expect(driving.core(1)!.motion!.fuel).toBe(1);
    expect(rideOf(driving, 1).kit).toMatchObject({ fixes: 1, fills: 1 });
  });

  it("is lined up anywhere for whoever's to drive it, as good as new, with what it's to have built in", () => {
    const { driving, turn, stood, rigs } = garage([], () => true, { flats: 2, engine: false, fuel: 0 });
    const pose = { at: { x: 2000, y: 900 }, heading: Math.PI / 2 };

    driving.board(8);
    driving.service(7, { kind: "tune", id: "ram", price: 0 });
    expect(driving.lineUp(99, pose)).toBe(false);
    expect(driving.lineUp(7, pose, { ram: 2, plating: 3 })).toBe(true);

    expect(driving.riders(8)).toEqual([]);
    expect(driving.riders(7)).toEqual([0]);
    expect(rideOf(driving)).toMatchObject({ fit: { flats: 0, engine: true }, kit: { tunes: { ram: 1, plating: 3 } }, motion: { ...pose, velocity: { x: 0, y: 0 }, fuel: 1 } });
    expect(stood.get(7)?.pose).toEqual(pose);
    expect(rigs.get(7)?.braced).toBeLessThan(1);

    // Whoever it's next lined up for has it to themselves.
    turn.as(1, () => driving.lineUp(7, pose));
    expect(driving.riders(7)).toEqual([1]);
    expect(driving.aboard()).toBeNull();
  });

  it("is as good as new with its tank full as it goes, for nothing, wherever it goes ahead of where it's shown too", () => {
    const { driving, turn, mended } = garage([], () => true, { flats: 0, engine: true, fuel: 0.3 });

    turn.as(1, () => driving.board(7));

    for (let frame = 0; frame < 60; frame++) {
      turn.as(1, () => driving.drive(RIGHT, 1 / 60));
      driving.update(1 / 60);
    }

    const { velocity } = rideOf(driving, 1).motion;

    driving.overhaul(99);
    expect(mended).toEqual([]);

    driving.overhaul(7);
    expect(mended).toEqual([7]);
    expect(rideOf(driving, 1).motion).toMatchObject({ velocity, fuel: 1 });
    expect(driving.core(1)!.motion!.fuel).toBe(1);
    expect(rideOf(driving, 1).kit).toMatchObject({ fixes: 0, fills: 0 });
  });

  it("sets its shock hull off only once it's charged again, and with someone for it to reach", () => {
    const { driving } = garage();
    const near = (): boolean => true;

    driving.board(7);
    expect(driving.discharge(7, near)).toBeNull();

    driving.service(7, { kind: "tune", id: "shock", price: 0 });

    expect(driving.discharge(7, () => false)).toBeNull();

    const shock = driving.discharge(7, near)!;

    expect(shock.damage).toBeGreaterThan(0);
    expect(driving.discharge(7, near)).toBeNull();

    hold(driving, { ...RIGHT, move: { x: 0, y: 0 } }, shock.every * 0.9);
    expect(driving.discharge(7, near)).toBeNull();
    hold(driving, { ...RIGHT, move: { x: 0, y: 0 } }, shock.every * 0.2);
    expect(driving.discharge(7, near)).toEqual(shock);
  });

  it("tells whoever joins what was built into it, as far as that can be so", () => {
    const [here, there] = [garage(), garage()];

    here.driving.service(7, { kind: "tune", id: "plating", price: 0 });
    tell(here, there);
    expect(there.rigs.get(7)).toEqual(here.rigs.get(7));

    const [[id, what, when]] = [...here.driving.ledger.list()] as [[string, object, never]];

    there.driving.ledger.put(id, { ...what, kit: { tunes: { plating: 500 } } } as never, when);
    expect(there.rigs.get(7)?.braced).toBeGreaterThan(0.5);

    // Without a word of it, it's as it came.
    there.driving.ledger.put(id, { ...what, kit: undefined } as never, when);
    expect(there.rigs.get(7)?.braced).toBe(1);

    there.driving.ledger.put(id, what as never, when);
    there.driving.ledger.drop(id);
    expect(there.rigs.get(7)).toBeNull();
  });

  it("strikes whoever is in its way once, and them again only a while after", () => {
    const { driving, people, hits } = garage();

    driving.board(7);
    hold(driving, RIGHT, 1);

    // Someone right in front of it all along, however it goes.
    people.push({ who: {}, get at() {
      return { x: rideOf(driving).motion.at.x + VEHICLES.pickup.build.size.length / 2, y: 300 };
    }, radius: 8, mass: 0 });

    hold(driving, RIGHT, SETTINGS.cars.runOver.again * 0.9);
    expect(hits).toHaveLength(1);

    hold(driving, RIGHT, SETTINGS.cars.runOver.again);
    expect(hits).toHaveLength(2);
  });

  it("shows a car driven from another device going evenly, however its driver's orders come in", () => {
    const { driving, turn } = garage();
    const steps: number[] = [];

    turn.as(1, () => driving.board(7));

    // None one frame, then two the next.
    for (let frame = 0; frame < 180; frame++) {
      const { x } = rideOf(driving, 1).motion.at;

      turn.as(1, () => {
        for (let order = 0; order < (frame % 2) * 2; order++) {
          driving.drive(RIGHT, 1 / 60);
        }
      });
      driving.update(1 / 60);
      steps.push(rideOf(driving, 1).motion.at.x - x);
    }

    const { motion } = driving.core(1)!;
    const late = steps.slice(120);

    expect(Math.min(...late)).toBeGreaterThan(Math.max(...late) * 0.8);
    // Its driver is told of it as it really is, a touch ahead.
    expect(motion!.at.x - rideOf(driving, 1).motion.at.x).toBeGreaterThan(0);
    expect(motion!.at.x - rideOf(driving, 1).motion.at.x).toBeLessThan(motion!.velocity.x * 0.045);
  });

  it("counts what a car no one drives anymore runs into as the doing of whoever drove it last", () => {
    const { driving, turn, people, hits } = garage();

    people.push({ who: {}, at: { x: 640, y: 300 }, radius: 8, mass: 1 });
    turn.as(2, () => {
      driving.board(7);
      hold(driving, RIGHT, 1);
      driving.leave();
    });
    hold(driving, RIGHT, 3);

    expect(new Set(hits.map(({ seat }) => seat))).toEqual(new Set([2]));
  });
});

describe("a car that's run into", () => {
  /**
   * Has someone drive the pickup (7) into the sports car (8), then keep off the gas till both stand.
   *
   * @param from The garage
   * @param seat Their seat
   */
  function ram(from: TGarage, seat = 0): void {
    const { driving, turn } = from;

    turn.as(seat, () => driving.board(7));

    for (let frame = 0; frame < 60 * 8 && from.knocks.length === 0; frame++) {
      turn.as(seat, () => driving.drive(RIGHT, 1 / 60));
      driving.update(1 / 60);
    }
  }

  it("goes off as it's struck, then comes to rest farther on, with its brakes on all the way", () => {
    const from = garage();

    ram(from);

    const { driving, stood } = from;
    const [, struck] = driving.going;

    expect(struck).toMatchObject({ id: 8, rests: false, asked: { handbrake: true }, places: [null, null] });
    expect(struck!.motion.velocity.x).toBeGreaterThan(150);

    hold(driving, { ...RIGHT, move: { x: 0, y: 0 }, handbrake: true }, 3);
    expect(stood.get(8)).toMatchObject({ rests: true });
    expect(stood.get(8)!.pose!.at.x).toBeGreaterThan(2050);
    expect(stood.get(8)!.pose!.at.x).toBeLessThan(2400);
    expect(driving.going.map(({ id }) => id)).toEqual([7]);
  });

  it("wears far more than the one that ran into it, once each", () => {
    const from = garage();

    ram(from);
    expect(from.knocks).toEqual([{ car: 7, amount: expect.any(Number) as number }, { car: 8, amount: expect.any(Number) as number }]);

    const [mine, theirs] = from.knocks;

    expect(mine!.amount).toBeGreaterThan(0.5);
    expect(theirs!.amount).toBeGreaterThan(mine!.amount * 3);
    // A few of those are too much for it, not one.
    expect(theirs!.amount).toBeGreaterThan(VEHICLES.sports.health / 7);
    expect(theirs!.amount).toBeLessThan(VEHICLES.sports.health / 2.5);
    expect(from.crashes.filter(({ knock }) => knock.speed > 200)).toHaveLength(1);
  });

  it("is moved by whoever ran into it, for all it runs over on its way", () => {
    const from = garage();

    ram(from, 2);
    from.people.push({ who: {}, at: { x: from.driving.going[1]!.motion.at.x + 90, y: 300 }, radius: 8, mass: 1 });
    hold(from.driving, RIGHT, 2);

    expect(from.hits.length).toBeGreaterThan(0);
    expect(from.hits.every(({ seat }) => seat === 2)).toBe(true);
  });

  it("goes on by its own driver's hand when it has one, on their device or another", () => {
    for (const seat of [0, 1]) {
      const from = garage();
      const { driving, turn } = from;

      turn.as(seat, () => driving.board(8));
      ram(from, 2);
      expect(driving.core(seat)!.motion!.velocity.x).toBeGreaterThan(150);

      // They step on the brakes, and it stands a lot sooner than it would have rolled on.
      for (let frame = 0; frame < 60; frame++) {
        turn.as(seat, () => driving.drive({ move: { x: 0, y: 1 }, keys: true, handbrake: false }, 1 / 60));
        driving.update(1 / 60);
      }

      expect(driving.riding(seat)).toMatchObject({ drives: true, ride: { id: 8 } });
      expect(driving.core(seat)!.motion!.velocity.x).toBeLessThan(20);
    }
  });

  it("is pushed along without ever coming to rest, and rests once it's let be", () => {
    const from = garage();
    const { driving, stood } = from;

    ram(from);
    hold(driving, { move: { x: 0, y: 0 }, keys: false, handbrake: true }, 3);

    let rested = 0;

    // Up to it again, then steadily on.
    for (let frame = 0; frame < 60 * 4; frame++) {
      hold(driving, RIGHT, 1 / 60);
      rested += frame > 60 * 2 && stood.get(8)!.rests ? 1 : 0;
    }

    expect(rested).toBe(0);
    expect(length(driving.going.find(({ id }) => id === 8)!.motion.velocity)).toBeGreaterThan(20);

    hold(driving, { move: { x: -1, y: 0 }, keys: false, handbrake: false }, 2);
    expect(stood.get(8)!.rests).toBe(true);
  });

  it("goes nowhere as a wreck that falls apart by it, and no farther as one that does on its way", () => {
    const from = garage();

    from.frail.add(8);
    ram(from);
    expect(from.knocks.map(({ car }) => car)).toEqual([7, 8]);
    expect(from.driving.going.map(({ id }) => id)).toEqual([7]);
    expect(from.stood.has(8)).toBe(false);

    const later = garage([{ left: 2090, top: 200, right: 2110, bottom: 400 }]);

    ram(later);
    later.frail.add(8);

    // On till it runs into the wall, where there's room between the two for it to stand.
    for (let frame = 0; frame < 120 && later.knocks.filter(({ car }) => car === 8).length < 2; frame++) {
      later.driving.drive({ ...RIGHT, move: { x: -1, y: 0 } }, 1 / 60);
      later.driving.update(1 / 60);
    }

    const { at } = later.stood.get(8)!.pose!;

    later.people.push({ who: {}, at, radius: 8, mass: 1 });
    hold(later.driving, { ...RIGHT, move: { x: -1, y: 0 } }, 1);
    expect(later.driving.going.map(({ id }) => id)).toEqual([7]);
    expect(later.stood.get(8)!.pose!.at).toEqual(at);
    expect(later.hits).toEqual([]);
  });
});

describe("a car on another device than the one that runs the game", () => {
  /**
   * Has a device follow the one that runs the game.
   *
   * @param seat The seat of whoever plays on it
   * @returns Its garage
   */
  function follower(seat: number): TGarage {
    const there = garage();

    Object.assign(there.turn, { here: seat, seat, follows: true });

    return there;
  }

  it("goes as it's told, with everyone in it, and comes to rest only once it's shown to", () => {
    const here = garage();
    const there = follower(1);

    here.driving.board(7);
    here.turn.as(1, () => here.driving.board(7));
    tell(here, there);
    hold(here.driving, RIGHT, 1);

    const { going: [look] } = here.driving;

    there.driving.follow([look!], 0.016);
    expect(rideOf(there.driving, 0).motion).toEqual(rideOf(here.driving, 0).motion);
    expect(there.driving.aboard()).toMatchObject({ drives: false, at: here.driving.aboard(1)!.at });
    // Nothing the one who rides along asks moves it, nor does time by itself.
    hold(there.driving, RIGHT, 0.5);
    expect(rideOf(there.driving).motion).toEqual(look!.motion);

    here.driving.leave();
    hold(here.driving, RIGHT, 12);
    tell(here, there);
    expect(there.driving.going).toHaveLength(1);
    expect(rideOf(there.driving, 1).motion.at).toEqual(look!.motion.at);

    // What's shown is still from before it stopped, then no longer tells of it.
    there.driving.follow([look!], 0.016);
    expect(there.driving.going).toHaveLength(1);
    there.driving.follow([], 0.016);
    expect(there.driving.going).toEqual([]);
    expect(rideOf(there.driving, 1).motion.at).toEqual(rideOf(here.driving, 1).motion.at);
  });

  it("goes ahead of what's told for its own driver, then meets that smoothly once they're out", () => {
    const here = garage();
    const there = follower(1);

    here.turn.as(1, () => here.driving.board(7));
    tell(here, there);

    const { going: [look] } = here.driving;

    for (let frame = 0; frame < 60; frame++) {
      there.driving.follow([look!], 1 / 60);
      there.driving.drive(RIGHT, 1 / 60);
    }

    const ahead = rideOf(there.driving, 1).motion.at.x;

    expect(ahead).toBeGreaterThan(480);

    there.driving.vacate(1);
    expect(there.driving.aboard()).toBeNull();

    let x = ahead;

    for (let frame = 0; frame < 60; frame++) {
      there.driving.follow([look!], 1 / 60);

      const { going: [ride] } = there.driving;
      const { x: now } = ride!.motion.at;

      expect(now).toBeLessThanOrEqual(x);
      expect(x - now).toBeLessThan((ahead - 400) * 0.2);
      x = now;
    }

    expect(x).toBeCloseTo(look!.motion.at.x, 0);
  });

  it("sets off from where it stood as someone else runs into it, once it's shown to and no sooner", () => {
    const [here, there, heir] = [garage(), follower(1), follower(1)];

    here.driving.board(7);
    tell(here, there);

    while (here.driving.going.length < 2) {
      hold(here.driving, RIGHT, 1 / 60);
    }

    hold(here.driving, RIGHT, 0.1);
    tell(here, there);

    const { going: cars } = here.driving;

    expect(there.stood.get(8)!.pose!.at.x).toBe(2000);
    there.driving.follow(cars.filter(({ id }) => id === 7), 0.016);
    expect(there.stood.get(8)!.pose!.at.x).toBe(2000);
    there.driving.follow(cars, 0.016);
    expect(there.stood.get(8)!.pose!.at.x).toBe(cars.find(({ id }) => id === 8)!.motion.at.x);
    expect(there.stood.get(8)!.pose!.at.x).toBeGreaterThan(2005);

    // Should whoever ran the game be gone before then, it goes off all the same.
    tell(here, heir);
    heir.turn.follows = false;
    hold(heir.driving, RIGHT, 6);
    expect(heir.stood.get(8)).toMatchObject({ rests: true });
    expect(heir.stood.get(8)!.pose!.at.x).toBeGreaterThan(2050);
  });

  it("is shown on the go and then coming to rest even when the first word of it is that it did", () => {
    const here = garage();
    const there = follower(1);

    here.driving.board(7);
    hold(here.driving, RIGHT, 0.5);

    const { going: [look] } = here.driving;

    here.driving.leave();
    hold(here.driving, RIGHT, 12);
    tell(here, there);
    expect(there.driving.going).toEqual([]);

    there.driving.follow([look!], 0.016);
    expect(there.driving.going).toHaveLength(1);
    there.driving.follow([], 0.016);
    expect(there.driving.going).toEqual([]);
    expect(there.stood.get(7)!.pose).toMatchObject({ at: here.stood.get(7)!.pose!.at });
  });

  it("keeps whoever got out and straight back in, whichever they hear of first", () => {
    const here = garage();
    const there = follower(1);

    here.turn.as(1, () => here.driving.board(7));
    tell(here, there);

    const [[, before]] = [...here.driving.ledger.list()] as [[string, unknown]];
    const { left } = here.turn.as(1, () => here.driving.leave())!;

    // The word that they got out comes alone, and holds.
    const alone = follower(1);

    tell(here, alone);
    expect(alone.driving.letOut(1, left)).toBe(true);
    expect(alone.driving.riding(1)).toBeNull();

    here.turn.as(1, () => here.driving.board(7));

    // In the same place as before, it's news all the same.
    const [[, after]] = [...here.driving.ledger.list()] as [[string, unknown]];

    expect(after).not.toEqual(before);

    tell(here, there);
    expect(there.driving.letOut(1, left)).toBe(false);
    expect(there.driving.riding(1)).toMatchObject({ drives: true, ride: { id: 7 } });
  });

  it("keeps whoever got into another since", () => {
    const { driving } = follower(1);

    driving.board(8);
    expect(driving.letOut(1, { car: 7, changes: 9 })).toBe(false);
    expect(driving.riding(1)).toMatchObject({ ride: { id: 8 } });
  });

  /**
   * Has a player drive the pickup (7) into the sports car (8) on their own device, which the one that runs the game
   * hears of, and tells of, a while later.
   *
   * @param late How many frames word takes either way
   * @param hears Whether the crash comes about there too
   * @param seconds How long it goes on for
   * @returns The two garages, and where the car they ran into stood on each after every frame
   */
  function rams(late: number, hears = true, seconds = 9): { readonly here: TGarage; readonly there: TGarage; readonly seen: { readonly here: number; readonly there: number }[] } {
    const [here, there] = [garage(), follower(1)];
    const seen: { here: number; there: number }[] = [];
    const [orders, words]: [(() => void)[], (() => void)[]] = [[], []];
    const teller = new LedgerTeller(new Map([["cars", here.driving.ledger]]));
    const keeper = new LedgerKeeper(new Map([["cars", there.driving.ledger]]));

    here.turn.as(1, () => here.driving.board(7));
    keeper.take(teller.news());

    for (let frame = 0; frame < seconds * 60; frame++) {
      // Off it again once they've met.
      const asked = there.crashes.length === 0 ? RIGHT : { ...RIGHT, move: { x: -1, y: 0 } };

      orders[frame]?.();
      words[frame]?.();
      there.driving.drive(asked, 1 / 60);
      there.driving.update(1 / 60);

      orders[frame + late] = (): void => {
        here.turn.as(1, () => here.driving.drive(hears ? asked : { ...RIGHT, move: { x: 0, y: 0 } }, 1 / 60));
        here.driving.update(1 / 60);

        const { going: cars } = here.driving;
        const news = teller.news();

        words[frame + late * 2] = (): void => {
          keeper.take(news);
          there.driving.follow(cars, 1 / 60);
        };
      };

      seen.push({ here: here.stood.get(8)?.pose?.at.x ?? 2000, there: there.stood.get(8)?.pose?.at.x ?? 2000 });
    }

    return { here, there, seen };
  }

  it("has one they run into go off at once, not once word of it comes, and end up where it really did", () => {
    const { here, there, seen } = rams(9);
    const first = seen.findIndex(({ there: x }) => x > 2001);
    const steps = seen.map(({ there: x }, frame) => x - (seen[frame - 1]?.there ?? x));

    expect(first).toBeGreaterThan(0);
    expect(seen[first]!.here).toBe(2000);
    // It never jerks back on its way.
    expect(Math.min(...steps)).toBeGreaterThan(-0.5);
    expect(here.stood.get(8)).toMatchObject({ rests: true });
    expect(there.stood.get(8)).toMatchObject({ rests: true });
    expect(seen.at(-1)!.there).toBeGreaterThan(2050);
    expect(seen.at(-1)!.there).toBeCloseTo(seen.at(-1)!.here, 0);
    expect(there.driving.led.map(({ id }) => id)).toEqual([7]);
  });

  it("puts one they ran into only there back where it stood, as if nothing had been", () => {
    const { there, seen } = rams(9, false);

    expect(Math.max(...seen.map(({ there: x }) => x))).toBeGreaterThan(2050);
    expect(there.stood.get(8)).toEqual({ pose: null, rests: true });
    expect([...there.driving.ledger.list()].map(([id]) => id)).toEqual([7]);
  });

  it.each([["had it too", true], ["never had it", false]])("has one they ran into slide on to a stop, should they come to run the game as it does and whoever ran it %s", (_, hears) => {
    // About when it's still on its way.
    const seconds = rams(9).seen.findIndex(({ there: x }) => x > 2020) / 60;
    const { there: { driving, stood, turn } } = rams(9, hears, seconds);
    const car = (): TRide => driving.going.find(({ id }) => id === 8)!;
    const speed = length(car().motion.velocity);
    let at = stood.get(8)!.pose!.at.x;

    expect(speed).toBeGreaterThan(20);
    turn.follows = false;

    for (let frame = 0; frame < 240; frame++) {
      driving.drive({ ...RIGHT, move: { x: -1, y: 0 } }, 1 / 60);
      driving.update(1 / 60);

      const { x } = stood.get(8)!.pose!.at;

      expect(x).toBeGreaterThanOrEqual(at);
      expect(x - at).toBeLessThan(speed / 60 + 0.01);
      at = x;
    }

    expect(stood.get(8)).toMatchObject({ rests: true });
    expect(at).toBeGreaterThan(2030);
    expect([...driving.ledger.list()].find(([id]) => id === 8)![1]).toMatchObject({ rests: { at: { x: at } } });
  });

  it("leaves one someone else drives to whoever drives it", () => {
    const [here, there] = [garage(), follower(1)];

    here.turn.as(1, () => here.driving.board(7));
    here.driving.board(8);
    tell(here, there);

    for (let frame = 0; frame < 60 * 7 && there.crashes.length === 0; frame++) {
      there.driving.drive(RIGHT, 1 / 60);
      there.driving.update(1 / 60);
    }

    expect(there.crashes).toHaveLength(1);
    expect(there.driving.riding(0)!.ride.motion.velocity).toEqual({ x: 0, y: 0 });
    expect(there.driving.led.map(({ id }) => id)).toEqual([7]);
  });

  it("runs into something that gives only once, for want of word that it did", () => {
    const { driving, turn, things } = garage();
    let gave = 0;

    // It stays where it is, as on a device that isn't told what came of it.
    things.push({ what: {}, box: { left: 520, top: 290, right: 540, bottom: 310 }, holds: 0, costs: 0.02, give: () => gave++ });
    turn.follows = true;
    driving.board(7);
    hold(driving, RIGHT, 1.5);

    expect(gave).toBe(1);
    expect(rideOf(driving).motion.at.x).toBeGreaterThan(600);
  });

  it("leaves whoever rode along where they saw themselves, for the shots they fired then", () => {
    vi.useFakeTimers({ toFake: ["performance"] });

    const { driving, turn } = garage();

    driving.board(7);
    turn.as(1, () => driving.board(7));
    turn.lags[1] = 60;
    hold(driving, RIGHT, 0.5);

    const then = driving.aboard(1)!.at.x;

    vi.advanceTimersByTime(80);
    hold(driving, RIGHT, 0.5);

    expect(driving.aboard(1)!.at.x).toBeGreaterThan(then + 20);
    expect(driving.aboard(1, 40)!.at.x).toBeCloseTo(then);
    // The driver is always right there.
    expect(driving.aboard(0, 40)!.at).toEqual(driving.aboard(0)!.at);
    vi.useRealTimers();
  });
});
