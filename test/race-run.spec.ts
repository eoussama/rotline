import type { TCarPose } from "../src/core/driving";
import type { TBox, TVec } from "../src/core/vec";
import type { TRaceNeeds, TRaceSeat } from "../src/systems/race";

import { describe, expect, it } from "vitest";

import { RACE, RACE_POINTS } from "../src/content/race";
import { Turn } from "../src/core/turn";
import { boxAround, distance, inBox } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { Race } from "../src/systems/race";
import { courseOf, gateTiles, lanesAt, nodeMiddle, roadOf } from "../src/world/course";
import { Streets } from "../src/world/streets";



const { tileSize } = SETTINGS;
const COURSE = courseOf(7, new Streets(7));
const GRID = lanesAt(COURSE, 0).spots;

/**
 * A race with the rest of a game stood in for.
 */
interface TMeet {
  readonly race: Race;
  readonly turn: Turn;
  readonly seats: (TRaceSeat & { readonly player: { dead: boolean; pos: TVec } })[];
  /** Where each car stands, by its map object, and who's at its wheel */
  readonly cars: Map<number, { pose: TCarPose; by: number | null }>;
  /** Everything told of it, in order */
  readonly told: string[];
}

/**
 * Lines up a race for some players.
 *
 * @param count How many
 * @param clear Whether nothing's in the way on some ground
 * @param follows Whether another device runs it
 * @returns The race
 */
function meet(count: number, clear: (ground: TBox) => boolean = () => true, follows = false): TMeet {
  const turn = new Turn();

  turn.follows = follows;

  const told: string[] = [];
  const cars: TMeet["cars"] = new Map(GRID.map((spot, index) => [100 + index, { pose: { at: { x: spot.x * tileSize, y: spot.y * tileSize }, heading: 0 }, by: null }]));
  const seats = Array.from({ length: count }, (_, id) => ({ id, player: { dead: false, pos: { x: 0, y: 0 } } })) as unknown as TMeet["seats"];
  const needs = {
    turn,
    course: COURSE,
    make: "pickup",
    tier: 0,
    cars: { around: (area: TBox) => [...cars].filter(([, { pose }]) => inBox(pose.at, area)).map(([id]) => ({ id })) },
    driving: {
      lineUp: (id: number, pose: TCarPose) => {
        cars.forEach((car) => {
          car.by = car.by === turn.seat ? null : car.by;
        });
        cars.set(id, { pose, by: turn.seat });

        return true;
      },
      riders: (id: number) => [cars.get(id)?.by ?? null].filter(by => by !== null),
      riding: (seat = turn.seat) => {
        const car = [...cars.values()].find(({ by }) => by === seat);

        return car ? { ride: { motion: { at: car.pose.at } } } : null;
      },
    },
    seats: () => seats,
    returns: () => count > 1,
    clear,
    now: () => 100,
  } as unknown as TRaceNeeds;

  const race = new Race(needs, {
    off: () => told.push("off"),
    passed: (passed, gained, pay) => told.push(`${turn.seat} passed ${passed}, ${gained > 0 ? "first" : "after"}, ${pay}`),
    back: () => told.push(`${turn.seat} back`),
  });

  race.line();

  return { race, turn, seats, cars, told };
}

/**
 * Puts a racer's car somewhere.
 *
 * @param on The race
 * @param seat The racer
 * @param at Where, in tiles
 */
function drive(on: TMeet, seat: number, at: TVec): void {
  for (const [id, { pose, by }] of on.cars) {
    if (by === seat) {
      on.cars.set(id, { pose: { ...pose, at: { x: at.x * tileSize, y: at.y * tileSize } }, by });
    }
  }
}

/**
 * Drives a racer to a checkpoint.
 *
 * @param on The race
 * @param seat The racer
 * @param gate Which, from 1
 */
