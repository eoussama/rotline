import type { TFragment } from "../src/core/fragment";
import type { TTile } from "../src/core/grid";
import type { TTileRect } from "../src/core/props";
import type { TCourse } from "../src/world/course";
import type { TNode } from "../src/world/lattice";
import type { TRoadMark } from "../src/world/road-paint";

import { describe, expect, it } from "vitest";

import { RACE } from "../src/content/race";
import { VEHICLE_IDS, vehicleOf } from "../src/content/vehicles";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { pathLength } from "../src/core/path";
import { boxesOverlap, distance } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { Level } from "../src/systems/level";
import { carsIn, groundOf, takenIn } from "../src/world/car-room";
import { courseOf, gridAhead, lanesAt, leavesWay, nodeMiddle, roadOf } from "../src/world/course";
import { areaCells, BACK, beside, isLaid, keyOf, nodeCell, nodesAround, ringOf, runsDown, wayBetween, waysAlong, WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { paintOn } from "../src/world/road-paint";
import { Streets } from "../src/world/streets";
import { CATALOG } from "./open-ground";



const SIZE = WORLD_CELLS * CELL_TILES;
const SEEDS = Array.from({ length: 200 }, (_, index) => 1 + index * 7919);
/** Building a town all along a race takes a while, so only some are. */
const BUILT = SEEDS.slice(0, 16);

/** How many steps a tile is looked at in, and how many wide the widest car is. */
const STEPS = 2;
const WIDE = Math.ceil((Math.max(...VEHICLE_IDS.map(make => vehicleOf({ make, armored: true }).build.size.width)) / SETTINGS.tileSize) * STEPS);

/**
 * Checks whether the widest car gets from one end of a race to the other, past all that's too sturdy for it.
 *
 * @param course The race's way
 * @param cells The road cells about it
 * @param solid What stands on them, in tiles
 * @returns Whether it does
 */
function drivable(course: TCourse, cells: readonly TTile[], solid: readonly TTileRect[]): boolean {
  const open = new Set<string>();

  for (const { x, y } of cells) {
    for (let row = 0; row < CELL_TILES * STEPS; row++) {
      for (let column = 0; column < CELL_TILES * STEPS; column++) {
        open.add(`${x * CELL_TILES * STEPS + column},${y * CELL_TILES * STEPS + row}`);
      }
    }
  }

  for (const { left, top, right, bottom } of solid) {
    for (let row = Math.floor(top * STEPS + 0.25); row < Math.ceil(bottom * STEPS - 0.25); row++) {
      for (let column = Math.floor(left * STEPS + 0.25); column < Math.ceil(right * STEPS - 0.25); column++) {
        open.delete(`${column},${row}`);
      }
    }
  }

  const sides = Array.from({ length: WIDE }, (_, index) => index);
  const fits = (x: number, y: number): boolean => sides.every(dy => sides.every(dx => open.has(`${x + dx},${y + dy}`)));
  const middleOf = ({ x, y }: TTile): TTile => ({ x: (x + 0.5) * CELL_TILES * STEPS, y: (y + 0.5) * CELL_TILES * STEPS });
  const spotsIn = (cell: TTile): TTile[] => [-4, -3, -2, -1, 0].flatMap(dy => [-4, -3, -2, -1, 0].map(dx => ({ x: middleOf(cell).x + dx, y: middleOf(cell).y + dy }))).filter(({ x, y }) => fits(x, y));
  const [from, to] = [spotsIn(nodeCell(course.nodes[0]!)), new Set(spotsIn(nodeCell(course.nodes.at(-1)!)).map(keyOf))];
  const seen = new Map(from.map(spot => [keyOf(spot), spot]));

  for (const { x, y } of seen.values()) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: x + dx, y: y + dy };

      if (!seen.has(keyOf(next)) && fits(next.x, next.y)) {
        seen.set(keyOf(next), next);
      }
    }
  }

  return [...to].some(key => seen.has(key));
}

