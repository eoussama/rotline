import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { invariant } from "@eoussama/core";



/**
 * A tile position, in whole tiles.
 */
export interface TTile {
  readonly x: number;
  readonly y: number;
}

/**
 * A map of square tiles, each either open floor or a solid wall.
 */
export interface TGrid {
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly solid: readonly boolean[];
}

/**
 * A map parsed from its text layout, with its marked tiles.
 */
export interface TParsedMap {
  readonly grid: TGrid;
  readonly playerSpawn: TTile;
  readonly enemySpawns: readonly TTile[];
}

/**
 * Parses a map from rows of text: `#` is a wall, `.` is floor, `P` is the player's spawn
 * and `S` marks a floor tile where enemies spawn. Every row must be the same length.
 *
 * @param rows The map, one string per row of tiles
 * @param tileSize The size of a tile in world units
 * @returns The parsed map
 */
export function parseMap(rows: readonly string[], tileSize: number): TParsedMap {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const solid: boolean[] = [];
  const enemySpawns: TTile[] = [];
  let playerSpawn: TNullable<TTile> = null;

  invariant(width > 0 && height > 0, "The map is empty");

  rows.forEach((row, y) => {
    invariant(row.length === width, `Map row ${y} is ${row.length} tiles wide instead of ${width}`);

    [...row].forEach((cell, x) => {
      invariant("#.PS".includes(cell), `Unknown map tile "${cell}" at ${x},${y}`);
      solid.push(cell === "#");

      if (cell === "P") {
        playerSpawn = { x, y };
      }

      if (cell === "S") {
        enemySpawns.push({ x, y });
      }
    });
  });

  invariant(playerSpawn, "The map has no player spawn (P)");
  invariant(enemySpawns.length > 0, "The map has no enemy spawn (S)");

  return { grid: { width, height, tileSize, solid }, playerSpawn, enemySpawns };
}

/**
 * Checks whether a tile is inside the grid.
 *
 * @param grid The grid
 * @param x The tile column
 * @param y The tile row
 * @returns Whether the tile exists
 */
export function inBounds(grid: TGrid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height;
}

/**
 * Checks whether a tile blocks movement. Tiles outside the grid count as solid.
 *
 * @param grid The grid
 * @param x The tile column
 * @param y The tile row
 * @returns Whether the tile is solid
 */
export function isSolid(grid: TGrid, x: number, y: number): boolean {
  return !inBounds(grid, x, y) || grid.solid[y * grid.width + x] === true;
}

/**
 * Finds the tile under a world position.
 *
 * @param grid The grid
 * @param position The world position
 * @returns The tile
 */
export function tileAt(grid: TGrid, position: TVec): TTile {
  return { x: Math.floor(position.x / grid.tileSize), y: Math.floor(position.y / grid.tileSize) };
}

/**
 * Finds the world position of a tile's center.
 *
 * @param grid The grid
 * @param tile The tile
 * @returns The world position
 */
export function tileCenter(grid: TGrid, tile: TTile): TVec {
  return { x: (tile.x + 0.5) * grid.tileSize, y: (tile.y + 0.5) * grid.tileSize };
}

/**
 * Where something solid standing on a tile, such as a perk machine, is reached from: across,
 * where it's drawn; down, its tile's middle, since its whole tile is solid and the player stops
 * at its edge.
 *
 * @param grid The grid
 * @param tile Its tile
 * @param drawnX How far across it's drawn
 * @returns The point reach is measured from
 */
export function reachPoint(grid: TGrid, tile: TTile, drawnX: number): TVec {
  return { x: drawnX, y: tileCenter(grid, tile).y };
}
