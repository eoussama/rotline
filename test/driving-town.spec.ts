import type { TCarBuild, TDriverAsks, TMotion, TRoad } from "../src/core/driving";
import type { TBox } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { VEHICLE_IDS, VEHICLES } from "../src/content/vehicles";
import { carGround, driveCar } from "../src/core/driving";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { seededRandom } from "../src/core/random";
import { seedOf } from "../src/core/seed";
import { boxAround, boxesOverlap, length, sub, wayOf } from "../src/core/vec";
import { Level } from "../src/systems/level";
import { WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { CATALOG } from "./open-ground";



const TILES = WORLD_CELLS * CELL_TILES;
const TILE = 32;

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
 * Lists the ground a car takes up, but for its very edges, which are rounded off at the corners.
 *
 * @param motion How it stands
 * @param size How long and wide it is
 * @returns The ground
 */
function insideOf(motion: TMotion, size: TCarBuild["size"]): TBox[] {
  return carGround(motion, { length: size.length - 18, width: size.width - 18 });
}

describe("a car driven about a town", () => {
  it.each(["rot", "K3F9QZ", "harbor"])("never gets into or past a wall, a shut door, a barricade or anything standing in %s", (seed) => {
    const level = town(seed);
    const random = seededRandom(seedOf(seed)!.value);
    const road: TRoad = { hold: 1, blocks: area => level.roadblocks(area, -1) };
    let went = 0;

    for (const id of VEHICLE_IDS) {
      const { build } = VEHICLES[id];

      for (const frame of [1 / 60, 0.1]) {
        const { data: { playerSpawn: start } } = level;
        let motion: TMotion = { at: start, heading: 0, velocity: { x: 0, y: 0 }, spin: 0 };
        let asked: TDriverAsks = { move: { x: 1, y: 0 }, handbrake: false };

        // Out of the start's yard, onto the street.
        for (let tries = 0; insideOf(motion, { length: build.size.length + 30, width: build.size.width + 30 }).some(box => road.blocks(box).length > 0); tries++) {
          const way = wayOf(random() * Math.PI * 2);

          motion = { ...motion, at: { x: start.x + way.x * (tries * 4), y: start.y + way.y * (tries * 4) } };
        }

        for (let time = 0; time < 24; time += frame) {
          if (random() < frame * 1.2) {
            asked = { move: wayOf(random() * Math.PI * 2), handbrake: random() < 0.25 };
          }

          const next = driveCar(motion, asked, build, road, frame).motion;

          const near = road.blocks(boxAround(next.at, build.size.length));
          const isIn = insideOf(next, build.size).some(box => near.some(block => boxesOverlap(block, box)));

          if (isIn || !level.clearBetween(motion.at, next.at)) {
            expect.fail(`${id} at ${next.at.x}, ${next.at.y}`);
          }

          went += length(sub(next.at, motion.at));
          motion = next;
        }
      }
    }

    expect(went).toBeGreaterThan(4000);
  });
});
