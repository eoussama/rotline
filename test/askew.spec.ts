import type { TFragment, TPropPlacement } from "../src/core/fragment";
import type { TTile } from "../src/core/grid";
import type { TPropSpec, TTilesetTile } from "../src/core/props";
import type { TBox } from "../src/core/vec";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { baseParts, propBase, propCatalog, SOLID_COVER, tileCover } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { boxesOverlap, boxMiddle, distance } from "../src/core/vec";
import { Ways } from "../src/core/ways";
import { leaveAskew } from "../src/world/askew";
import { FragmentBuilder } from "../src/world/builder";
import { CAR_PROPS } from "../src/world/cars";
import { TownPlan } from "../src/world/plan";
import { isAslant } from "../src/world/stranded";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "7", "ZZZZZZ", "line", "horde", "2048", "QWERTY"];
const NODES = [-3, -2, -1, 0, 1, 2, 3].flatMap(y => [-3, -2, -1, 0, 1, 2, 3].map(x => ({ x, y })));
const TOWNS = SEEDS.map(text => [text, townOf(text)] as const);

/**
 * Builds the middle of a seed's town.
 *
 * @param text The seed
 * @param nodes The crossings, in the order they're built
 * @returns Its fragments
 */
function townOf(text: string, nodes = NODES): TFragment[] {
  const plan = new TownPlan(seedOf(text)!.value, catalog);

  return [...plan.start(), ...nodes.flatMap(node => plan.build(node))];
}

/**
 * Lists the cars in some fragments that aren't wrecks.
 *
 * @param fragments The fragments
 * @returns The cars
 */
function carsIn(fragments: readonly TFragment[]): TPropPlacement[] {
  return fragments.flatMap(({ props }) => props).filter(({ name }) => CAR_PROPS.has(name));
}

/**
 * Finds what a prop is.
 *
 * @param placement The prop
 * @returns What it is
 */
function specOf(placement: TPropPlacement): TPropSpec {
  return catalog.get(placement.name)!;
}

/**
 * Finds the ground a prop takes up.
 *
 * @param placement The prop
 * @returns The boxes, in tiles, none for one that takes up none
 */
function groundOf(placement: TPropPlacement): readonly TBox[] {
  const spec = specOf(placement);
  const base = spec.solid ? propBase(spec, placement.image) : null;

  return placement.askew?.ground ?? (base ? baseParts(spec, base) : []);
}

/**
 * Finds the ground a tile covers.
 *
 * @param tile The tile
 * @returns The box, in tiles
 */
function boxOf(tile: TTile): TBox {
  return { left: tile.x, top: tile.y, right: tile.x + 1, bottom: tile.y + 1 };
}

describe("cars parked in town", () => {
  it("stand a little askew, most of them, to either side", () => {
    const cars = TOWNS.flatMap(([, town]) => carsIn(town));
    const turns = cars.flatMap(({ askew }) => askew ? [askew.turn] : []);

    expect(cars.length).toBeGreaterThan(100);
    expect(turns.length / cars.length).toBeGreaterThan(0.45);
    expect(turns.length / cars.length).toBeLessThan(0.9);

    for (const way of [-1, 1]) {
      expect(turns.filter(turn => Math.sign(turn) === way).length / turns.length).toBeGreaterThan(0.35);
    }

    // Half of what's between two of a car's pictures, so none seems to turn as it's driven off.
    expect(Math.max(...turns.map(Math.abs))).toBeLessThan(Math.PI / 32);
  });

  it("stand the same in a seed's town whichever way it's grown", () => {
    const [once, again] = [NODES, NODES.toReversed()].map(nodes => new Set(carsIn(townOf("K3F9QZ", nodes)).map(car => JSON.stringify(car))));

    expect(once!.size).toBeGreaterThan(10);
    expect(again).toEqual(once);
  });

  it.each(TOWNS)("never reach into anything else in %s", (_, town) => {
    const props = town.flatMap(fragment => fragment.props);
    const tiles = town.flatMap(({ walls, shut = [], player, doors, windows, stations, perks, boxes, terminals, traps, barrels }) => [
      ...walls,
      ...shut,
      ...player ? [player] : [],
      ...doors.flatMap(door => [...door.tiles, ...(door.windows ?? []).flatMap(window => window.tiles)]),
      ...windows.flatMap(window => window.tiles),
      ...[...stations, ...perks].map(({ tile }) => tile),
      ...boxes,
      ...terminals,
      ...traps.flatMap(trap => trap.tiles),
      ...barrels,
    ]).map(boxOf);

    for (const car of carsIn(town).filter(({ askew }) => askew)) {
      const others = [...props.filter(prop => prop !== car).flatMap(groundOf), ...tiles];

      for (const box of groundOf(car)) {
        expect(others.filter(other => boxesOverlap(box, other)), `${car.name} at ${box.left}, ${box.top}`).toEqual([]);
      }
    }
  });

  it.each(TOWNS)("never close a way in %s when they're left badly, on foot or for a car", (_, town) => {
    for (const fragment of town) {
      const cells = fragment.ground.map(({ cell }) => cell);

      // Only those point aslant.
      for (const car of carsIn([fragment]).filter(({ name }) => isAslant(CAR_PROPS.get(name)!.faces))) {
        const others = fragment.props.filter(prop => prop !== car);
        const sturdy = others.filter(prop => !specOf(prop).low);

        expect(new Ways(cells, others.flatMap(groundOf), 1).leftOpen(groundOf(car)), JSON.stringify(cells[0])).toBe(true);
        expect(new Ways(cells, sturdy.flatMap(groundOf), 2.5).leftOpen(groundOf(car)), JSON.stringify(cells[0])).toBe(true);
      }
    }
  });
});

