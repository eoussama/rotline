import type { TNullable } from "@eoussama/core";
import type { TGrid } from "./grid";
import type { TVec } from "./vec";
import { isDefined } from "@eoussama/core";

import { hitsWall } from "./collision";



/**
 * Where a traced shot ended up this frame.
 */
export interface TShotResult<T> {
  /** The shot's position after moving */
  readonly position: TVec;
  /** The target it struck, if any */
  readonly hit?: T;
  /** Whether a wall stopped it */
  readonly blocked: boolean;
}

/**
 * Moves a shot along a straight line in small steps, stopping at the first wall or target, so
 * fast shots cannot skip past thin targets between frames.
 *
 * @param grid The map grid, whose walls stop shots
 * @param from Where the shot is
 * @param direction Its unit direction
 * @param distance How far it travels this frame
 * @param maxStep The longest step between checks
 * @param findTarget Returns the target at a position, or `null`
 * @returns Where the shot ended up and what stopped it
 */
export function traceShot<T>(
  grid: TGrid,
  from: TVec,
  direction: TVec,
  distance: number,
  maxStep: number,
  findTarget: (position: TVec) => TNullable<T>,
): TShotResult<T> {
  const steps = Math.max(1, Math.ceil(distance / maxStep));
  const step = distance / steps;
  let position = from;

  for (let count = 1; count <= steps; count++) {
    position = { x: from.x + direction.x * step * count, y: from.y + direction.y * step * count };

    if (hitsWall(grid, position)) {
      return { position, blocked: true };
    }

    const hit = findTarget(position);

    if (isDefined(hit)) {
      return { position, hit, blocked: false };
    }
  }

  return { position, blocked: false };
}
