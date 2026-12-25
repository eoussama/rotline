import type { TBox, TVec } from "./vec";

import { bucketKey } from "./spatial-hash";

import { boxesOverlap, inBox } from "./vec";



/**
 * Finds boxes near a point or box without looking at every box: each is filed under the square
 * buckets it overlaps, and a lookup reads only the buckets it touches. For things a growing town
 * has more and more of, such as the covers tall props cast.
 */
export class BoxIndex<T> {
  readonly #size: number;
  readonly #buckets = new Map<number, { readonly box: TBox; readonly item: T }[]>();

  /**
   * Creates an empty index.
   *
   * @param size How wide each bucket is, in world units: about the size of the boxes filed
   */
  constructor(size: number) {
    this.#size = size;
  }

  /**
   * Files a box.
   *
   * @param box The box
   * @param item What it belongs to
   */
  add(box: TBox, item: T): void {
    const entry = { box, item };

    this.#visit(box, (key) => {
      const bucket = this.#buckets.get(key);

      if (bucket) {
        bucket.push(entry);
      }
      else {
        this.#buckets.set(key, [entry]);
      }
    });
  }

  /**
   * Takes out a box that was filed.
   *
   * @param box The very box that was filed, not one like it
   */
  remove(box: TBox): void {
    this.#visit(box, (key) => {
      const bucket = this.#buckets.get(key) ?? [];
      const at = bucket.findIndex(entry => entry.box === box);

      if (at !== -1) {
        bucket.splice(at, 1);
      }
    });
  }

  /**
   * Lists what's filed under boxes holding a point.
   *
   * @param point The point
   * @returns What the boxes belong to
   */
  at(point: TVec): T[] {
    const bucket = this.#buckets.get(this.#key(Math.floor(point.x / this.#size), Math.floor(point.y / this.#size))) ?? [];

    return bucket.filter(entry => inBox(point, entry.box)).map(entry => entry.item);
  }

  /**
   * Checks whether any box holds a point, without listing them, for lookups made by the thousand.
   *
   * @param point The point
   * @returns Whether one does
   */
  holds(point: TVec): boolean {
    return this.#buckets.get(this.#key(Math.floor(point.x / this.#size), Math.floor(point.y / this.#size)))?.some(entry => inBox(point, entry.box)) ?? false;
  }

  /**
   * Lists the boxes overlapping a box, each once.
   *
   * @param area The box
   * @returns The boxes
   */
  near(area: TBox): TBox[] {
    if (this.#buckets.size === 0) {
      return [];
    }

    const found = new Set<TBox>();

    this.#visit(area, (key) => {
      for (const entry of this.#buckets.get(key) ?? []) {
        if (boxesOverlap(area, entry.box)) {
          found.add(entry.box);
        }
      }
    });

    return [...found];
  }

  /**
   * Lists what's filed under boxes overlapping a box, each once.
   *
   * @param area The box
   * @returns What the boxes belong to
   */
  itemsNear(area: TBox): T[] {
    const found = new Set<T>();

    this.#visit(area, (key) => {
      for (const entry of this.#buckets.get(key) ?? []) {
        if (boxesOverlap(area, entry.box)) {
          found.add(entry.item);
        }
      }
    });

    return [...found];
  }

  /**
   * Forgets every box.
   */
  clear(): void {
    this.#buckets.clear();
  }

  /**
   * Visits the key of every bucket a box overlaps.
   *
   * @param box The box
   * @param visit Called with each key
   */
  #visit(box: TBox, visit: (key: number) => void): void {
    for (let row = Math.floor(box.top / this.#size); row <= Math.floor(box.bottom / this.#size); row++) {
      for (let column = Math.floor(box.left / this.#size); column <= Math.floor(box.right / this.#size); column++) {
        visit(this.#key(column, row));
      }
    }
  }

  /**
   * Packs a bucket's column and row into one key.
   *
   * @param column The bucket's column
   * @param row The bucket's row
   * @returns The key
   */
  #key(column: number, row: number): number {
    return bucketKey(column, row);
  }
}
