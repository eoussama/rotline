import type { TFragment } from "../src/core/fragment";
import type { TTilesetTile } from "../src/core/props";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { addFragment, createLevel, levelOf } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { propCatalog } from "../src/core/props";
import { WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";
import { startFragment } from "../src/world/start";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const size = WORLD_CELLS * CELL_TILES;
const start = startFragment(1, catalog);
// Everything the start's first step grows, as one piece.
const grown = new TownPlan(7, catalog).start().slice(1);
const outer: TFragment = {
  ground: grown.flatMap(fragment => fragment.ground),
  walls: grown.flatMap(fragment => fragment.walls),
  props: grown.flatMap(fragment => fragment.props),
  player: null,
  spawns: grown.flatMap(fragment => fragment.spawns),
  stations: grown.flatMap(fragment => fragment.stations),
  doors: grown.flatMap(fragment => fragment.doors),
  windows: grown.flatMap(fragment => fragment.windows),
  perks: grown.flatMap(fragment => fragment.perks),
  boxes: grown.flatMap(fragment => fragment.boxes),
  traps: grown.flatMap(fragment => fragment.traps),
  terminals: grown.flatMap(fragment => fragment.terminals),
  barrels: grown.flatMap(fragment => fragment.barrels),
};

/**
 * Lists values in a fixed order, to compare lists whose order follows the order fragments came in.
 *
 * @param list The values
 * @returns Them, each as text, sorted
 */
function sorted(list: readonly unknown[]): string[] {
  return list.map(item => JSON.stringify(item)).sort();
}

describe("adding fragments", () => {
  it("builds the same level whichever piece of the town comes first", () => {
    const forward = levelOf(size, size, 32, [start, outer], catalog);
    const backward = levelOf(size, size, 32, [outer, start], catalog);

    expect(backward.grid.solid).toEqual(forward.grid.solid);
    expect(backward.wallFront).toEqual(forward.wallFront);
    expect([...backward.low].sort()).toEqual([...forward.low].sort());
    expect([...backward.margins].sort()).toEqual([...forward.margins].sort());
    expect(sorted(backward.bulks.map(({ covers }) => covers))).toEqual(sorted(forward.bulks.map(({ covers }) => covers)));
    expect(sorted(backward.stations)).toEqual(sorted(forward.stations));
    expect(backward.bounds).toEqual(forward.bounds);
  });

  it("keeps a prop's walls when ground is laid under it later", () => {
    const level = levelOf(size, size, 32, [start, outer], catalog);
    const walled = level.grid.solid.filter(Boolean).length;
    const relaid = levelOf(size, size, 32, [start, outer, { ...outer, props: [], spawns: [], stations: [], doors: [], windows: [], perks: [], boxes: [], traps: [], terminals: [], barrels: [] }], catalog);

    expect(relaid.grid.solid.filter(Boolean).length).toBe(walled);
  });

  it("holds a stand back until its wall and the ground in front of it are both in", () => {
    const growing = createLevel(size, size, 32);
    const stands = { ...outer, ground: [], props: [], spawns: [], doors: [], windows: [], perks: [], boxes: [], traps: [], terminals: [], barrels: [] };
    const early = addFragment(growing, stands, catalog);
    const walls = addFragment(growing, start, catalog);
    const ground = addFragment(growing, { ...outer, stations: [] }, catalog);

    expect(early.stations).toEqual([]);
    expect(walls.stations.map(({ station }) => station)).not.toContainEqual({ kind: "gun", gun: "smg" });
    expect(ground.stations.map(({ station }) => station)).toContainEqual({ kind: "gun", gun: "smg" });
  });
});
