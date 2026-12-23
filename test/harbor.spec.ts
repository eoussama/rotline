import type { TTilesetTile } from "../src/core/props";
import type { TNode, TWay } from "../src/world/lattice";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PART_IDS } from "../src/content/getaway";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { createLevelState, moverGrid, openDoor, regionOf } from "../src/core/level";
import { propCatalog } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { distance } from "../src/core/vec";
import { harborOf, hullOf, inWake } from "../src/world/harbor";
import { keyOf, nodeCell, ringOf, WAYS, WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { Streets } from "../src/world/streets";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "7", "ash", "bay", "crow", "harbor", "QWERTY"];

/**
 * Walks the streets out from the start, through every door, to the crossings a player can get to.
 *
 * @param streets The town's streets
 * @returns The crossings, by key
 */
function reachable(streets: Streets): Set<string> {
  const start: TNode = { x: 0, y: 0 };
  const seen = new Set([keyOf(start)]);
  const queue = [start];

  for (let at = queue.pop(); at; at = queue.pop()) {
    for (const way of Object.keys(WAYS) as TWay[]) {
      const street = streets.street(at, way);
      const next = { x: at.x + WAYS[way].x, y: at.y + WAYS[way].y };

      if ((street === "free" || street === "gated") && ringOf(next) <= 12 && !seen.has(keyOf(next))) {
        seen.add(keyOf(next));
        queue.push(next);
      }
    }
  }

  return seen;
}

describe.each(SEEDS)("the harbor of seed %s", (text) => {
  const seed = seedOf(text)!.value;
  const streets = new Streets(seed);
  const harbor = harborOf(seed, streets);

  it("is the same every time", () => {
    expect(harborOf(seed, new Streets(seed))).toEqual(harbor);
  });

  it("stands where the player can walk, with every part somewhere else they can", () => {
    const walked = reachable(streets);

    expect(walked.has(keyOf(harbor.node))).toBe(true);
    expect(harbor.parts.map(({ part }) => part).sort()).toEqual([...PART_IDS].sort());

    for (const [index, { node }] of harbor.parts.entries()) {
      expect(walked.has(keyOf(node))).toBe(true);
      expect(ringOf(node)).toBeGreaterThan(0);

      for (const other of harbor.parts.slice(index + 1)) {
        expect(Math.abs(node.x - other.node.x) + Math.abs(node.y - other.node.y)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("asks about a good run's worth of doors", () => {
    expect(harbor.doors).toBeGreaterThanOrEqual(6000);
    expect(harbor.doors).toBeLessThanOrEqual(9000);
  });

  it("floats the boat right off the pier, over the sea, with open water ahead", () => {
    const { pier, boat, board, heading } = harbor;
    const cell = { x: Math.floor(boat.x / CELL_TILES), y: Math.floor(boat.y / CELL_TILES) };
    const hull = hullOf(harbor);

    expect(keyOf({ x: Math.floor(board.x / CELL_TILES), y: Math.floor(board.y / CELL_TILES) })).toBe(keyOf(pier));
    expect(distance(boat, board)).toBeLessThan(5);

    for (const x of [hull.left, hull.right]) {
      for (const y of [hull.top, hull.bottom]) {
        const under = { x: Math.floor(x / CELL_TILES), y: Math.floor(y / CELL_TILES) };

        expect(keyOf(under)).not.toBe(keyOf(pier));
        expect(streets.use(under).kind).toBe("sea");
      }
    }

    for (let ahead = 0; ahead < 4; ahead++) {
      const next = { x: cell.x + heading * ahead, y: cell.y };

      expect(streets.use(next).kind).toBe("sea");
      expect(inWake(harbor, next)).toBe(true);
    }
  });
});

describe("a town with a harbor", () => {
  it("is the town without one everywhere else around the start", () => {
    const seed = seedOf("rot")!.value;
    const [plain, withBoat] = [new TownPlan(seed, catalog), new TownPlan(seed, catalog, undefined, true)];

    expect(plain.harbor).toBeNull();
    expect(JSON.stringify(withBoat.build({ x: 0, y: 0 }))).toBe(JSON.stringify(plain.build({ x: 0, y: 0 })));
  });

  it("runs its pier out as ground the player walks", () => {
    const plan = new TownPlan(seedOf("rot")!.value, catalog, undefined, true);
    const harbor = plan.harbor!;
    const ground = plan.build(harbor.node).flatMap(fragment => fragment.ground.map(({ cell }) => keyOf(cell)));

    expect(ground).toContain(keyOf(harbor.pier));
    expect(ground).toContain(keyOf(nodeCell(harbor.node)));
  });

  it.each(SEEDS.slice(0, 5))("lets the player walk to every part and on board once the doors are open, in seed %s", (text) => {
    const plan = new TownPlan(seedOf(text)!.value, catalog, undefined, true);
    const { node, board, parts } = plan.harbor!;
    const reach = Math.max(...[node, ...parts.map(part => part.node)].map(ringOf)) + 1;
    const growing = createLevel(WORLD_CELLS * CELL_TILES, WORLD_CELLS * CELL_TILES, 32);
    const around = Array.from({ length: (reach * 2 + 1) ** 2 }, (_, index) => ({ x: (index % (reach * 2 + 1)) - reach, y: Math.floor(index / (reach * 2 + 1)) - reach })).filter(found => ringOf(found) <= reach && plan.streets.land.holds(found));

    for (const fragment of [...plan.start(), ...around.flatMap(found => plan.build(found))]) {
      addFragment(growing, fragment, catalog);
    }

    const { level } = growing;
    const open = level.doors.reduce((state, door) => openDoor(state, door), createLevelState(level));
    const ground = regionOf(moverGrid(level, open, "player"), level.playerSpawn);

    for (const { x, y } of [board, ...parts.map(({ tile }) => tile)]) {
      expect(ground.has(Math.floor(y) * level.grid.width + Math.floor(x))).toBe(true);
    }
  });
});
