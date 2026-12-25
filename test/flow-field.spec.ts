import type { TFlowField } from "../src/core/flow-field";
import type { TGrid, TTile } from "../src/core/grid";

import { describe, expect, it } from "vitest";

import { computeFlowField, flowDirection, flowDistance, stillFlows } from "../src/core/flow-field";
import { isSolid, parseMap } from "../src/core/grid";
import { seededRandom } from "../src/core/random";
import { TEST_ROOM } from "./fixtures/test-room";



/**
 * Follows the flow field from a tile until it stops moving.
 *
 * @param rows The map
 * @param from The starting tile
 * @param from.x The starting column
 * @param from.y The starting row
 * @returns The tile where the walk ends and the number of steps taken
 */
function walk(rows: readonly string[], from: { x: number; y: number }) {
  const { grid, playerSpawn } = parseMap(rows, 32);
  const field = computeFlowField(grid, playerSpawn);
  let tile = from;
  let steps = 0;

  for (; steps < 1000; steps++) {
    const direction = flowDirection(grid, field, tile);

    if (direction.x === 0 && direction.y === 0) {
      break;
    }

    tile = { x: tile.x + Math.sign(Math.round(direction.x * 2)), y: tile.y + Math.sign(Math.round(direction.y * 2)) };
  }

  return { tile, steps, target: playerSpawn };
}

describe("computeFlowField", () => {
  it("measures walking distance around walls", () => {
    const { grid, playerSpawn } = parseMap([
      "#######",
      "#P#..S#",
      "#.#.###",
      "#...###",
      "#######",
    ], 32);
    const field = computeFlowField(grid, playerSpawn);

    expect(flowDistance(grid, field, playerSpawn)).toBe(0);
    expect(flowDistance(grid, field, { x: 1, y: 2 })).toBe(1);
    // Around the wall: down, diagonal, right, diagonal, up, right, right.
    expect(flowDistance(grid, field, { x: 5, y: 1 })).toBeGreaterThan(4);
  });

  it("covers no longer a walk than its reach, leaving tiles past it with no way", () => {
    const { grid, playerSpawn } = parseMap([
      "##########",
      "#P......S#",
      "##########",
    ], 32);
    const field = computeFlowField(grid, playerSpawn, undefined, 3);

    expect(flowDistance(grid, field, { x: 4, y: 1 })).toBe(3);
    expect(flowDistance(grid, field, { x: 5, y: 1 })).toBe(Infinity);
    expect(flowDirection(grid, field, { x: 6, y: 1 })).toEqual({ x: 0, y: 0 });
  });

  it("breaks through a wall the player built only when the way round is longer", () => {
    // The player's room opens at the bottom; a wall they built closes the top gap, in column 4.
    const { grid, playerSpawn } = parseMap([
      "##########",
      "#P......S#",
      "#...#....#",
      "#...#....#",
      "#........#",
      "##########",
    ], 32);
    const wall = 1 * grid.width + 4;
    const beside = { x: 5, y: 1 };
    const way = (toll: number): number => flowDirection(grid, computeFlowField(grid, playerSpawn, undefined, undefined, new Map([[wall, toll]])), beside).x;

    expect(way(1)).toBeLessThan(0);
    // The way round by the bottom is about six tiles longer, so a tougher wall turns them that way.
    expect(way(30)).toBeGreaterThanOrEqual(0);
    expect(flowDistance(grid, computeFlowField(grid, playerSpawn, undefined, undefined, new Map([[wall, 30]])), beside)).toBeLessThan(30);
  });

  it("goes through what the player built when it closes every way", () => {
    const { grid, playerSpawn } = parseMap(["########", "#P....S#", "########"], 32);
    const field = computeFlowField(grid, playerSpawn, undefined, undefined, new Map([[grid.width + 3, 20]]));

    expect(flowDistance(grid, field, { x: 5, y: 1 })).toBeCloseTo(24);
    expect(flowDirection(grid, field, { x: 5, y: 1 }).x).toBeLessThan(0);
  });

  it("leads every walker to the target", () => {
    const result = walk([
      "#########",
      "#P.....##",
      "#####..##",
      "#S.....##",
      "#########",
    ], { x: 1, y: 3 });

    expect(result.tile).toEqual(result.target);
  });

  it("never cuts a wall corner diagonally", () => {
    const { grid, playerSpawn } = parseMap([
      "####",
      "#P##",
      "##S#",
      "####",
    ], 32);
    const field = computeFlowField(grid, playerSpawn);

    expect(flowDistance(grid, field, { x: 2, y: 2 })).toBe(Infinity);
    expect(flowDirection(grid, field, { x: 2, y: 2 })).toEqual({ x: 0, y: 0 });
  });

  it("reaches the player from every spawn in the test room", () => {
    const { grid, playerSpawn, enemySpawns } = parseMap(TEST_ROOM.rows, 32);
    const field = computeFlowField(grid, playerSpawn);

    for (const spawn of enemySpawns) {
      expect(flowDistance(grid, field, spawn)).toBeLessThan(Infinity);
      expect(walk(TEST_ROOM.rows, spawn).tile).toEqual(playerSpawn);
    }
  });

  it("gives the same field when it reuses an earlier one's buffers", () => {
    const { grid, playerSpawn, enemySpawns } = parseMap(TEST_ROOM.rows, 32);
    const [elsewhere] = enemySpawns;
    const reused = computeFlowField(grid, playerSpawn, computeFlowField(grid, elsewhere ?? playerSpawn));
    const fresh = computeFlowField(grid, playerSpawn);

    expect([...reused.distance]).toEqual([...fresh.distance]);
    expect([...reused.directionX]).toEqual([...fresh.directionX]);
    expect([...reused.directionY]).toEqual([...fresh.directionY]);
  });
});