describe("leaving a car askew", () => {
  /**
   * Leaves a pickup across an open lot under many seeds, with other things in the lot.
   *
   * @param add Adds them
   * @returns How it's left, under each
   */
  function leave(add: (lot: FragmentBuilder) => unknown = () => null): TPropPlacement[] {
    const lot = new FragmentBuilder(catalog, { x: 0, y: 0 });

    [0, 1, 2].forEach(y => [0, 1, 2].forEach(x => lot.ground({ x, y }, 0)));
    lot.placeBase("car-pickup-1", 6, 7);
    add(lot);

    return Array.from({ length: 60 }, (_, seed) => carsIn([leaveAskew(lot.build(), catalog, seed)])[0]!);
  }

  const { left, top, right, bottom } = propBase(catalog.get("car-pickup-1")!, new FragmentBuilder(catalog).placeBase("car-pickup-1", 6, 7).build().props[0]!.image)!;
  const row = (y: number): TTile[] => Array.from({ length: Math.ceil(right) - Math.floor(left) }, (_, index) => ({ x: Math.floor(left) + index, y }));

  it("turns it about its middle where there's room", () => {
    const cars = leave();

    expect(cars.filter(({ askew }) => askew).length).toBeGreaterThan(40);

    for (const car of cars) {
      const ground = groundOf(car);
      const middle = boxMiddle({ left: Math.min(...ground.map(box => box.left)), top: ground[0]!.top, right: Math.max(...ground.map(box => box.right)), bottom: ground.at(-1)!.bottom });

      expect(distance(middle, boxMiddle(propBase(specOf(car), car.image)!))).toBeLessThan(0.01);
    }
  });

  it("moves it off a wall right beside it, and leaves it straight between two", () => {
    const [above, below] = [Math.floor(top - 0.01), Math.ceil(bottom)];
    const [beside, between] = [leave(lot => lot.wall(row(above))), leave(lot => lot.wall(row(above)).wall(row(below)))];

    for (const { askew } of beside) {
      expect(Math.min(...(askew?.ground ?? []).map(box => box.top), Infinity)).toBeGreaterThan(above + 1);
    }

    expect(between.filter(({ askew }) => askew)).toEqual([]);
  });

  it("shuts no tile zombies walked past its end, where that leaves them no way by", () => {
    const wide = right - left;
    const [end, rows] = [20, Array.from({ length: 12 }, (_, y) => ({ x: 22, y: y + 2 }))];
    // It reaches a little into the tile it ends in, though not enough to shut it.
    const lot = new FragmentBuilder(catalog, { x: 0, y: 0 });

    [0, 1, 2, 3].forEach(y => [0, 1, 2, 3].forEach(x => lot.ground({ x, y }, 0)));
    lot.placeBase("car-pickup-1", end + 0.28 - wide, 7).wall(rows);

    const cars = Array.from({ length: 80 }, (_, seed) => carsIn([leaveAskew(lot.build(), catalog, seed)])[0]!);

    expect(cars.filter(({ askew }) => askew).length).toBeGreaterThan(20);

    for (const car of cars) {
      expect(rows.some(({ y }) => tileCover(groundOf(car), { x: end, y }) >= SOLID_COVER)).toBe(false);
    }
  });

  it("leaves wrecks and all that isn't a car as they were", () => {
    const lot = new FragmentBuilder(catalog, { x: 0, y: 0 }).ground({ x: 0, y: 0 }, 0).placeBase("car-truck-burnt-0", 1, 1).build();

    expect(leaveAskew(lot, catalog, 5)).toBe(lot);
  });
});
