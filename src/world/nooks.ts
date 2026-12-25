import type { TTile } from "../core/grid";
import type { TTileRect } from "../core/props";
import type { TVec } from "../core/vec";

import { footprintTiles, isSmall, SOLID_COVER, tileCover } from "../core/props";
import { boxAroundAll, boxesOverlap, circleTouchesBox, distance } from "../core/vec";
import { SETTINGS } from "../settings";
import { spanTiles } from "./builder";
import { keyOf } from "./lattice";



/**
 * How far from what's put down a nook is looked for, and how much farther out the ground around it is looked at, in
 * tiles.
 */
const LOOKS = { near: 1.5, beyond: 3 } as const;

/**
 * The spots looked at on a tile, from its top left corner: eight either way, near enough for no slot the player fits
 * into to be missed.
 */
const SPOTS: readonly TVec[] = Array.from({ length: 64 }, (_, index) => ({ x: (index % 8) / 8, y: Math.floor(index / 8) / 8 }));

/**
 * How much room the player takes up and how much a zombie does, to either side, and how near one must come to strike,
 * middle to middle, all in tiles. The player's is a little less than it is, for no slot to be missed between two spots.
 */
const FEET = (SETTINGS.player.radius / SETTINGS.tileSize) * 0.8;
const GIRTH = SETTINGS.zombie.radius / SETTINGS.tileSize;
const STRIKES = 1.15;

/**
 * The ground something is put down on: what stands about there, in tiles, the cars there as slices of the ground each
 * takes up, and which tiles there's ground on at all.
 */
export interface TNookGround {
  readonly props: readonly TTileRect[];
  readonly cars: readonly TTileRect[];
  readonly isOpen: (tile: TTile) => boolean;
}

/**
 * Widens a box all round.
 *
 * @param box The box
 * @param by How far
 * @returns The wider one
 */
function grown(box: TTileRect, by: number): TTileRect {
  return { left: Math.floor(box.left - by), top: Math.floor(box.top - by), right: Math.ceil(box.right + by), bottom: Math.ceil(box.bottom + by) };
}

/**
 * Lists the tiles beside a tile.
 *
 * @param tile The tile
 * @returns The four of them: left, right, above and below
 */
function besides(tile: TTile): readonly [TTile, TTile, TTile, TTile] {
  const { x, y } = tile;

  return [{ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 }];
}

/**
 * Checks whether something put down leaves a nook by it: a spot the player fits into and no zombie gets near enough to
 * strike them in, since zombies keep to whole tiles.
 *
 * @param put The ground it takes up, in tiles
 * @param around The ground around it
 * @returns Whether it does
 */
export function leavesNook(put: readonly TTileRect[], around: TNookGround): boolean {
  const near = grown(boxAroundAll(put), LOOKS.near);
  const far = grown(near, LOOKS.beyond);
  const close = (box: TTileRect): boolean => boxesOverlap(box, far);
  const [props, cars] = [around.props.filter(close), [...around.cars.filter(close), ...put]];
  const boxes = [...props, ...cars];
  // What's smaller than a tile shuts no more than the ground it's on.
  const shut = new Set(props.filter(box => !isSmall(box)).flatMap(footprintTiles).map(keyOf));
  const walked = new Map(spanTiles([far.left, far.top, far.right - 1, far.bottom - 1])
    .filter(tile => around.isOpen(tile) && !shut.has(keyOf(tile)) && tileCover(cars, tile) < SOLID_COVER)
    .map(tile => [keyOf(tile), tile]));
  // Where zombies come from anywhere else, by the edge of what's looked at.
  const next = [...walked.values()].filter(({ x, y }) => x === far.left || x === far.right - 1 || y === far.top || y === far.bottom - 1);
  const reached = new Set(next.map(keyOf));

  for (let tile = next.pop(); tile; tile = next.pop()) {
    for (const beside of besides(tile)) {
      const key = keyOf(beside);

      if (walked.has(key) && !reached.has(key)) {
        reached.add(key);
        next.push(beside);
      }
    }
  }

  // Whether a zombie standing on a tile strikes someone at a spot, as near as it gets there.
  const strikes = (tile: TTile, spot: TVec): boolean => {
    const [left, right, above, below] = besides(tile).map(beside => reached.has(keyOf(beside)) ? 0 : GIRTH) as [number, number, number, number];
    const at = { x: Math.max(tile.x + left, Math.min(spot.x, tile.x + 1 - right)), y: Math.max(tile.y + above, Math.min(spot.y, tile.y + 1 - below)) };

    return distance(at, spot) <= STRIKES;
  };

  return spanTiles([near.left, near.top, near.right - 1, near.bottom - 1]).some((tile) => {
    if (reached.has(keyOf(tile)) || !around.isOpen(tile)) {
      return false;
    }

    const by = boxes.filter(box => boxesOverlap(box, grown({ left: tile.x, top: tile.y, right: tile.x + 1, bottom: tile.y + 1 }, FEET)));
    const from = spanTiles([tile.x - 2, tile.y - 2, tile.x + 2, tile.y + 2]).filter(other => reached.has(keyOf(other)));

    return SPOTS.some((spot) => {
      const at = { x: tile.x + spot.x, y: tile.y + spot.y };

      return !by.some(box => circleTouchesBox(at, FEET, box)) && !from.some(other => strikes(other, at));
    });
  });
}
