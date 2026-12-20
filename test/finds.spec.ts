import type { TTilesetTile } from "../src/core/props";
import type { TNode } from "../src/world/lattice";
import type { TSectorFind } from "../src/world/plan";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { propCatalog } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { insideWorld, keyOf, ringOf, WORLD_CELLS } from "../src/world/lattice";
import { sectorFind, sectorOf, TownPlan } from "../src/world/plan";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor"];

/**
 * Lists every crossing in the world.
 *
 * @returns The crossings
 */
function everyNode(): TNode[] {
  const reach = WORLD_CELLS;

  return Array.from({ length: (reach * 2 + 1) ** 2 }, (_, index) => ({ x: (index % (reach * 2 + 1)) - reach, y: Math.floor(index / (reach * 2 + 1)) - reach })).filter(insideWorld);
}

/**
 * Finds where a find stands, in crossings: at its crossing, or for one inside a lot, the middle of
 * the lot's block.
 *
 * @param find The find
 * @returns Its position
 */
function positionOf(find: TSectorFind): { x: number; y: number } {
  const { place } = find;

  return place.kind === "crossing" ? place.node : { x: place.block.x + 0.5, y: place.block.y + 0.5 };
}

describe.each(SEEDS)("the finds of seed %s", (text) => {
  const seed = seedOf(text)!.value;
  const plan = new TownPlan(seed, catalog);
  const nodes = everyNode();
  const sectors = [...new Map(nodes.map(node => [keyOf(sectorOf(node)), sectorOf(node)])).values()];
  const finds = sectors.flatMap(sector => plan.find(sector) ?? []);

  it("spreads finds over the whole town, not just around the start", () => {
    expect(finds.length).toBeGreaterThan(sectors.length * 0.6);
    expect(Math.max(...finds.map(find => ringOf(positionOf(find))))).toBeGreaterThan(10);
    expect(finds.every(({ place }) => place.kind === "lot" || ringOf(place.node) > 3)).toBe(true);
  });

  it("keeps finds apart: two crossings, or a block when one stands inside a lot", () => {
    for (const [index, find] of finds.entries()) {
      for (const other of finds.slice(index + 1)) {
        const [a, b] = [positionOf(find), positionOf(other)];
        const apart = find.place.kind === "crossing" && other.place.kind === "crossing" ? 2 : 1;

        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(apart);
      }
    }
  });

  it("finds every kind out there: perk machines, benches, box spots, stands and supply crates", () => {
    expect(new Set(finds.map(({ landmark }) => landmark.kind))).toEqual(new Set(["perk", "bench", "box", "stand", "defense"]));
  });

  it("builds each find where it stands, a bench on a wall", () => {
    const atCrossing = finds.find(({ landmark, place }) => landmark.kind === "bench" && place.kind === "crossing")!;
    const inLot = finds.find(({ place }) => place.kind === "lot")!;
    const node = atCrossing.place.kind === "crossing" ? atCrossing.place.node : { x: 0, y: 0 };
    const block = inLot.place.kind === "lot" ? inLot.place.block : { x: 0, y: 0 };

    expect(plan.landmarksAt(node)).toEqual([atCrossing.landmark]);
    expect(new TownPlan(seed, catalog).build(node).at(-1)!.stations.some(({ station }) => station.kind === "bench")).toBe(true);

    // The lot is built with the crossing at its bottom right corner, its find inside.
    const [first] = plan.layoutOf(block).cells;
    const lot = new TownPlan(seed, catalog).build({ x: block.x + 1, y: block.y + 1 }).find(fragment => fragment.ground.some(({ cell }) => keyOf(cell) === keyOf(first!)))!;
    const placed = {
      perk: lot.perks.length,
      box: lot.boxes.length,
      bench: lot.stations.filter(({ station }) => station.kind === "bench").length,
      defense: lot.stations.filter(({ station }) => station.kind === "defense").length,
      stand: lot.stations.filter(({ station }) => station.kind === "gun" || station.kind === "melee").length,
    };

    expect(placed[inLot.landmark.kind]).toBeGreaterThan(0);
  });

  it("finds the same, whatever order the town is built in", () => {
    const backward = new TownPlan(seed, catalog);
    const reversed = [...sectors].reverse().flatMap(sector => backward.find(sector) ?? []);

    expect(new Set(reversed.map(find => JSON.stringify(find)))).toEqual(new Set(finds.map(find => JSON.stringify(find))));
  });
});

describe("sectorFind", () => {
  const room = (crossing: number, lot: boolean) => ({ crossing: () => crossing, lot: () => lot });

  it("finds nothing in the start's sector, which the start's own landmarks fill", () => {
    expect(sectorFind(1, sectorOf({ x: 0, y: 0 }), room(2, true))).toBeNull();
  });

  it("stands at a crossing where there's room, else in a lot, else nowhere", () => {
    expect(sectorFind(1, { x: 3, y: 2 }, room(1, true))?.place.kind).toBe("crossing");
    expect(sectorFind(1, { x: 3, y: 2 }, room(0, true))?.place.kind).toBe("lot");
    expect(sectorFind(1, { x: 3, y: 2 }, room(0, false))).toBeNull();
  });
});
