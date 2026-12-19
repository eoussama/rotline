import { isDefined } from "@eoussama/core";



/**
 * Where pooled items live while in use, such as an Excalibur scene.
 */
export interface TPoolHost<T> {
  add: (item: T) => void;
  remove: (item: T) => void;
}

/**
 * Reuses items instead of creating new ones: released items wait in the pool, out of the host,
 * until they are acquired again. Keeps garbage low when many bullets, zombies or pickups come
 * and go.
 */
export class ActorPool<T> {
  readonly #host: TPoolHost<T>;
  readonly #create: () => T;
  readonly #active: T[] = [];
  readonly #idle: T[] = [];

  /**
   * Creates an empty pool.
   *
   * @param host Where items live while in use
   * @param create Makes a new item when none are idle
   */
  constructor(host: TPoolHost<T>, create: () => T) {
    this.#host = host;
    this.#create = create;
  }

  /**
   * The items in use, in the order they were acquired.
   *
   * @returns The active items
   */
  get active(): readonly T[] {
    return this.#active;
  }

  /**
   * Every item the pool owns, in use or idle.
   *
   * @returns All items
   */
  get all(): readonly T[] {
    return [...this.#active, ...this.#idle];
  }

  /**
   * Makes items ahead of time, idle, until the pool owns at least a number of them: for items slow
   * to make, such as those that compile a shader, so none is made in the middle of a fight.
   *
   * @param count How many items the pool should own
   * @returns The pool
   */
  stock(count: number): this {
    for (let owned = this.#active.length + this.#idle.length; owned < count; owned++) {
      this.#idle.push(this.#create());
    }

    return this;
  }

  /**
   * Takes an idle item, or creates one, and puts it in the host.
   *
   * @returns The item, ready to be set up by the caller
   */
  acquire(): T {
    const item = this.#idle.pop() ?? this.#create();

    this.#active.push(item);
    this.#host.add(item);

    return item;
  }

  /**
   * Takes an item like {@link acquire}, but keeps at most a number in use: past it, the oldest
   * one in use is released first and reused.
   *
   * @param limit The most items in use at once
   * @returns The item, ready to be set up by the caller
   */
  acquireWithin(limit: number): T {
    if (this.#active.length >= limit) {
      this.#release(0);
    }

    return this.acquire();
  }

  /**
   * Takes an item out of the host and back into the pool. Items not in use are ignored.
   *
   * @param item The item
   */
  release(item: T): void {
    const index = this.#active.indexOf(item);

    if (index !== -1) {
      this.#release(index);
    }
  }

  /**
   * Visits every item in use, releasing those the visitor doesn't keep.
   *
   * @param keep Returns whether to keep an item in use
   */
  sweep(keep: (item: T) => boolean): void {
    for (let index = this.#active.length - 1; index >= 0; index--) {
      const item = this.#active[index];

      if (isDefined(item) && !keep(item)) {
        this.#release(index);
      }
    }
  }

  /**
   * Releases every item in use.
   */
  reset(): void {
    this.sweep(() => false);
  }

  /**
   * Releases the item at an index of the active list.
   *
   * @param index The index
   */
  #release(index: number): void {
    const [item] = this.#active.splice(index, 1);

    if (isDefined(item)) {
      this.#host.remove(item);
      this.#idle.push(item);
    }
  }
}
