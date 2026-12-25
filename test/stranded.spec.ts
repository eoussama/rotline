import type { TFragment, TPropPlacement } from "../src/core/fragment";
import type { TTile } from "../src/core/grid";
import type { TTilesetTile } from "../src/core/props";
import type { TBox } from "../src/core/vec";
import type { TNeighbor } from "../src/world/car-room";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { propCatalog } from "../src/core/props";
import { diceFor } from "../src/core/seed";
import { boxesOverlap } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { FragmentBuilder } from "../src/world/builder";
import { CAR_PROPS } from "../src/world/cars";
import { keyOf } from "../src/world/lattice";
import { leaveBadly } from "../src/world/stranded";
import { wearCars } from "../src/world/worn-cars";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const ROLLS = 160;
// Three road cells in a row, with a wall all along above them.
const ROAD = [1, 2, 3].map(x => ({ x, y: 1 }));
const ABOVE = { cells: ROAD.map(({ x }) => ({ x, y: 0 })), sturdy: [{ left: 6, top: 5, right: 24, bottom: 6 }], slight: [], cars: [] };

/**
 * Builds the road.
 *
 * @param car A car parked on it, or none
 * @returns It
 */
function road(car?: string): FragmentBuilder {
  const builder = new FragmentBuilder(catalog);

  ROAD.forEach(cell => builder.ground(cell, 0));

  return car ? builder.placeBase(car, 13, 10.4) : builder;
}

/**
 * Leaves a car badly on a road, under many dice.
 *
 * @param from The road
 * @param kept The tiles kept clear
 * @param above What's above the road
 * @returns The roads
 */
function leave(from: TFragment, kept: readonly TTile[] = [], above: TNeighbor = ABOVE): TFragment[] {
  return Array.from({ length: ROLLS }, (_, roll) => leaveBadly(from, catalog, diceFor(roll, 1), { kept: new Set(kept.map(keyOf)), around: [above] }));
}

/**
 * Lists the cars left badly on some roads.
 *
 * @param roads The roads
 * @returns The cars
 */
function badlyLeft(roads: readonly TFragment[]): TPropPlacement[] {
  return roads.flatMap(({ props }) => props).filter(({ askew }) => askew);
}

/**
 * Finds how near a car's ground is to the wall above.
 *
 * @param car The car
 * @returns How far off it is, in tiles
 */
function offWall(car: TPropPlacement): number {
  return Math.min(...car.askew!.ground.map(({ top }) => top)) - 6;
}

describe("cars left badly", () => {
  it("are now and then left where none is parked, and take the place of one that is", () => {
    const [none, parked] = [leave(road().build()), leave(road("car-pickup-1").build())];

    expect(none.every(({ props }) => props.length <= 1)).toBe(true);
    expect(badlyLeft(none).length).toBeGreaterThan(ROLLS * 0.15);
    expect(badlyLeft(none).length).toBeLessThan(ROLLS * 0.6);
    expect(parked.every(({ props }) => props.length === 1)).toBe(true);
    expect(badlyLeft(parked).length).toBeGreaterThan(badlyLeft(none).length);
    expect(badlyLeft(parked).every(({ name }) => CAR_PROPS.get(name)!.model === "car-pickup")).toBe(true);
  });

  it("ran into the wall, some of them, and are battered or burned out for it, and others are out on the road", () => {
    const cars = badlyLeft(leave(road().build()));
    const crashed = cars.filter(({ worn }) => worn !== undefined);

    expect(crashed.length).toBeGreaterThan(cars.length * 0.25);
    expect(crashed.length).toBeLessThan(cars.length * 0.9);

    for (const car of crashed) {
      expect(offWall(car)).toBeGreaterThan(0.1);
      expect(offWall(car)).toBeLessThan(0.14);
      expect(car.worn).toBeLessThan(SETTINGS.cars.smokes);
    }

    expect(Math.max(...cars.filter(({ worn }) => worn === undefined).map(offWall))).toBeGreaterThan(1);
  });

  it("never stand off the road, or on what's kept clear, or on anything else", () => {
    const kept = [12, 13, 14, 15].flatMap(x => [6, 7].map(y => ({ x, y })));
    const post: TBox = { left: 20, top: 8, right: 21, bottom: 9 };
    const blocked: TFragment = { ...road().build(), walls: [{ x: 20, y: 8 }] };

    for (const car of badlyLeft(leave(blocked, kept))) {
      for (const box of car.askew!.ground) {
        expect(box.left >= 6 && box.right <= 24 && box.top >= 6 && box.bottom <= 12).toBe(true);
        expect([...kept.map(({ x, y }) => ({ left: x, top: y, right: x + 1, bottom: y + 1 })), post].some(other => boxesOverlap(box, other))).toBe(false);
      }
    }
  });

  it("never stand where another crossing's road begins, or before a way in for a car", () => {
    // The wall is open three tiles wide in the middle, but for what sticks out of it.
    const gapped = { ...ABOVE, sturdy: [{ ...ABOVE.sturdy[0]!, right: 13.1 }, { ...ABOVE.sturdy[0]!, left: 15.9 }] };
    const cars = badlyLeft(leave(road().build(), [], gapped)).map(car => car.askew!.ground);

    expect(cars.length).toBeGreaterThan(ROLLS * 0.1);

    for (const ground of cars) {
      expect(ground.every(({ left, right, bottom }) => left >= 7 && right <= 23 && bottom <= 11)).toBe(true);
      // Straight up through the gap, at least the largest car's width.
      const [from, to] = [Math.min(...ground.filter(({ top }) => top < 8).map(({ left }) => left)), Math.max(...ground.filter(({ top }) => top < 8).map(({ right }) => right))];

      expect(to <= 13.7 || from >= 15.3 || from === Infinity, JSON.stringify(ground)).toBe(true);
    }
  });
});

describe("what cars about town have been through", () => {
  const worn = Array.from({ length: 400 }, (_, seed) => wearCars(road("car-truck-1").build(), seed).props[0]!.worn!);

  it("leaves some whole, some dented, some smoking and some burned out", () => {
    const share = (is: (left: number) => boolean): number => worn.filter(is).length / worn.length;

    expect(share(left => left === 1)).toBeGreaterThan(0.25);
    expect(share(left => left === 0)).toBeGreaterThan(0.06);
    expect(share(left => left === 0)).toBeLessThan(0.2);
    expect(share(left => left < 1 && left > SETTINGS.cars.smokes)).toBeGreaterThan(0.3);
    expect(share(left => left > 0 && left <= SETTINGS.cars.smokes)).toBeGreaterThan(0.02);
    expect(share(left => left > 0 && left <= SETTINGS.cars.smokes)).toBeLessThan(0.15);
  });

  it("never has one on fire already", () => {
    const cars = badlyLeft(leave(road().build())).flatMap(car => car.worn ?? []);

    expect([...worn, ...cars].filter(left => left > 0 && left <= SETTINGS.cars.burns)).toEqual([]);
  });

  it("is the same for a seed every time, and left as it was for one that crashed", () => {
    const crashed = badlyLeft(leave(road().build())).find(car => car.worn !== undefined)!;
    const built = road("car-truck-1").build();

    expect(wearCars(built, 7)).toEqual(wearCars(built, 7));
    expect(wearCars({ ...built, props: [crashed] }, 7).props[0]).toMatchObject(crashed);
  });
});
