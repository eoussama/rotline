import type { TFragment } from "../src/core/fragment";
import type { TTilesetTile } from "../src/core/props";
import type { TBlock } from "../src/world/lattice";
import type { TBuildingsLayout } from "../src/world/lots";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { propBase, propCatalog } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { groundBefore } from "../src/world/buildings";
import { blocksAround, keyOf, WORLD_CELLS } from "../src/world/lattice";
import { cellsBox } from "../src/world/lots";
import { PIECES } from "../src/world/pieces";
import { TownPlan } from "../src/world/plan";
import { curbTiles } from "../src/world/roads";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "7", "line"];
const RINGS = 3;

/**
 * Grows a seed's town a few rings out from the start, every crossing and block built.
 *
 * @param text The seed
 * @returns The plan, every fragment added, and the level
 */
function grown(text: string) {
  const plan = new TownPlan(seedOf(text)!.value, catalog);
  const size = WORLD_CELLS * CELL_TILES;
  const growing = createLevel(size, size, 32);
  const nodes = Array.from({ length: (RINGS * 2 + 1) ** 2 }, (_, index) => ({ x: (index % (RINGS * 2 + 1)) - RINGS, y: Math.floor(index / (RINGS * 2 + 1)) - RINGS }));
  const fragments: TFragment[] = [...plan.start(), ...nodes.flatMap(node => plan.build(node))];

  for (const fragment of fragments) {
    addFragment(growing, fragment, catalog);
  }

  const blocks = new Map<string, TBlock>(nodes.flatMap(node => blocksAround(node)).map(block => [keyOf(block), block]));
  // Past the shore there's only water, never a block.
  const layouts = [...blocks.values()].filter(block => plan.streets.land.holdsBlock(block)).map(block => plan.layoutOf(block));
  const built = layouts.filter((layout): layout is TBuildingsLayout => layout.kind === "buildings");

  return { fragments, level: growing.level, built, lots: layouts.filter(layout => layout.kind === "lot").length };
}

describe.each(SEEDS)("the town of seed %s", (text) => {
  const { fragments, level, built } = grown(text);

  it("never leaves ground at a block's edge looking walkable: a building stands on it, or a fence closes it off", () => {
    for (const layout of built) {
      const { left, top, right, bottom } = cellsBox(layout.cells);
      const fragment = fragments.find(found => found.walls.some(tile => tile.x === left && tile.y === top))!;
      const shown = fragment.props.map(placement => ({ name: placement.name, image: placement.image, base: propBase(catalog.get(placement.name)!, placement.image) }));
      // Under a building's base, not just its image: a roof's outline dips, showing the ground.
      const hidden = (x: number, y: number): boolean => shown.some(({ name, base }) => /^(?:shop|house|factory)-/.test(name) && base !== null && base.left <= x + 0.5 && x + 0.5 <= base.right && base.top <= y + 0.5)
        || shown.some(({ name, base }) => /^(?:low-wall|yard-fence)-/.test(name) && base !== null && base.left - 0.5 <= x + 0.5 && x + 0.5 <= base.right + 0.5 && base.top - 0.5 <= y + 0.5 && y + 0.5 <= base.bottom + 0.5);
      const edge = [
        ...Array.from({ length: right - left }, (_, index) => [{ x: left + index, y: top }, { x: left + index, y: bottom - 1 }]).flat(),
        ...Array.from({ length: bottom - top }, (_, index) => [{ x: left, y: top + index }, { x: right - 1, y: top + index }]).flat(),
      ];

      expect(edge.filter(tile => !hidden(tile.x, tile.y))).toEqual([]);
    }
  });

  it("walls off every tile of a block of buildings, so no one walks among them, but for the ground before a front that steps back", () => {
    for (const layout of built) {
      const { left, top } = cellsBox(layout.cells);
      const fragment = fragments.find(found => found.walls.some(tile => tile.x === left && tile.y === top))!;
      const before = new Set(fragment.props.filter(({ name }) => /^(?:shop|house|factory)-/.test(name)).flatMap(({ name, image }) => groundBefore(catalog.get(name)!.steps, propBase(catalog.get(name)!, image)!)).map(keyOf));

      expect([...before].every(key => Number(key.split(",")[1]) >= top + CELL_TILES - 3)).toBe(true);

      for (const cell of layout.cells) {
        for (let index = 0; index < CELL_TILES * CELL_TILES; index++) {
          const x = cell.x * CELL_TILES + (index % CELL_TILES);
          const y = cell.y * CELL_TILES + Math.floor(index / CELL_TILES);

          expect(level.grid.solid[y * level.grid.width + x] === true || before.has(keyOf({ x, y }))).toBe(true);
        }
      }
    }
  });

  it("keeps every building inside its block, in one row of cells, reaching only a little over the street behind", () => {
    for (const layout of built) {
      const { left, top, right } = cellsBox(layout.cells);

      expect(layout.cells.every(cell => cell.y === layout.cells[0]!.y)).toBe(true);

      const fragment = fragments.find(found => found.walls.some(tile => tile.x === left && tile.y === top));
      const buildings = (fragment?.props ?? []).filter(placement => /^(?:shop|house|factory)-/.test(placement.name));

      expect(buildings.length).toBeGreaterThan(0);

      for (const placement of buildings) {
        const base = propBase(catalog.get(placement.name)!, placement.image)!;

        expect(base.left).toBeGreaterThanOrEqual(left - 0.01);
        expect(base.right).toBeLessThanOrEqual(right + 0.01);
        expect(base.top).toBeGreaterThanOrEqual(top);
        expect(base.bottom).toBeLessThanOrEqual(top + CELL_TILES + 0.01);
        expect(placement.image.top).toBeGreaterThanOrEqual(top - 1.6);
      }
    }
  });
});

