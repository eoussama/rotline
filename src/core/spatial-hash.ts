/**
 * How many bucket columns or rows a key tells apart, either side of zero.
 */
const BUCKET_OFFSET = 32768;

/**
 * The room a bucket's row takes in its key.
 */
const BUCKET_SPAN = BUCKET_OFFSET * 2;

/**
 * A bucket's place on a coarse grid.
 */
export interface TBucket {
  readonly column: number;
  readonly row: number;
}

/**
 * Packs a bucket's column and row into one number, for a map key.
 *
 * @param column The column
 * @param row The row
 * @returns The key
 */
export function bucketKey(column: number, row: number): number {
  return (column + BUCKET_OFFSET) * BUCKET_SPAN + (row + BUCKET_OFFSET);
}

/**
 * Reads a bucket's column and row back from its key.
 *
 * @param key The key
 * @returns The bucket
 */
export function bucketOf(key: number): TBucket {
  return { column: Math.floor(key / BUCKET_SPAN) - BUCKET_OFFSET, row: (key % BUCKET_SPAN) - BUCKET_OFFSET };
}

/**
 * Buckets items by position on a coarse grid, so neighbor lookups only check nearby buckets
 * instead of every item. Rebuilt from scratch each frame.
 */
export class SpatialHash<T> {
  readonly #cellSize: number;
  readonly #cells = new Map<number, T[]>();

  /**
   * Creates an empty hash.
   *
   * @param cellSize The bucket size in world units; about the largest query radius works well
   */
  constructor(cellSize: number) {
    this.#cellSize = cellSize;
  }

  /**
   * Removes every item.
   */
  clear(): void {
    this.#cells.clear();
  }

  /**
   * Adds an item at a position.
   *
   * @param item The item
   * @param x The world x position
   * @param y The world y position
   */
  insert(item: T, x: number, y: number): void {
    const key = this.#key(Math.floor(x / this.#cellSize), Math.floor(y / this.#cellSize));
    const cell = this.#cells.get(key);

    if (cell) {
      cell.push(item);
    }
    else {
      this.#cells.set(key, [item]);
    }
  }

  /**
   * Visits every item in the buckets that overlap a circle. Items may lie slightly outside
   * the circle, so callers check exact distances themselves.
   *
   * @param x The circle's world x position
   * @param y The circle's world y position
   * @param radius The circle's radius
   * @param visit Called with each candidate item
   */
  query(x: number, y: number, radius: number, visit: (item: T) => void): void {
    const minX = Math.floor((x - radius) / this.#cellSize);
    const maxX = Math.floor((x + radius) / this.#cellSize);
    const minY = Math.floor((y - radius) / this.#cellSize);
    const maxY = Math.floor((y + radius) / this.#cellSize);

    for (let cellY = minY; cellY <= maxY; cellY++) {
      for (let cellX = minX; cellX <= maxX; cellX++) {
        const cell = this.#cells.get(this.#key(cellX, cellY));

        if (cell) {
          for (const item of cell) {
            visit(item);
          }
        }
      }
    }
  }

  /**
   * Packs bucket coordinates into one number key.
   *
   * @param x The bucket column
   * @param y The bucket row
   * @returns The key
   */
  #key(x: number, y: number): number {
    return bucketKey(x, y);
  }
}
