import { describe, expect, it } from "vitest";

import { BoxIndex } from "../src/core/box-index";



describe("the box index", () => {
  const index = new BoxIndex<string>(64);
  const crate = { left: 10, top: 10, right: 50, bottom: 50 };
  // Wider than a bucket, so it's filed under several.
  const container = { left: 100, top: 0, right: 300, bottom: 40 };

  index.add(crate, "crate");
  index.add(container, "container");

  it("finds what holds a point, and nothing else", () => {
    expect(index.at({ x: 20, y: 20 })).toEqual(["crate"]);
    expect(index.at({ x: 250, y: 20 })).toEqual(["container"]);
    expect(index.at({ x: 60, y: 60 })).toEqual([]);
    expect(index.holds({ x: 20, y: 20 })).toBe(true);
    expect(index.holds({ x: 60, y: 60 })).toBe(false);
    expect(index.holds({ x: 9000, y: 9000 })).toBe(false);
  });

  it("lists each box overlapping an area once, however many buckets it spans", () => {
    expect(index.near({ left: 0, top: 0, right: 400, bottom: 100 })).toEqual(expect.arrayContaining([crate, container]));
    expect(index.near({ left: 0, top: 0, right: 400, bottom: 100 })).toHaveLength(2);
    expect(index.near({ left: 60, top: 60, right: 90, bottom: 90 })).toEqual([]);
  });

  it("lists what the boxes overlapping an area belong to, each once", () => {
    expect(index.itemsNear({ left: 0, top: 0, right: 400, bottom: 100 }).sort()).toEqual(["container", "crate"]);
    expect(index.itemsNear({ left: 120, top: 0, right: 140, bottom: 10 })).toEqual(["container"]);
    expect(index.itemsNear({ left: 60, top: 60, right: 90, bottom: 90 })).toEqual([]);
  });

  it("forgets everything when cleared", () => {
    const fresh = new BoxIndex<string>(64);

    fresh.add(crate, "crate");
    fresh.clear();

    expect(fresh.at({ x: 20, y: 20 })).toEqual([]);
  });
});