describe("buildings and parks across seeds", () => {
  const towns = SEEDS.map(grown);

  it("build up some blocks with buildings, though lots stay the most", () => {
    const built = towns.reduce((sum, town) => sum + town.built.length, 0);
    const lots = towns.reduce((sum, town) => sum + town.lots, 0);

    expect(built).toBeGreaterThan(SEEDS.length);
    expect(lots).toBeGreaterThan(built);
  });

  it("lay some parks on lawns, with trees", () => {
    const parks = towns.flatMap(town => town.fragments.filter(fragment => fragment.ground.some(ground => ground.piece === PIECES.grass) && fragment.walls.length === 0));

    expect(parks.length).toBeGreaterThan(0);
    expect(parks.some(park => park.props.some(placement => /^(?:tree|park-tree)/.test(placement.name)))).toBe(true);
  });
});

describe.each(SEEDS)("the streets of seed %s", (text) => {
  const { fragments } = grown(text);

  it("stands every hydrant on a curb, never out in the road", () => {
    const pieces = new Map(fragments.flatMap(fragment => fragment.ground).map(({ cell, piece }) => [keyOf(cell), piece]));
    const across: readonly number[] = [PIECES.ew, PIECES.ewCracked, PIECES.ewCracked2];
    const down: readonly number[] = [PIECES.ns, PIECES.nsCracked, PIECES.nsCracked2];
    const hydrants = fragments.flatMap(fragment => fragment.props).filter(placement => placement.name === "hydrant");

    expect(hydrants.length).toBeGreaterThan(0);

    for (const { image } of hydrants) {
      const base = propBase(catalog.get("hydrant")!, image)!;
      const tile = { x: Math.floor((base.left + base.right) / 2), y: Math.floor((base.top + base.bottom) / 2) };
      const cell = { x: Math.floor(tile.x / CELL_TILES), y: Math.floor(tile.y / CELL_TILES) };
      const piece = pieces.get(keyOf(cell)) ?? -1;
      const curbs = across.includes(piece) ? [curbTiles({ kind: "across", corner: { x: cell.x * CELL_TILES, y: cell.y * CELL_TILES } })] : down.includes(piece) ? [curbTiles({ kind: "down", corner: { x: cell.x * CELL_TILES, y: cell.y * CELL_TILES } })] : [];

      expect(curbs.flat().some(curb => curb.x === tile.x && curb.y === tile.y)).toBe(true);
    }
  });
});
