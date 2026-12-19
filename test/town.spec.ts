import type { TGrid, TTile } from "../src/core/grid";
import type { TLevelState } from "../src/core/level";
import type { TTiledMap, TTiledTileset } from "../src/core/tiled";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { resolveCircle } from "../src/core/collision";
import { isSolid } from "../src/core/grid";
import { activeSpawns, backingMiddle, columnsAt, createLevelState, moverGrid, openDoor, regionOf, standMiddle } from "../src/core/level";
import { parseTiledMap } from "../src/core/tiled";
import { inBox } from "../src/core/vec";
import { SETTINGS } from "../src/settings";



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

  it("keeps a survivor-sized body out of the pockets and lots, though it walks right up to every prop's edge", () => {
    // Every door open: the whole town is the player's, all but what the boarded windows shut off.
    const state = level.doors.reduce(openDoor, createLevelState(level));
    const grid = moverGrid(level, state, "player");
    const boxes = [...level.blockers.map(blocker => blocker.box), ...level.bases];
    const step = 4;
    const radius = SETTINGS.player.radius;
    const columns = (grid.width * grid.tileSize) / step;
    const rows = (grid.height * grid.tileSize) / step;
    // Where the body's middle can be: clear of every solid tile and every base.
    const free = (column: number, row: number): boolean => {
      const at = { x: column * step + step / 2, y: row * step + step / 2 };

      return resolveCircle(grid, at, radius, boxes).x === at.x && resolveCircle(grid, at, radius, boxes).y === at.y;
    };
    const tiles = regionOf(moverGrid(level, state, "zombie"), level.playerSpawn);
    const start = { column: Math.floor(((level.playerSpawn.x + 0.5) * grid.tileSize) / step), row: Math.floor(((level.playerSpawn.y + 0.5) * grid.tileSize) / step) };
    const seen = new Set([start.row * columns + start.column]);
    const queue = [start];
    let escaped = 0;
    let margins = 0;

    while (queue.length > 0) {
      const { column, row } = queue.pop()!;
      const tile = Math.floor((row * step) / grid.tileSize) * grid.width + Math.floor((column * step) / grid.tileSize);

      // Every spot the body reaches lies in the ground the walls' tiles close off, or the edges of
      // props it walks right up to.
      escaped += tiles.has(tile) || level.margins.has(tile) ? 0 : 1;
      margins += level.margins.has(tile) ? 1 : 0;

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = { column: column + dx, row: row + dy };
        const key = next.row * columns + next.column;

        if (next.column >= 0 && next.row >= 0 && next.column < columns && next.row < rows && !seen.has(key) && free(next.column, next.row)) {
          seen.add(key);
          queue.push(next);
        }
      }
    }

    expect(seen.size).toBeGreaterThan(1000);
    expect(margins).toBeGreaterThan(0);
    expect(escaped).toBe(0);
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

    expect(level.perks).toHaveLength(5);
    expect(level.boxes).toHaveLength(3);
    expect(level.traps).toHaveLength(2);
    expect(level.barrels).toHaveLength(6);

    for (const tile of [...level.perks.map(perk => perk.tile), ...level.boxes, ...level.traps.flatMap(trap => [...trap.tiles, trap.terminal]), ...level.barrels]) {
      expect(reachable(tile)).toBe(true);
    }
  });

  it("stands everything usable against something solid, with open ground on both sides", () => {
    // The walls' own tiles, including those a prop only partly covers.
    const grid = moverGrid(level, createLevelState(level), "zombie");
    const passages = new Set([...level.doors, ...level.windows].flatMap(opening => opening.tiles).map(tile => `${tile.x},${tile.y}`));
    const explosive = new Set(level.barrels.map(tile => `${tile.x},${tile.y}`));
    const items = [
      ...level.perks.map(perk => ({ name: perk.perk, tile: perk.tile, centered: true })),
      ...level.boxes.map((tile, index) => ({ name: `box spot ${index}`, tile, centered: true })),
      ...level.traps.map(trap => ({ name: `trap ${trap.id} terminal`, tile: trap.terminal, centered: false })),
    ];
    // The map's edge isn't something to stand against.
    const backing = (x: number, y: number): boolean => y >= 0 && isSolid(grid, x, y) && !passages.has(`${x},${y}`) && !explosive.has(`${x},${y}`);
    const clear = (x: number, y: number): boolean => !isSolid(grid, x, y) && !passages.has(`${x},${y}`);
    const spots = [
      // Items are drawn over these columns: centered on the wall behind them, or terminals on their own.
      ...items.map(({ name, tile, centered }) => ({ name, row: tile.y, columns: columnsAt(standMiddle(level, tile, centered)) })),
      ...level.stations.map(placed => ({ name: `${placed.station.kind} station`, row: placed.tile.y + 1, columns: [placed.tile.x] })),
    ];

    for (const { name, row, columns } of spots) {
      const first = Math.min(...columns);
      const last = Math.max(...columns);

      expect({
        name,
        behind: columns.every(x => backing(x, row - 1)),
        // Nothing takes a tile of its own: the ground it's drawn over stays walkable.
        open: columns.every(x => clear(x, row)),
        sides: clear(first - 1, row) && clear(last + 1, row),
        front: columns.every(x => clear(x, row + 1)),
      }).toEqual({ name, behind: true, open: true, sides: true, front: true });
    }
  });

  it("centers what stands against a short wall on it, and nudges it half a tile toward the middle of a long one", () => {
    const quickHands = level.perks.find(({ perk }) => perk === "quickHands")!.tile;
    const pistol = level.stations.find(({ station }) => station.kind === "gun" && station.gun === "pistol")!.tile;
    const smg = level.stations.find(({ station }) => station.kind === "gun" && station.gun === "smg")!.tile;

    // Two-tile wall ends: half a tile over, onto the line between their tiles.
    expect(backingMiddle(level, { x: quickHands.x, y: quickHands.y - 1 }) % 1).toBe(0);
    expect(backingMiddle(level, pistol) % 1).toBe(0);
    // A four-tile container, the SMG at its right end: half a tile toward its middle.
    expect(backingMiddle(level, smg)).toBe(smg.x);
  });

  it("hides the ground behind every tall prop from shots", () => {
    expect(level.covers.length).toBeGreaterThan(20);
    expect(level.covers.every(cover => cover.bottom > cover.top && cover.right > cover.left)).toBe(true);
  });

  it("keeps every explosive barrel in sight, clear of what tall props hide", () => {
    for (const barrel of level.barrels) {
      const middle = { x: (barrel.x + 0.5) * 32, y: (barrel.y + 0.5) * 32 };

      expect(level.covers.some(cover => inBox(middle, cover))).toBe(false);
    }
  });

  it("keeps each trap terminal on its own tile, right beside its wires", () => {
    for (const { terminal, tiles } of level.traps) {
      expect(standMiddle(level, terminal, false)).toBe(terminal.x + 0.5);
      expect(tiles.some(tile => Math.abs(tile.x - terminal.x) + Math.abs(tile.y - terminal.y) === 1)).toBe(true);
    }
  });
});
