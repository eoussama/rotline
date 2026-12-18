import type { TGrid } from "./grid";
import type { TVec } from "./vec";

import { isSolid } from "./grid";



/**
 * Pushes a circle out of every solid tile it overlaps.
 *
 * @param grid The grid
 * @param position The circle's center
 * @param radius The circle's radius, smaller than half a tile
 * @returns The corrected center
 */
export function resolveCircle(grid: TGrid, position: TVec, radius: number): TVec {
  let { x, y } = position;
  const size = grid.tileSize;
  const minX = Math.floor((x - radius) / size);
  const maxX = Math.floor((x + radius) / size);
  const minY = Math.floor((y - radius) / size);
  const maxY = Math.floor((y + radius) / size);

  for (let tileY = minY; tileY <= maxY; tileY++) {
    for (let tileX = minX; tileX <= maxX; tileX++) {
      if (!isSolid(grid, tileX, tileY)) {
        continue;
      }

      const nearestX = Math.max(tileX * size, Math.min(x, (tileX + 1) * size));
      const nearestY = Math.max(tileY * size, Math.min(y, (tileY + 1) * size));
      const dx = x - nearestX;
      const dy = y - nearestY;
      const distance = Math.hypot(dx, dy);

      if (distance >= radius) {
        continue;
      }

      if (distance > 0) {
        x += (dx / distance) * (radius - distance);
        y += (dy / distance) * (radius - distance);
      }
      else {
        // The center is inside the tile: leave through the closest edge.
        const left = x - tileX * size;
        const right = (tileX + 1) * size - x;
        const top = y - tileY * size;
        const bottom = (tileY + 1) * size - y;
        const nearest = Math.min(left, right, top, bottom);

        if (nearest === left) {
          x = tileX * size - radius;
        }
        else if (nearest === right) {
          x = (tileX + 1) * size + radius;
        }
        else if (nearest === top) {
          y = tileY * size - radius;
        }
        else {
          y = (tileY + 1) * size + radius;
        }
      }
    }
  }

  return { x, y };
}

/**
 * Keeps a position at least a minimum distance from a point, pushing it straight away when
 * closer, such as a zombie stopping at the edge of the player's body instead of walking into it.
 *
 * @param position The position to correct
 * @param from The point to stay away from
 * @param minDistance The closest allowed distance
 * @returns The corrected position
 */
export function keepAway(position: TVec, from: TVec, minDistance: number): TVec {
  const dx = position.x - from.x;
  const dy = position.y - from.y;
  const distance = Math.hypot(dx, dy);

  if (distance >= minDistance) {
    return position;
  }

  if (distance === 0) {
    return { x: from.x + minDistance, y: from.y };
  }

  return { x: from.x + (dx / distance) * minDistance, y: from.y + (dy / distance) * minDistance };
}

/**
 * Checks whether a point is inside a solid tile.
 *
 * @param grid The grid
 * @param position The point
 * @returns Whether it hits a wall
 */
export function hitsWall(grid: TGrid, position: TVec): boolean {
  return isSolid(grid, Math.floor(position.x / grid.tileSize), Math.floor(position.y / grid.tileSize));
}
