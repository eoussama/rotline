import type { TGrid, TTile } from "../core/grid";

import { Actor, Canvas, vec } from "excalibur";

import { isSolid } from "../core/grid";



/**
 * Placeholder map colors.
 */
const COLORS = {
  floor: "#2b2f27",
  floorAlt: "#2f342b",
  wall: "#11130f",
  wallEdge: "#4a5142",
  spawn: "#3b2a24",
} as const;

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

    const size = grid.tileSize;

    this.graphics.use(new Canvas({
      width: grid.width * size,
      height: grid.height * size,
      cache: true,
      draw: (context) => {
        for (let y = 0; y < grid.height; y++) {
          for (let x = 0; x < grid.width; x++) {
            if (isSolid(grid, x, y)) {
              context.fillStyle = COLORS.wall;
              context.fillRect(x * size, y * size, size, size);
              continue;
            }

            context.fillStyle = (x + y) % 2 === 0 ? COLORS.floor : COLORS.floorAlt;
            context.fillRect(x * size, y * size, size, size);
          }
        }

        for (const spawn of spawns) {
          context.fillStyle = COLORS.spawn;
          context.fillRect(spawn.x * size, spawn.y * size, size, size);
        }

        // A lighter edge wherever a wall meets the floor, so walls read clearly.
        context.fillStyle = COLORS.wallEdge;

        for (let y = 0; y < grid.height; y++) {
          for (let x = 0; x < grid.width; x++) {
            if (!isSolid(grid, x, y) || isSolid(grid, x, y + 1)) {
              continue;
            }

            context.fillRect(x * size, (y + 1) * size - 4, size, 4);
          }
        }
      },
    }));
  }
}