describe("the way a race is run through a town", () => {
  it("is the same every time, whatever the town, and as long as it should be", () => {
    for (const seed of SEEDS) {
      const course = courseOf(seed, new Streets(seed));
      const length = pathLength(course.nodes.map(nodeMiddle));

      expect(length, `${seed}`).toBeGreaterThanOrEqual(RACE.length);
      expect(length, `${seed}`).toBeLessThan(RACE.length + CELL_TILES * 3);
    }

    const [seed = 1] = SEEDS;

    expect(courseOf(seed, new Streets(seed))).toEqual(courseOf(seed, new Streets(seed)));
  });

  it("goes down streets that are there, never crosses itself, and keeps out of the town's own start", () => {
    for (const seed of SEEDS) {
      const streets = new Streets(seed);
      const { nodes } = courseOf(seed, streets);
      const [first, second] = nodes as [TNode, TNode];
      const way = wayBetween(first, second);

      expect(new Set(nodes.map(keyOf)).size).toBe(nodes.length);
      expect(nodes.some(node => ringOf(node) === 0)).toBe(false);
      expect(nodes.slice(1).every((node, index) => isLaid(streets.street(nodes[index]!, wayBetween(nodes[index]!, node))))).toBe(true);
      expect(runsDown(way)).toBe(false);
      // There's a street behind for cars to line up on, which it never comes back by.
      expect(isLaid(streets.street(first, BACK[way]))).toBe(true);
      expect(nodes.map(keyOf)).not.toContain(keyOf(beside(first, BACK[way])));
    }
  });

  it("is run in legs of about the same length, the last of which ends where it does", () => {
    for (const seed of SEEDS) {
      const { nodes, gates } = courseOf(seed, new Streets(seed));
      const legs = gates.map((gate, index) => pathLength(nodes.slice(gates[index - 1] ?? 0, gate + 1).map(nodeMiddle)));

      expect(gates).toHaveLength(RACE.legs);
      expect(gates.at(-1)).toBe(nodes.length - 1);
      expect(Math.min(...legs)).toBeGreaterThan((RACE.length / RACE.legs) * 0.7);
      expect(Math.max(...legs)).toBeLessThan((RACE.length / RACE.legs) * 1.3);
    }
  });

  it("opens only the streets it goes down, and leaves the rest as the town has them", () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const plain = new Streets(seed);
      const course = courseOf(seed, plain);
      const raced = new Streets(seed, null, course);
      const on = new Set(course.nodes.slice(1).map((node, index) => `${keyOf(course.nodes[index]!)}>${keyOf(node)}`));

      for (const node of course.nodes) {
        for (const way of ["north", "south", "east", "west"] as const) {
          const next = beside(node, way);
          const goes = on.has(`${keyOf(node)}>${keyOf(next)}`) || on.has(`${keyOf(next)}>${keyOf(node)}`);

          expect(raced.street(node, way)).toBe(goes ? "free" : plain.street(node, way));
        }
      }
    }
  });
});

describe("what's painted on a race's road", () => {
  it("is an arrow before every turn and chevrons past it, a band at every checkpoint, and all of it on the road", () => {
    for (const seed of SEEDS) {
      const course = courseOf(seed, new Streets(seed));
      const { nodes } = course;
      const paint = paintOn(course);
      const count = (mark: TRoadMark): number => paint.filter(one => one.mark === mark).length;
      const turns = waysAlong(nodes).filter((way, index, ways) => index > 0 && way !== ways[index - 1]).length;

      expect([count("start"), count("checkpoint"), count("finish")], `${seed}`).toEqual([1, RACE.legs - 1, 1]);
      expect(count("turn"), `${seed}`).toBe(turns);
      expect(count("bend"), `${seed}`).toBe(turns);
      expect(paint.filter(({ at }) => !roadOf(course).some(({ left, top, right, bottom }) => at.x >= left && at.x <= right && at.y >= top && at.y <= bottom)), `${seed}`).toEqual([]);
    }
  });

  it("has every arrow turn the way the road does", () => {
    const [seed = 1] = SEEDS;
    const course = courseOf(seed, new Streets(seed));
    const paint = paintOn(course);

    for (const { way, then } of paint.filter(({ mark }) => mark === "turn")) {
      expect(then).not.toBe(way);
      expect(paint.some(bend => bend.mark === "bend" && bend.way === way && bend.then === then)).toBe(true);
    }
  });
});