function reach(on: TMeet, seat: number, gate: number): void {
  drive(on, seat, nodeMiddle(COURSE.nodes[COURSE.gates[gate - 1]!]!));
  on.race.update(1 / 60);
}

describe("a race on the go", () => {
  it("lines everyone up in a car of their own, holds them, and lets them off together", () => {
    const on = meet(3);

    expect([...on.cars.values()].map(({ by }) => by)).toEqual([0, 1, 2, null]);
    expect(on.race.holds).toBe(true);
    expect(on.race.offer).toBeNull();
    on.race.update(RACE.ready - 0.1);
    expect(on.told).toEqual([]);
    on.race.update(0.2);
    expect(on.told).toEqual(["off"]);
    expect(on.race.holds).toBe(false);
    expect(on.race.clock).toBeGreaterThan(RACE.clock.start);
  });

  it("has racers through checkpoints in order only, and puts time on the clock for the first there", () => {
    const on = meet(2);

    on.race.update(RACE.ready);
    // The second checkpoint is nothing before the first.
    reach(on, 0, 2);
    expect(on.race.racer(0).passed).toBe(0);

    const { clock } = on.race;

    reach(on, 0, 1);
    reach(on, 1, 1);
    expect(on.told).toEqual(["off", `0 passed 1, first, ${RACE_POINTS.gate}`, `1 passed 1, after, ${RACE_POINTS.gate}`]);
    expect(on.race.clock).toBeGreaterThan(clock);
    expect(on.race.leg).toBe(2);
  });

  it("is over once everyone's home, with whoever got there first ahead", () => {
    const on = meet(2);

    on.race.update(RACE.ready);

    for (const seat of [1, 0]) {
      for (let gate = 1; gate <= RACE.legs; gate++) {
        reach(on, seat, gate);
      }
    }

    on.race.update(1 / 60);
    expect(on.race.state).toMatchObject({ phase: "over", home: [1, 0] });
    expect(on.race.order).toEqual([1, 0]);
    expect(on.race.outcome).toBe("finished");
    expect(on.race.share(0)).toBe(1);
  });

  it("keeps the place of whoever got home and left, and pays and ranks the rest by it", () => {
    const on = meet(3);
    const home = (seat: number): void => {
      for (let gate = 1; gate <= RACE.legs; gate++) {
        reach(on, seat, gate);
      }
    };

    on.race.update(RACE.ready);
    home(0);

    const [, ...others] = on.seats;

    on.seats.splice(0, 3, ...others);
    home(1);
    expect(on.race.order).toEqual([0, 1, 2]);

    const { clock } = on.race;

    expect(on.told.at(-1)).toBe(`1 passed ${RACE.legs}, after, ${RACE_POINTS.home + RACE_POINTS.second * Math.floor(clock) + RACE_POINTS.places[1]}`);

    // Someone new in the winner's seat isn't home, nor does the winner lose their place to them.
    on.seats.push({ id: 0, player: { dead: false, pos: { x: 0, y: 0 } } } as unknown as TMeet["seats"][number]);
    on.turn.as(0, () => on.race.admit(true));
    expect(on.race.isHome(0)).toBe(false);
    expect(on.race.order.indexOf(1)).toBe(1);
    on.race.update(1 / 60);
    expect(on.race.state.phase).toBe("on");
  });

  it("has who came in where said once it's over, and nothing after changes it", () => {
    const on = meet(2);

    on.race.update(RACE.ready);
    reach(on, 1, 1);
    on.race.update(500);

    const { final } = on.race.state;

    expect(final).toEqual([1, 0]);
    drive(on, 0, nodeMiddle(COURSE.nodes.at(-1)!));
    on.race.follow(1 / 60);
    expect(on.race.order).toEqual(final);
  });

  it("is over for everyone still on their way as the clock runs out", () => {
    const on = meet(1);

    on.race.update(RACE.ready);
    on.race.update(500);
    on.race.update(1 / 60);
    expect(on.race.outcome).toBe("late");
  });

  it("puts whoever's been down a while back at the last checkpoint with others in it, and leaves one alone down", () => {
    const [crew, alone] = [meet(2), meet(1)];

    for (const on of [crew, alone]) {
      on.race.update(RACE.ready);
      reach(on, 0, 1);
      on.seats[0]!.player.dead = true;
      on.race.update(RACE.back.down - 0.1);
      expect(on.race.backIn(0)).toBeCloseTo(0.1);
      on.race.update(0.2);
    }

    expect(crew.told.at(-1)).toBe("0 back");
    expect(crew.race.racer(0)).toMatchObject({ passed: 1, held: RACE.back.held, down: 0, backs: 1 });
    expect(alone.told.at(-1)).not.toBe("0 back");
  });

  it("puts a racer back where no one else stands, pointing the way it goes on", () => {
    const on = meet(2);

    on.race.update(RACE.ready);
    reach(on, 0, 1);
    reach(on, 1, 1);

    const gate = COURSE.gates[0]!;
    const { spots, heading } = lanesAt(COURSE, gate);

    // Someone else waits in their own place.
    drive(on, 1, spots[0]!);
    on.race.bring();

    const { pose } = [...on.cars.values()].find(({ by }) => by === 0)!;

    expect(pose.heading).toBeCloseTo(heading);
    expect(distance(pose.at, { x: spots[0]!.x * tileSize, y: spots[0]!.y * tileSize })).toBeGreaterThan(tileSize);
    expect(spots.some(spot => distance(pose.at, { x: spot.x * tileSize, y: spot.y * tileSize }) < 1)).toBe(true);
  });

  it("leaves a racer in their own place when it's only their own car that stands there", () => {
    const at = (spot: TVec): TVec => ({ x: spot.x * tileSize, y: spot.y * tileSize });
    const on = meet(4, ground => !GRID.some(spot => inBox(at(spot), ground)));

    // Whoever comes in as the rest are lined up isn't put down ahead of them all.
    on.turn.as(2, () => on.race.admit(true));
    expect(on.cars.get(102)).toMatchObject({ pose: { at: at(GRID[2]!) }, by: 2 });
  });

  it("has whoever's just back wait a moment before they can go back again, with no harm to their car meanwhile", () => {
    const on = meet(1);

    on.race.update(RACE.ready);
    expect(on.race.offer).not.toBeNull();
    expect(on.race.isSafe(0)).toBe(false);
    on.race.bring();
    expect(on.race.offer).toBeNull();
    expect(on.race.isSafe(0)).toBe(true);
    on.race.update(RACE.back.held);
    expect(on.race.offer).not.toBeNull();
    expect(on.race.isSafe(0)).toBe(false);
  });

  it("finds room farther along with all of a checkpoint's places taken", () => {
    const places = lanesAt(COURSE, COURSE.gates[0]!).spots.map(spot => boxAround({ x: spot.x * tileSize, y: spot.y * tileSize }, 4));
    const on = meet(1, ground => !places.some(place => ground.left < place.right && place.left < ground.right && ground.top < place.bottom && place.top < ground.bottom));

    on.race.update(RACE.ready);
    reach(on, 0, 1);
    on.race.bring();

    const { pose } = [...on.cars.values()].find(({ by }) => by === 0)!;

    expect(places.some(place => inBox(pose.at, place))).toBe(false);
    expect(roadOf(COURSE).some(({ left, top, right, bottom }) => inBox({ x: pose.at.x / tileSize, y: pose.at.y / tileSize }, { left, top, right, bottom }))).toBe(true);
  });

  it("has someone new start from the last checkpoint everyone else has behind them", () => {
    const on = meet(3);

    on.race.update(RACE.ready);
    reach(on, 0, 1);
    reach(on, 0, 2);
    reach(on, 1, 1);
    on.turn.as(2, () => on.race.admit(true));
    expect(on.race.racer(2)).toMatchObject({ passed: 1, held: RACE.back.held });

    // Someone else in that seat right after can be told from the one before.
    const { backs } = on.race.racer(2);

    on.turn.as(2, () => on.race.admit(true));
    expect(on.race.racer(2).backs).toBeGreaterThan(backs);
  });
});

