import { describe, expect, it } from "vitest";

import { ActorPool } from "../src/systems/actor-pool";



/**
 * A host that records what it holds, standing in for a scene.
 *
 * @returns The host and the set it fills
 */
function host() {
  const items = new Set<{ id: number }>();

  return { items, host: { add: (item: { id: number }) => items.add(item), remove: (item: { id: number }) => items.delete(item) } };
}

/**
 * Builds a pool of numbered items.
 *
 * @returns The pool, its host's contents, and how many items were created
 */
function pool() {
  const { items, host: target } = host();
  let created = 0;
  const actors = new ActorPool(target, () => ({ id: ++created }));

  return { actors, items, created: () => created };
}

describe("actorPool", () => {
  it("creates items on demand and puts them in the host", () => {
    const { actors, items } = pool();
    const first = actors.acquire();

    expect(actors.active).toEqual([first]);
    expect(items.has(first)).toBe(true);
  });

  it("reuses released items instead of creating new ones", () => {
    const { actors, items, created } = pool();
    const first = actors.acquire();

    actors.release(first);

    expect(items.has(first)).toBe(false);
    expect(actors.acquire()).toBe(first);
    expect(created()).toBe(1);
  });

  it("ignores releasing an item that isn't in use", () => {
    const { actors } = pool();
    const first = actors.acquire();

    actors.release(first);
    actors.release(first);

    expect(actors.all).toEqual([first]);
  });

  it("sweeps out the items the visitor doesn't keep", () => {
    const { actors, items } = pool();
    const [a, b, c] = [actors.acquire(), actors.acquire(), actors.acquire()];

    actors.sweep(item => item !== b);

    expect(actors.active).toEqual([a, c]);
    expect(items.has(b)).toBe(false);
  });

  it("releases everything on reset, keeping it for reuse", () => {
    const { actors, items } = pool();

    actors.acquire();
    actors.acquire();
    actors.reset();

    expect(actors.active).toEqual([]);
    expect(items.size).toBe(0);
    expect(actors.all).toHaveLength(2);
  });

  it("reuses the oldest item in use once the limit is reached", () => {
    const { actors, items, created } = pool();
    const first = actors.acquire();
    const second = actors.acquire();
    const third = actors.acquireWithin(2);

    expect(third).toBe(first);
    expect(actors.active).toEqual([second, first]);
    expect(items.size).toBe(2);
    expect(created()).toBe(2);
  });

  it("stocks idle items ahead of time, out of the host, and uses them before making more", () => {
    const { actors, items, created } = pool();

    actors.stock(3);
    expect(created()).toBe(3);
    expect(items.size).toBe(0);

    actors.acquire();
    actors.stock(2);
    expect(created()).toBe(3);
    expect(actors.all).toHaveLength(3);
  });
});
