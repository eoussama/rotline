/**
 * A 2D vector, kept as plain data so game logic stays independent of the engine.
 */
export interface TVec {
  readonly x: number;
  readonly y: number;
}

/**
 * The zero vector.
 */
export const ZERO: TVec = { x: 0, y: 0 };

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
