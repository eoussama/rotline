import type { TNullable } from "@eoussama/core";



/**
 * A 2D vector, kept as plain data so game logic stays independent of the engine.
 */
export interface TVec {
  readonly x: number;
  readonly y: number;
}

/**
 * A box on the map, in world units.
 */
export interface TBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Checks whether a point lies inside a box, edges included.
 *
 * @param point The point
 * @param box The box
 * @returns Whether it's inside
 */
export function inBox(point: TVec, box: TBox): boolean {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

/**
 * Moves a box by an offset.
 *
 * @param box The box
 * @param by How far to move it
 * @returns The moved box
 */
export function moveBox(box: TBox, by: TVec): TBox {
  return { left: box.left + by.x, top: box.top + by.y, right: box.right + by.x, bottom: box.bottom + by.y };
}

/**
 * Checks whether two boxes overlap, edges touching not counting.
 *
 * @param a One box
 * @param b The other
 * @returns Whether they overlap
 */
export function boxesOverlap(a: TBox, b: TBox): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * Checks whether a circle touches a box.
 *
 * @param center The circle's middle
 * @param radius Its radius
 * @param box The box
 * @returns Whether they touch
 */
export function circleTouchesBox(center: TVec, radius: number, box: TBox): boolean {
  return distance(center, closestInBox(center, box)) < radius;
}

/**
 * Finds the point in a box nearest a point: the point itself when it's inside.
 *
 * @param point The point
 * @param box The box
 * @returns The nearest point in the box
 */
export function closestInBox(point: TVec, box: TBox): TVec {
  return { x: Math.max(box.left, Math.min(point.x, box.right)), y: Math.max(box.top, Math.min(point.y, box.bottom)) };
}

/**
 * Finds the box round several boxes.
 *
 * @param boxes The boxes, at least one
 * @returns The box that holds them all
 */
export function boxAroundAll(boxes: readonly TBox[]): TBox {
  return {
    left: Math.min(...boxes.map(({ left }) => left)),
    top: Math.min(...boxes.map(({ top }) => top)),
    right: Math.max(...boxes.map(({ right }) => right)),
    bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
  };
}

/**
 * The middle of a box.
 *
 * @param box The box
 * @returns Its middle
 */
export function boxMiddle(box: TBox): TVec {
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

/**
 * Gets the square around a circle, such as the ground within someone's reach.
 *
 * @param center The circle's middle
 * @param radius Its radius
 * @returns The square
 */
export function boxAround(center: TVec, radius: number): TBox {
  return { left: center.x - radius, top: center.y - radius, right: center.x + radius, bottom: center.y + radius };
}

/**
 * The zero vector.
 */
export const ZERO: TVec = { x: 0, y: 0 };

/**
 * Whether something is a point.
 *
 * @param value The thing
 * @returns Whether it is
 */
export function isSpot(value: unknown): value is TVec {
  return typeof value === "object" && value !== null && "x" in value && "y" in value && typeof value.x === "number" && typeof value.y === "number";
}

/**
 * Finds a point on the way from one to another.
 *
 * @param from One
 * @param to The other
 * @param share How far along
 * @returns The point
 */
export function between(from: TVec, to: TVec, share: number): TVec {
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/**
 * Finds where someone hopping from one spot to another is drawn: on the way there, and up in the air.
 *
 * @param from Where they jumped off
 * @param to Where they land
 * @param share How far along they are, from 0 to 1
 * @param high How high they get
 * @returns The point
 */
export function hopping(from: TVec, to: TVec, share: number, high: number): TVec {
  const { x, y } = between(from, to, share);

  return { x, y: y - Math.sin(share * Math.PI) * high };
}

/**
 * Builds a vector.
 *
 * @param x The horizontal component
 * @param y The vertical component
 * @returns The vector
 */
export function vec(x: number, y: number): TVec {
  return { x, y };
}

/**
 * Adds two vectors.
 *
 * @param a The first vector
 * @param b The second vector
 * @returns The sum
 */
export function add(a: TVec, b: TVec): TVec {
  return { x: a.x + b.x, y: a.y + b.y };
}

/**
 * Subtracts one vector from another.
 *
 * @param a The vector to subtract from
 * @param b The vector to subtract
 * @returns The difference
 */
export function sub(a: TVec, b: TVec): TVec {
  return { x: a.x - b.x, y: a.y - b.y };
}

/**
 * Scales a vector.
 *
 * @param a The vector
 * @param factor The scale factor
 * @returns The scaled vector
 */
export function scale(a: TVec, factor: number): TVec {
  return { x: a.x * factor, y: a.y * factor };
}

/**
 * Turns an angle into the way it points.
 *
 * @param angle The angle, in radians
 * @returns The direction, one long
 */
export function wayOf(angle: number): TVec {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/**
 * Finds the shortest turn that comes to the same.
 *
 * @param angle The turn, in radians
 * @returns It, from half a turn one way to half a turn the other
 */
export function shortestTurn(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Finds the point some way off from another.
 *
 * @param from The point
 * @param angle The way, in radians
 * @param reach How far
 * @returns The point there
 */
export function offset(from: TVec, angle: number, reach: number): TVec {
  return { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach };
}

/**
 * Turns a vector about its origin.
 *
 * @param a The vector
 * @param angle How far, in radians: positive turns from x toward y
 * @returns The turned vector
 */
export function rotate(a: TVec, angle: number): TVec {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return { x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos };
}

/**
 * Gets the length of a vector.
 *
 * @param a The vector
 * @returns The length
 */
export function length(a: TVec): number {
  return Math.hypot(a.x, a.y);
}

/**
 * Gets the dot product of two vectors.
 *
 * @param a The first vector
 * @param b The second vector
 * @returns The dot product
 */
export function dot(a: TVec, b: TVec): number {
  return a.x * b.x + a.y * b.y;
}

/**
 * Gets the cross product of two vectors: how hard a push the way of the second turns what's held where the first ends.
 *
 * @param a The first vector
 * @param b The second vector
 * @returns The cross product
 */
export function cross(a: TVec, b: TVec): number {
  return a.x * b.y - a.y * b.x;
}

/**
 * Scales a vector to length 1, keeping the zero vector as is.
 *
 * @param a The vector
 * @returns The unit vector, or zero
 */
export function normalize(a: TVec): TVec {
  const size = length(a);

  return size === 0 ? ZERO : { x: a.x / size, y: a.y / size };
}

/**
 * Shortens a vector to at most a given length.
 *
 * @param a The vector
 * @param max The longest allowed length
 * @returns The clamped vector
 */
export function clampLength(a: TVec, max: number): TVec {
  const size = length(a);

  return size > max ? scale(a, max / size) : a;
}

/**
 * Gets the distance between two points.
 *
 * @param a The first point
 * @param b The second point
 * @returns The distance
 */
export function distance(a: TVec, b: TVec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Measures the distance between two points, squared. Between whole numbers it's exact, and so the same in
 * every browser, where the distance itself can differ in its last digit: what's told apart by it, such as
 * the parts of a town two devices build alike, comes out the same.
 *
 * @param a The first point
 * @param b The second point
 * @returns The distance times itself
 */
export function distanceSquared(a: TVec, b: TVec): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

/**
 * Finds the item that measures closest, within range. On a tie, the later item wins.
 *
 * @param items The items
 * @param measure How far an item is
 * @param range The farthest an item can be
 * @returns The closest item and how far it is, or `null` when none is in range
 */
export function closest<T>(items: Iterable<T>, measure: (item: T) => number, range: number): TNullable<{ item: T; distance: number }> {
  let nearest: TNullable<{ item: T; distance: number }> = null;

  for (const item of items) {
    const gap = measure(item);

    if (gap <= (nearest?.distance ?? range)) {
      nearest = { item, distance: gap };
    }
  }

  return nearest;
}

/**
 * Finds the item closest to a point, within range, measured from where each item is.
 *
 * @param items The items
 * @param pointOf Where an item is
 * @param from The point, such as the player's feet
 * @param range The farthest an item can be
 * @returns The closest item and how far it is, or `null` when none is in range
 */
export function nearestTo<T>(items: Iterable<T>, pointOf: (item: T) => TVec, from: TVec, range: number): TNullable<{ item: T; distance: number }> {
  return closest(items, item => distance(pointOf(item), from), range);
}