describe("the dead on a race's road", () => {
  it("turn up on the road ahead of a racer, where no one sees them come", () => {
    const on = meet(1);

    on.race.update(RACE.ready);

    const start = GRID[0]!;
    const view = { left: start.x * tileSize - 500, top: start.y * tileSize - 300, right: start.x * tileSize + 500, bottom: start.y * tileSize + 300 };
    const spots = Array.from({ length: 200 }, () => on.race.ahead(0, [view])).filter(spot => spot !== null);

    expect(spots.length).toBeGreaterThan(50);

    for (const spot of spots) {
      expect(inBox(spot, view)).toBe(false);
      expect(roadOf(COURSE).some(({ left, top, right, bottom }) => inBox({ x: spot.x / tileSize, y: spot.y / tileSize }, { left, top, right, bottom }))).toBe(true);
      expect(on.race.behind(0, spot)).toBe(false);
    }
  });

  it("are left for good once a racer is well past them", () => {
    const on = meet(1);

    on.race.update(RACE.ready);

    const from = { x: GRID[0]!.x * tileSize, y: GRID[0]!.y * tileSize };

    expect(on.race.behind(0, from)).toBe(false);
    reach(on, 0, 1);
    expect(on.race.behind(0, from)).toBe(true);
  });

  it("come no faster than they should, and only so many of them, more with every leg", () => {
    const on = meet(1);
    const { most, more } = RACE.swarm;

    expect(on.race.summons(0, 1)).toBe(false);
    on.race.update(RACE.ready);
    expect(on.race.summons(0, 1)).toBe(true);
    expect(on.race.summons(0, 0.01)).toBe(false);
    expect(on.race.summons(most, 1)).toBe(false);
    reach(on, 0, 1);
    expect(on.race.summons(most + more - 1, 1)).toBe(true);
  });
});