describe("the shortest walk", () => {
  /**
   * Works out how far every tile is from one the slow way: over and over, till nothing gets any closer.
   *
   * @param grid The grid
   * @param target The tile
   * @param tolls What crossing some tiles costs on top, in tiles
   * @returns How far each is, in tiles
   */
  function plainly(grid: TGrid, target: TTile, tolls: ReadonlyMap<number, number>): number[] {
    const far = grid.solid.map(() => Infinity);
    const steps = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0);

    far[target.y * grid.width + target.x] = 0;

    for (let closer = true; closer;) {
      closer = false;

      for (const [index, from] of far.entries()) {
        const [x, y] = [index % grid.width, Math.floor(index / grid.width)];

        for (const { dx, dy } of from === Infinity ? [] : steps) {
          const diagonal = dx !== 0 && dy !== 0;
          const past = [[x, y], [x + dx, y], [x, y + dy], [x + dx, y + dy]] as const;
          const next = (y + dy) * grid.width + x + dx;
          const walk = from + (tolls.get(index) ?? 0) + (diagonal ? 1.4 : 1);
          const open = diagonal ? past.every(([column, row]) => !isSolid(grid, column, row) && !tolls.has(row * grid.width + column)) : !isSolid(grid, x + dx, y + dy);

          if (open && walk < far[next]! - 1e-9) {
            far[next] = walk;
            closer = true;
          }
        }
      }
    }

    return far;
  }

  it("is what it finds from everywhere, whatever stands in the way and wherever it takes breaking through", () => {
    const random = seededRandom(7);
    let reuse: TFlowField | undefined;

    for (let round = 0; round < 12; round++) {
      const grid: TGrid = { width: 24, height: 18, tileSize: 32, solid: Array.from({ length: 24 * 18 }, (_, index) => index !== 200 && random() < 0.3) };
      const tolls = new Map(Array.from({ length: round * 5 }, () => [Math.floor(random() * 24 * 18), 0.5 + random() * 20] as const));
      const target = { x: 200 % 24, y: Math.floor(200 / 24) };

      reuse = computeFlowField(grid, target, reuse, undefined, tolls);

      for (const [index, far] of plainly(grid, target, tolls).entries()) {
        expect(flowDistance(grid, reuse, { x: index % 24, y: Math.floor(index / 24) }), `${round}: ${index}`).toBeCloseTo(far, 6);
      }
    }
  });
});

describe("stillFlows", () => {
  const ROOM = [
    "###########",
    "#P..#....S#",
    "#...#.....#",
    "#...#.....#",
    "###########",
  ];

  /**
   * Checks whether the way to the player still holds once some tiles changed.
   *
   * @param rows The map as it became
   * @param reach How long a walk the way covers, in tiles
   * @returns Whether it does
   */
  function holds(rows: readonly string[], reach?: number): boolean {
    const { grid, playerSpawn } = parseMap(ROOM, 32);

    return stillFlows(computeFlowField(grid, playerSpawn, undefined, reach), grid, parseMap(rows, 32).grid);
  }

  it("holds where only ground the way never led to changed", () => {
    expect(holds(ROOM)).toBe(true);
    expect(holds(ROOM.map((row, y) => y === 2 ? "#...#.##..#" : row))).toBe(true);
    expect(holds(ROOM.map((row, y) => y === 3 ? "#..##.....#" : row), 1)).toBe(true);
  });

  it("doesn't once ground on the way is blocked, or a wall beside it opens", () => {
    expect(holds(ROOM.map((row, y) => y === 2 ? "#.#.#.....#" : row))).toBe(false);
    expect(holds(ROOM.map((row, y) => y === 2 ? "#.........#" : row))).toBe(false);
  });

  it("doesn't for someone who stood where nothing gets, once something does", () => {
    const { grid } = parseMap(ROOM, 32);
    const field = computeFlowField(grid, { x: 4, y: 2 });

    expect(field.touched).toEqual([]);
    expect(stillFlows(field, grid, grid)).toBe(true);
    expect(stillFlows(field, grid, parseMap(ROOM.map((row, y) => y === 2 ? "#.........#" : row), 32).grid)).toBe(false);
  });
});
