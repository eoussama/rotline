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
    return (x + 32768) * 65536 + (y + 32768);
  }
}
