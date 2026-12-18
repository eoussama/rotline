import { describe, expect, it } from "vitest";

import { SpatialHash } from "../src/core/spatial-hash";



describe("spatialHash", () => {
  /**
   * Collects the items a query visits.
   *
   * @param hash The hash
   * @param x The query x
   * @param y The query y
   * @param radius The query radius
   * @returns The visited items
   */
  function near(hash: SpatialHash<string>, x: number, y: number, radius: number): string[] {
    const found: string[] = [];

    hash.query(x, y, radius, item => found.push(item));

    return found.sort();
  }

  it("finds items in nearby buckets only", () => {
    const hash = new SpatialHash<string>(50);

    hash.insert("a", 10, 10);
    hash.insert("b", 60, 10);
    hash.insert("far", 500, 500);

    expect(near(hash, 20, 20, 30)).toEqual(["a", "b"]);
    expect(near(hash, 500, 500, 10)).toEqual(["far"]);
  });

  it("handles negative positions", () => {
    const hash = new SpatialHash<string>(50);

    hash.insert("neg", -20, -20);

    expect(near(hash, -10, -10, 5)).toEqual(["neg"]);
  });

  it("forgets everything when cleared", () => {
    const hash = new SpatialHash<string>(50);

    hash.insert("a", 10, 10);
    hash.clear();

    expect(near(hash, 10, 10, 30)).toEqual([]);
  });
});
