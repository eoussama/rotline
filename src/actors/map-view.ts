import type { TGrid, TTile } from "../core/grid";

import { Actor, Canvas, vec } from "excalibur";

import { isSolid } from "../core/grid";



/**
 * How tall walls look in the three-quarter view, in world units.
 */
const WALL_HEIGHT = 12;

/**
 * How wide the sidewalk curb runs along walls, in world units.
 */
const CURB = 7;

/**
 * The map's colors, matched to the Quaternius kit's street pieces.
 */
const COLORS = {
  asphalt: "#55575b",
  speckLight: "#5e6064",
  speckDark: "#4c4e52",
  curb: "#b9b0a6",
  spawn: "rgb(120 40 30 / 45%)",
  wallTop: "#8f877e",
  wallFront: "#5f5851",
  wallEdge: "#a69d93",
} as const;

/**
 * Visits every tile that passes a test, row by row from the top.
 *
 * @param grid The map grid
 * @param test Which tiles to visit
 * @param paint Paints one tile at its pixel position
 */
function eachTile(grid: TGrid, test: (x: number, y: number) => boolean, paint: (left: number, top: number, x: number, y: number) => void): void {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (test(x, y)) {
        paint(x * grid.tileSize, y * grid.tileSize, x, y);
      }
    }
  }
}

/**
 * A repeatable pseudo-random number for a tile, so speckles stay put between redraws.
 *
 * @param x The tile column
 * @param y The tile row
 * @param salt Varies the number for several draws on one tile
 * @returns A number from 0 to 1
 */
function noise(x: number, y: number, salt: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;

  return value - Math.floor(value);
}

/**
 * Paints the map: speckled asphalt, a sidewalk curb along the walls, tinted enemy spawns, and
 * concrete walls raised in the three-quarter view.
 *
 * @param context The canvas context
 * @param grid The map grid
 * @param spawns The enemy spawn tiles
 */
function paint(context: CanvasRenderingContext2D, grid: TGrid, spawns: readonly TTile[]): void {
  const size = grid.tileSize;

  eachTile(grid, (x, y) => !isSolid(grid, x, y), (left, top, x, y) => {
    context.fillStyle = COLORS.asphalt;
    context.fillRect(left, top, size, size);

    for (let speck = 0; speck < 3; speck++) {
      context.fillStyle = noise(x, y, speck) > 0.5 ? COLORS.speckLight : COLORS.speckDark;
      context.fillRect(left + noise(x, y, speck + 3) * (size - 3), top + noise(x, y, speck + 6) * (size - 3), 3, 2);
    }

    context.fillStyle = COLORS.curb;

    if (isSolid(grid, x, y - 1)) {
      context.fillRect(left, top, size, CURB);
    }

    if (isSolid(grid, x - 1, y)) {
      context.fillRect(left, top, CURB, size);
    }

    if (isSolid(grid, x + 1, y)) {
      context.fillRect(left + size - CURB, top, CURB, size);
    }

    if (isSolid(grid, x, y + 1)) {
      context.fillRect(left, top + size - CURB, size, CURB);
    }
  });

  context.fillStyle = COLORS.spawn;

  for (const spawn of spawns) {
    context.fillRect(spawn.x * size, spawn.y * size, size, size);
  }

  // Row by row from the top, so each wall's top face covers the front face of the wall above.
  eachTile(grid, (x, y) => isSolid(grid, x, y), (left, top, x, y) => {
    context.fillStyle = COLORS.wallTop;
    context.fillRect(left, top - WALL_HEIGHT, size, size);

    if (!isSolid(grid, x, y + 1)) {
      context.fillStyle = COLORS.wallFront;
      context.fillRect(left, top + size - WALL_HEIGHT, size, WALL_HEIGHT);
      context.fillStyle = COLORS.wallEdge;
      context.fillRect(left, top + size - WALL_HEIGHT, size, 2);
    }
  });
}

/**
 * Draws a map grid once, as a single cached image.
 */
export class MapView extends Actor {
  /**
   * Creates the map drawing.
   *
   * @param grid The map grid
   * @param spawns The enemy spawn tiles, tinted to show where zombies come from
   */
  constructor(grid: TGrid, spawns: readonly TTile[]) {
    super({ pos: vec(0, 0), anchor: vec(0, 0), z: 0 });

    this.graphics.use(new Canvas({
      width: grid.width * grid.tileSize,
      height: grid.height * grid.tileSize,
      cache: true,
      // Rasterized at twice its size, so it stays sharp when the camera zooms in on large screens.
      quality: 2,
      draw: context => paint(context, grid, spawns),
    }));
  }
}
