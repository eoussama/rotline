import type { TCarBuild, TCarPose, TDriverAsks, TGiving, TMotion, TRoad } from "../src/core/driving";
import type { TBox } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, vehicleOf } from "../src/content/vehicles";
import { carGround, driveCar, offCar } from "../src/core/driving";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { seededRandom } from "../src/core/random";
import { seedOf } from "../src/core/seed";
import { boxAround, boxesOverlap, boxMiddle, length, sub, wayOf } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { Level } from "../src/systems/level";
import { streetOf } from "../src/systems/road";
import { WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { CATALOG } from "./open-ground";



/** Driving through three towns takes longer than a spec may by default on a busy machine. */
const PATIENCE = 30000;
const TILES = WORLD_CELLS * CELL_TILES;
const TILE = 32;
const EVERY = 2;

/**
 * Builds a seed's town as far as the crossings next to the start, every door shut.
 *
 * @param text The seed
 * @returns The town
 */
function town(text: string): Level {
  const plan = new TownPlan(seedOf(text)!.value, CATALOG);
  const growing = createLevel(TILES, TILES, TILE);
  const near = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({ x, y })));

  for (const fragment of [...plan.start(), ...near.flatMap(node => plan.reach(node))]) {
    addFragment(growing, fragment, CATALOG);
  }

  return new Level(growing.level);
}

/**
 * Finds how deep in a car's body something stands, at its edge, over the ground.
 *
 * @param pose How the car stands
 * @param size How long and wide it is
 * @param box What stands there
 * @returns How deep, or nothing when it's clear of it
 */
function sunk(pose: TCarPose, size: TCarBuild["size"], box: TBox): number {
  const reach = boxAround(pose.at, size.length);
  const [left, top, right, bottom] = [Math.max(box.left, reach.left), Math.max(box.top, reach.top), Math.min(box.right, reach.right), Math.min(box.bottom, reach.bottom)];
  const [across, down] = [Math.ceil((right - left) / EVERY), Math.ceil((bottom - top) / EVERY)];
  const edge = [
    ...Array.from({ length: across + 1 }, (_, index) => left + ((right - left) * index) / across).flatMap(x => [{ x, y: top }, { x, y: bottom }]),
    ...Array.from({ length: down + 1 }, (_, index) => top + ((bottom - top) * index) / down).flatMap(y => [{ x: left, y }, { x: right, y }]),
  ];

  return Math.max(0, ...edge.map((point) => {
    const { x, y } = offCar(pose, point);

    return Math.min(size.length / 2 - Math.abs(x), size.width / 2 - Math.abs(y));
  }));
}

describe("a car driven about a town", () => {
  it.each(["rot", "K3F9QZ", "harbor"])("never gets into or past a wall, a shut door, a barricade or a post in %s, whatever loose things it sends flying", (seed) => {
    const level = town(seed);
    const random = seededRandom(seedOf(seed)!.value);
    const things: Readonly<Record<string, { readonly rammed: Pick<TGiving, "costs" | "holds"> }>> = SETTINGS.carry.things;
    const loose = [...level.props].filter(({ prop }) => prop in things);
    const flown = new Set<number>();
    const { hold, around } = streetOf(level, [], false, area => loose
      .filter(({ id, box }) => !flown.has(id) && boxesOverlap(box, area))
      .map(({ id, prop, box }) => ({
        what: box,
        box,
        ...things[prop]!.rammed,
        give: () => {
          flown.add(id);
          level.liftProp(id);
        },
      })));

    // Cars that stay where the town parked them stop it as walls do.
    const road: TRoad = { hold, around: area => ({ ...around(area, []), cars: [] }) };
    let [went, deepest] = [0, 0];

    for (const id of VEHICLE_IDS) {
      for (const [frame, armored] of [[1 / 60, false], [0.1, false], [1 / 60, true]] as const) {
        const { build } = vehicleOf({ make: id, armored });
        const { data: { playerSpawn: start } } = level;
        let motion: TMotion = { at: start, heading: 0, velocity: { x: 0, y: 0 }, spin: 0, fuel: 1 };
        let asked: TDriverAsks = { move: { x: 1, y: 0 }, keys: false, handbrake: false };

        // Out of the start's yard, onto the street.
        for (let tries = 0; carGround(motion, { length: build.size.length + 30, width: build.size.width + 30 }).some(box => road.around(box).blocks.some(block => boxesOverlap(block, box))); tries++) {
          const way = wayOf(random() * Math.PI * 2);

          motion = { ...motion, at: { x: start.x + way.x * (tries * 4), y: start.y + way.y * (tries * 4) } };
        }

        for (let time = 0; time < 16; time += frame) {
          if (random() < frame * 1.2) {
            asked = { move: wayOf(random() * Math.PI * 2), keys: random() < 0.5, handbrake: random() < 0.25 };
          }

          const { motion: next, rammed } = driveCar(motion, asked, build, road, frame);

          rammed.forEach(({ thing, sent }) => thing.give(sent, -1));

          const near = road.around(boxAround(next.at, build.size.length)).blocks;

          deepest = Math.max(deepest, ...near.map(block => sunk(next, build.size, block)));

          if (!level.clearBetween(motion.at, next.at)) {
            expect.fail(`${id} went through something at ${next.at.x}, ${next.at.y}`);
          }

          went += length(sub(next.at, motion.at));
          motion = next;
        }
      }
    }

    // Its corners are rounded off by about that much.
    expect(deepest).toBeLessThan(6);
    expect(went).toBeGreaterThan(2500);
    expect(flown.size).toBeGreaterThan(0);
  }, PATIENCE);

  it("knocks aside what lies about, which then is in no one's way", () => {
    const level = town("rot");
    const cone = [...level.props].find(({ prop }) => prop === "cone")!;
    const at = boxMiddle(cone.box);
    const street = streetOf(level, [], false, () => [{ what: cone, box: cone.box, ...SETTINGS.carry.things.cone.rammed, give: () => level.liftProp(cone.id) }]);

    expect(street.around(boxAround(at, 4), []).blocks).toEqual([]);
    expect(streetOf(level, [], false, () => []).around(boxAround(at, 4), []).blocks).toEqual([cone.box]);
  });
});
