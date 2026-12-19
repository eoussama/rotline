import type { TGrid } from "./grid";
import type { TBox, TVec } from "./vec";

import { isSolid } from "./grid";
import { add, length, scale, sub } from "./vec";



/**
 * Pushes a circle out of a box it overlaps, the shortest way.
 *
 * @param position The circle's center
 * @param radius The circle's radius
 * @param box The box
 * @returns The corrected center
 */
function pushOut(position: TVec, radius: number, box: TBox): TVec {
  const { x, y } = position;
  const nearestX = Math.max(box.left, Math.min(x, box.right));
  const nearestY = Math.max(box.top, Math.min(y, box.bottom));
  const dx = x - nearestX;
  const dy = y - nearestY;
  const gap = length({ x: dx, y: dy });

  if (gap >= radius) {
    return position;
  }

  if (gap > 0) {
    return { x: x + (dx / gap) * (radius - gap), y: y + (dy / gap) * (radius - gap) };
  }

  // The center is inside the box: leave through the closest edge.
  const left = x - box.left;
  const right = box.right - x;
  const top = y - box.top;
  const bottom = box.bottom - y;
  const nearest = Math.min(left, right, top, bottom);

  if (nearest === left) {
    return { x: box.left - radius, y };
  }

  if (nearest === right) {
    return { x: box.right + radius, y };
  }

  return nearest === top ? { x, y: box.top - radius } : { x, y: box.bottom + radius };
}

/**
 * Pushes a circle out of every solid tile it overlaps, and out of any boxes that block too, such as
 * the bases of things standing in front of walls.
 *
 * @param grid The grid
 * @param position The circle's center
 * @param radius The circle's radius, smaller than half a tile
 * @param boxes Other boxes that block, in world units
 * @returns The corrected center
 */
export function resolveCircle(grid: TGrid, position: TVec, radius: number, boxes: readonly TBox[] = []): TVec {
  let resolved = boxes.reduce((point, box) => pushOut(point, radius, box), position);
  const size = grid.tileSize;
  const minX = Math.floor((resolved.x - radius) / size);
  const maxX = Math.floor((resolved.x + radius) / size);
  const minY = Math.floor((resolved.y - radius) / size);
  const maxY = Math.floor((resolved.y + radius) / size);

  for (let tileY = minY; tileY <= maxY; tileY++) {
    for (let tileX = minX; tileX <= maxX; tileX++) {
      if (isSolid(grid, tileX, tileY)) {
        resolved = pushOut(resolved, radius, { left: tileX * size, top: tileY * size, right: (tileX + 1) * size, bottom: (tileY + 1) * size });
      }
    }
  }

  return resolved;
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
  const offset = sub(position, from);
  const gap = length(offset);

  if (gap >= minDistance) {
    return position;
  }

  return gap === 0 ? { x: from.x + minDistance, y: from.y } : add(from, scale(offset, minDistance / gap));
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