describe("where a race goes next", () => {
  it("is every turn in its time, and each checkpoint by its number", () => {
    const on = meet(1);

    on.race.update(RACE.ready);

    const marks = new Set<string>();
    const [goal] = COURSE.gates;

    for (const node of COURSE.nodes.slice(0, goal! + 1)) {
      drive(on, 0, nodeMiddle(node));
      on.race.follow(0);
      marks.add(JSON.stringify(on.race.next(0)));
    }

    const seen = [...marks].map(mark => JSON.parse(mark) as { at: TVec; gate: number | null });
    const { left, top, right, bottom } = gateTiles(COURSE, goal!);

    expect(seen.at(-1)!.gate).toBe(1);
    expect(inBox(seen.at(-1)!.at, { left: left * tileSize, top: top * tileSize, right: right * tileSize, bottom: bottom * tileSize })).toBe(true);
    expect(seen.slice(0, -1).every(({ gate }) => gate === null)).toBe(true);
  });

  it("is told to everyone who follows it, who only run its clock down in between", () => {
    const [host, guest] = [meet(2), meet(2, () => true, true)];

    host.race.update(RACE.ready);
    reach(host, 1, 1);

    const say = (): void => {
      const sections = new Map(guest.race.ledger);

      for (const [name, section] of host.race.ledger) {
        for (const [key, what, when] of section.list()) {
          sections.get(name)!.put(key, what, when);
        }
      }
    };

    say();
    expect(guest.race.state).toEqual(host.race.state);
    expect(guest.race.racer(1)).toEqual(host.race.racer(1));
    expect(guest.race.order).toEqual(host.race.order);
    guest.race.follow(2);
    expect(guest.race.clock).toBeCloseTo(host.race.clock - 2);
    expect(guest.race.leg).toBe(2);
  });
});
