import { describe, expect, it } from "vitest";

import { isSolid, nearestTiles, parseMap, reachPoint, tileAt, tileCenter } from "../src/core/grid";
import { TEST_ROOM } from "./fixtures/test-room";



describe("parseMap", () => {
  const { grid, playerSpawn, enemySpawns } = parseMap(["#####", "#P.S#", "#####"], 32);

  it("reads the size, walls and marked tiles", () => {
    expect(grid.width).toBe(5);
    expect(grid.height).toBe(3);
    expect(isSolid(grid, 0, 0)).toBe(true);
    expect(isSolid(grid, 2, 1)).toBe(false);
    expect(playerSpawn).toEqual({ x: 1, y: 1 });
    expect(enemySpawns).toEqual([{ x: 3, y: 1 }]);
  });

  it("treats marked tiles as floor and everything outside the grid as solid", () => {
    expect(isSolid(grid, 1, 1)).toBe(false);
    expect(isSolid(grid, 3, 1)).toBe(false);
    expect(isSolid(grid, -1, 1)).toBe(true);
    expect(isSolid(grid, 5, 1)).toBe(true);
  });

  it("rejects ragged rows, unknown tiles and missing spawns", () => {
    expect(() => parseMap(["#P#", "#S"], 32)).toThrow();
    expect(() => parseMap(["#PX#", "#S.#"], 32)).toThrow();
    expect(() => parseMap(["#..#", "#S.#"], 32)).toThrow();
    expect(() => parseMap(["#P.#", "#..#"], 32)).toThrow();
  });

  it("parses the test room", () => {
    const room = parseMap(TEST_ROOM.rows, 32);

    expect(room.enemySpawns.length).toBeGreaterThan(0);
    expect(isSolid(room.grid, room.playerSpawn.x, room.playerSpawn.y)).toBe(false);
  });
});

describe("tile conversions", () => {
  const { grid } = parseMap(["#####", "#P.S#", "#####"], 32);

  it("finds the tile under a world position", () => {
    expect(tileAt(grid, { x: 70, y: 40 })).toEqual({ x: 2, y: 1 });
  });

  it("finds a tile's center", () => {
    expect(tileCenter(grid, { x: 2, y: 1 })).toEqual({ x: 80, y: 48 });
  });

  it("reaches something from where it's drawn across and its tile's middle down", () => {
    expect(reachPoint(grid, { x: 2, y: 1 }, 64)).toEqual({ x: 64, y: 48 });
  });
});

describe("nearestTiles", () => {
  it("keeps the tiles nearest a tile, nearest first", () => {
    const tiles = [{ x: 10, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 5 }, { x: 3, y: 0 }];

    expect(nearestTiles(tiles, { x: 0, y: 0 }, 2)).toEqual([{ x: 1, y: 1 }, { x: 3, y: 0 }]);
    expect(nearestTiles(tiles, { x: 0, y: 0 }, 10)).toHaveLength(4);
  });
});