describe.each(BUILT)("a town raced through, from seed %i", (seed) => {
  const plan = new TownPlan(seed, CATALOG, undefined, false, null, "sports");
  const course = plan.course!;
  const pieces: TFragment[] = [...plan.start(), ...course.nodes.flatMap(node => plan.reach(node))];

  it("leaves room for the widest car all the way", () => {
    const stands = pieces.flatMap((piece) => {
      // What's light enough gives way to a car, one way or another.
      const { sturdy, slight } = takenIn({ ...piece, props: piece.props.filter(({ name }) => !Object.hasOwn(SETTINGS.carry.things, name)) }, CATALOG);
      const cars = [...carsIn(piece, CATALOG).entries()].filter(([{ works }]) => works?.fuel !== 1).flatMap(([, car]) => groundOf(car));

      return [...sturdy, ...slight, ...cars, ...piece.doors.flatMap(({ tiles }) => tiles.map(({ x, y }) => ({ left: x, top: y, right: x + 1, bottom: y + 1 })))];
    });

    const roads = course.nodes.flatMap(node => [node, ...nodesAround(node)]).flatMap(node => areaCells(node, way => plan.streets.street(node, way))).map(({ cell }) => cell);

    expect(drivable(course, roads, stands)).toBe(true);
  });

  it("shows all that's painted on its road, each just once", () => {
    const shown = pieces.flatMap(({ paint }) => paint ?? []);

    expect(shown).toHaveLength(paintOn(course).length);
    expect(new Set(shown)).toEqual(new Set(paintOn(course)));
  });

  it("leaves room to get past every car on its road at speed", () => {
    const { spots } = lanesAt(course, 0);

    for (const piece of pieces) {
      const cars = [...carsIn(piece, CATALOG).values()].filter(({ base }) => !spots.some(spot => distance(spot, { x: (base.left + base.right) / 2, y: (base.top + base.bottom) / 2 }) < 0.1));

      expect(leavesWay(roadOf(course), cars.flatMap(groundOf))).toBe(true);
    }
  });

  it("has nothing on its road that would stop a car dead but other cars", () => {
    const stands = pieces.flatMap((piece) => {
      const { sturdy, slight } = takenIn({ ...piece, props: piece.props.filter(({ name }) => !Object.hasOwn(SETTINGS.carry.things, name)) }, CATALOG);

      return [...sturdy, ...slight];
    });

    expect(stands.filter(stood => roadOf(course).some(road => boxesOverlap(road, stood)))).toEqual([]);
  });

  it("lines up four whole cars with full tanks, pointing the way it goes, with nothing else by them", () => {
    const { spots, heading } = lanesAt(course, 0);
    const cars = pieces.flatMap(piece => [...carsIn(piece, CATALOG).values()]).filter(({ base }) => spots.some(spot => distance(spot, { x: (base.left + base.right) / 2, y: (base.top + base.bottom) / 2 }) < 0.1));

    expect(cars).toHaveLength(4);

    for (const { car, placement } of cars) {
      expect(car.make).toBe("sports");
      expect(car.armored).toBe(false);
      expect(Math.cos(car.faces - heading)).toBeCloseTo(1);
      expect(placement).toMatchObject({ worn: 1, works: { flats: 0, engine: true, fuel: 1 } });
    }

    const grounds = cars.flatMap(groundOf);
    const others = pieces.flatMap((piece) => {
      const { sturdy, slight } = takenIn(piece, CATALOG);

      return [...sturdy, ...slight, ...piece.barrels.map(({ x, y }) => ({ left: x, top: y, right: x + 1, bottom: y + 1 }))];
    });

    expect(grounds.every((ground, index) => ![...others, ...grounds.slice(index + 1)].some(other => boxesOverlap(ground, other)))).toBe(true);
  });

  it("has whoever races stand in the open, on ground that goes all the way", () => {
    const growing = createLevel(SIZE, SIZE, SETTINGS.tileSize);
    const level = new Level(growing.level);

    pieces.forEach(piece => level.grow(addFragment(growing, piece, CATALOG)));

    const { playerSpawn } = growing.level;
    const end = nodeMiddle(course.nodes.at(-1)!);

    expect(playerSpawn).toEqual(gridAhead(course));
    expect(level.clearOf([playerSpawn])).toHaveLength(1);
    expect(level.openBetween({ x: (playerSpawn.x + 0.5) * SETTINGS.tileSize, y: (playerSpawn.y + 0.5) * SETTINGS.tileSize }, { x: end.x * SETTINGS.tileSize, y: end.y * SETTINGS.tileSize })).toBeDefined();
  });
});

describe("a town that isn't raced through", () => {
  it("is built whole by a race that comes by its start, and no one starts there", () => {
    for (const seed of SEEDS) {
      const plan = new TownPlan(seed, CATALOG, undefined, false, null, "pickup");
      const near = plan.course!.nodes.find(node => ringOf(node) === 1);

      if (near) {
        const pieces = [...plan.start(), ...plan.build(near)];

        expect(pieces.filter(({ player }) => player)).toHaveLength(1);
        expect(new Set(pieces.flatMap(({ ground }) => ground.map(({ cell }) => keyOf(cell)))).size).toBe(pieces.flatMap(({ ground }) => ground).length);
        expect(pieces.some(({ ground }) => ground.some(({ cell }) => keyOf(cell) === keyOf(nodeCell({ x: 0, y: 0 }))))).toBe(true);

        return;
      }
    }

    throw new Error("No race comes by the start");
  });
});
