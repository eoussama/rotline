import { describe, expect, it } from "vitest";

import { computeFlowField, flowDirection, flowDistance } from "../src/core/flow-field";
import { parseMap } from "../src/core/grid";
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

describe("computeFlowField toward several targets", () => {
  it("leads each tile to the nearest target", () => {
    const { grid } = parseMap([
      "##########",
      "#........#",
      "#S..P....#",
      "##########",
    ], 32);
    const field = computeFlowField(grid, [{ x: 1, y: 1 }, { x: 8, y: 1 }]);

    expect(flowDistance(grid, field, { x: 2, y: 1 })).toBe(flowDistance(grid, field, { x: 7, y: 1 }));
    expect(flowDirection(grid, field, { x: 2, y: 1 }).x).toBeLessThan(0);
    expect(flowDirection(grid, field, { x: 7, y: 1 }).x).toBeGreaterThan(0);
  });
});
