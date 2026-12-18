import type { TGrid, TTile } from "../src/core/grid";
import type { TLevelState } from "../src/core/level";
import type { TTiledMap, TTiledTileset } from "../src/core/tiled";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { isSolid } from "../src/core/grid";
import { activeSpawns, createLevelState, moverGrid, openDoor, regionOf } from "../src/core/level";
import { parseTiledMap } from "../src/core/tiled";



/**
 * Reads a JSON file from the maps folder.
 *
 * @param name The file name
 * @returns The parsed JSON
 */
function readMapFile<T>(name: string): T {
  return JSON.parse(readFileSync(`public/maps/${name}`, "utf8")) as T;
}

const map = readMapFile<TTiledMap & { tilesets: { firstgid: number; source: string }[] }>("town.tmj");
// The tilesets as the game sees them, from the files the map refers to.
const tilesets: TTiledTileset[] = map.tilesets.map(({ firstgid, source }) => ({ firstgid, tiles: readMapFile<{ tiles?: TTiledTileset["tiles"] }>(source).tiles ?? [] }));
const level = parseTiledMap(map, 32, tilesets);

/**
 * Lists the spawns zombies can reach the player from.
 *
 * @param state The level state
 * @returns The spawn tiles
 */
function active(state: TLevelState): TTile[] {
  return activeSpawns(level, state, level.playerSpawn);
}

/**
 * Checks whether a tile is open ground with open ground beside it.
 *
 * @param grid The grid
 * @param tile The tile
 * @returns Whether a neighbor is open
 */
function besideFloor(grid: TGrid, tile: TTile): boolean {
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => !isSolid(grid, tile.x + dx, tile.y + dy));
}

describe("the town map", () => {
  it("is walled by its props", () => {
    expect(level.grid.solid.filter(Boolean).length).toBeGreaterThan(100);
  });

  it("starts the player in the central crossing, closed off by doors and windows", () => {
    const start = regionOf(moverGrid(level, createLevelState(level), "player"), level.playerSpawn);

    // The crossing and its four short roads, a few hundred tiles at most: nothing leaks out.
    expect(start.size).toBeGreaterThan(100);
    expect(start.size).toBeLessThan(250);
  });

  it("starts the player on open ground", () => {
    expect(isSolid(level.grid, level.playerSpawn.x, level.playerSpawn.y)).toBe(false);
  });

  it("hangs every station on a wall the player can walk up to", () => {
    for (const { tile } of level.stations) {
      expect(isSolid(level.grid, tile.x, tile.y)).toBe(true);
      expect(besideFloor(level.grid, tile)).toBe(true);
    }
  });

  it("leaves door and window tiles open in the collision layer, since they block by themselves", () => {
    for (const { tiles } of [...level.doors, ...level.windows]) {
      for (const tile of tiles) {
        expect(isSolid(level.grid, tile.x, tile.y)).toBe(false);
      }
    }
  });

  it("starts with zombies coming only through windows into the start", () => {
    const start = active(createLevelState(level));

    expect(start.length).toBeGreaterThan(0);
    expect(start.length).toBeLessThan(level.enemySpawns.length);
  });

  it("wakes every spawn once every door is open", () => {
    const open = level.doors.reduce(openDoor, createLevelState(level));

    expect(active(open)).toHaveLength(level.enemySpawns.length);
  });

  it("gives the player more ground with every door opened, in the order they can be reached", () => {
    let state = createLevelState(level);
    let area = regionOf(moverGrid(level, state, "player"), level.playerSpawn);
    let remaining = [...level.doors];

    while (remaining.length > 0) {
      const grid = moverGrid(level, state, "player");
      // Any door beside the ground the player already has.
      const next = remaining.find(door => door.tiles.some(tile => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => area.has((tile.y + dy) * grid.width + tile.x + dx))));

      expect(next).toBeDefined();

      state = openDoor(state, next!);
      remaining = remaining.filter(door => door !== next);

      const grown = regionOf(moverGrid(level, state, "player"), level.playerSpawn);

      expect(grown.size).toBeGreaterThan(area.size);
      area = grown;
    }
  });

  it("puts every perk machine, box spot, trap and barrel within the player's reach once doors open", () => {
    const open = level.doors.reduce(openDoor, createLevelState(level));
    const area = regionOf(moverGrid(level, open, "player"), level.playerSpawn);
    const reachable = (tile: TTile): boolean => [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => area.has((tile.y + dy) * level.grid.width + tile.x + dx));

    expect(level.perks).toHaveLength(4);
    expect(level.boxes).toHaveLength(3);
    expect(level.traps).toHaveLength(2);
    expect(level.barrels).toHaveLength(6);

    for (const tile of [...level.perks.map(perk => perk.tile), ...level.boxes, ...level.traps.flatMap(trap => trap.tiles), ...level.barrels]) {
      expect(reachable(tile)).toBe(true);
    }
  });
});
