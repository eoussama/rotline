import type { TAddedProp, TFire } from "../src/core/fragment";
import type { TTile } from "../src/core/grid";
import type { TLevel } from "../src/core/level";
import type { TTilesetTile } from "../src/core/props";
import type { TNode } from "../src/world/lattice";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BARRELS } from "../src/content/barrels";
import { BoxIndex } from "../src/core/box-index";
import { resolveCircle } from "../src/core/collision";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES, isSolid, tileAt } from "../src/core/grid";
import { createLevelState, moverGrid, openDoor, regionOf } from "../src/core/level";
import { propCatalog } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { inBox, offset } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { fireTiles } from "../src/world/burning";
import { CAR_PROPS } from "../src/world/cars";
import { nodeCell, ringOf, WORLD_CELLS } from "../src/world/lattice";
import { PIECES } from "../src/world/pieces";
import { TownPlan } from "../src/world/plan";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "7"];
const TILE = 32;

/**
 * A town built some rings out, with what went into it.
 */
interface TTown {
  readonly plan: TownPlan;
  readonly level: TLevel;
  readonly laid: ReadonlySet<number>;
  readonly props: readonly TAddedProp[];
  readonly fires: readonly TFire[];
  /** The cells the sea lies on, by index */
  readonly sea: ReadonlySet<number>;
  readonly nodes: readonly TNode[];
}

/**
 * Builds a seed's town.
 *
 * @param text The seed
 * @param rings How many rings of crossings out
 * @returns The town
 */
function build(text: string, rings: number): TTown {
  const plan = new TownPlan(seedOf(text)!.value, catalog);
  const growing = createLevel(WORLD_CELLS * CELL_TILES, WORLD_CELLS * CELL_TILES, TILE);
  const across = rings * 2 + 1;
  const nodes = Array.from({ length: across * across }, (_, index) => ({ x: (index % across) - rings, y: Math.floor(index / across) - rings })).sort((a, b) => ringOf(a) - ringOf(b));
  const fragments = [...plan.start(), ...nodes.flatMap(node => plan.build(node))];
  const added = fragments.map(fragment => addFragment(growing, fragment, catalog));

  return {
    plan,
    level: growing.level,
    laid: growing.laid,
    props: added.flatMap(({ props }) => props),
    fires: added.flatMap(({ fires }) => fires),
    sea: new Set(added.flatMap(({ ground }) => ground).filter(({ piece }) => piece === PIECES.sea).map(({ cell }) => cell.y * WORLD_CELLS + cell.x)),
    nodes,
  };
}

/**
 * Gets the index of a tile in a town's grid.
 *
 * @param level The town
 * @param tile The tile
 * @returns The index
 */
function indexOf(level: TLevel, tile: TTile): number {
  return tile.y * level.grid.width + tile.x;
}

describe.each(SEEDS)("the ground of seed %s", (text) => {
  const town = build(text, 3);
  const { level, fires, props } = town;
  const openings = [...level.doors, ...level.windows].flatMap(({ tiles }) => tiles);

  it("burns here and there, never at a door or a window, nor where a tall prop hides it", () => {
    const passages = new Set(openings.map(tile => indexOf(level, tile)));

    expect(fires.length).toBeGreaterThan(3);

    for (const fire of fires) {
      expect(fireTiles(fire).some(tile => passages.has(indexOf(level, tile)))).toBe(false);
      expect(level.covers.some(cover => inBox({ x: fire.x * TILE, y: fire.y * TILE }, cover))).toBe(false);
    }
  });

  it("keeps every tile a fire burns clear, however far its flames reach", () => {
    for (const fire of fires) {
      const kept = new Set(fireTiles(fire).map(tile => indexOf(level, tile)));
      const at = { x: fire.x * TILE, y: fire.y * TILE };

      for (let step = 0; step < 32; step++) {
        const edge = offset(at, (step / 32) * Math.PI * 2, SETTINGS.fires.reach - 0.01);

        expect(kept.has(indexOf(level, tileAt(level.grid, edge)))).toBe(true);
      }
    }
  });

  it("never makes anyone walk through fire: all that's reached with every door open is reached around it", () => {
    const opened = level.doors.reduce(openDoor, createLevelState(level));
    const grid = moverGrid(level, opened, "player");
    const burning = new Set(fires.flatMap(fireTiles).map(tile => indexOf(level, tile)));
    const around = regionOf({ ...grid, solid: grid.solid.map((solid, index) => solid || burning.has(index)) }, level.playerSpawn);
    const cut = [...regionOf(grid, level.playerSpawn)].filter(index => !burning.has(index) && !around.has(index));

    expect(cut).toEqual([]);
  });

  it("shows something wherever walkers come up to closed ground: a prop, a machine or stand, the sea, or a passage's own boards", () => {
    const { width, solid } = level.grid;
    const standing = [...level.stations.map(({ tile }) => tile), ...level.perks.map(({ tile }) => tile), ...level.boxes, ...level.traps.map(({ terminal }) => terminal)];
    const shown = new Set([...openings, ...standing].map(tile => indexOf(level, tile)));

    for (const { image } of props) {
      for (let y = Math.floor(image.top); y < image.bottom; y++) {
        for (let x = Math.floor(image.left); x < image.right; x++) {
          shown.add(y * width + x);
        }
      }
    }

    const bare = solid.flatMap((closed, index) => {
      const cell = Math.floor(Math.floor(index / width) / CELL_TILES) * WORLD_CELLS + Math.floor((index % width) / CELL_TILES);

      const beside = [1, -1, width, -width].some(step => solid[index + step] === false);

      return closed && beside && town.laid.has(cell) && !town.sea.has(cell) && !shown.has(index) ? [`${index % width},${Math.floor(index / width)}`] : [];
    });

    expect(bare).toEqual([]);
  });

  it("has no two cars start on the same tile, which is what they're told apart by", () => {
    const cars = props.filter(({ spec, base }) => base !== null && CAR_PROPS.has(spec.name)).map(({ base }) => `${Math.floor(base!.left)},${Math.floor(base!.top)}`);

    expect(cars.length).toBeGreaterThan(5);
    expect(new Set(cars).size).toBe(cars.length);
  });

  it("keeps the ground clear before and behind the windows beside a barricade's door", () => {
    // A barricade's window stands in line with its door, right beside it.
    const doors = new Set(level.doors.flatMap(({ tiles }) => tiles).map(tile => indexOf(level, tile)));
    const built = ({ x, y }: TTile): boolean => town.laid.has(Math.floor(y / CELL_TILES) * WORLD_CELLS + Math.floor(x / CELL_TILES));
    const beside = level.windows.filter(({ tiles }) => tiles.some(({ x, y }) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx = 0, dy = 0]) => doors.has(indexOf(level, { x: x + dx, y: y + dy })))));

    expect(beside.length).toBeGreaterThan(0);

    for (const { tiles } of beside) {
      const upright = tiles.every(({ x }) => x === tiles[0]?.x);

      for (const { x, y } of tiles) {
        // What lies past the last crossings isn't built yet.
        for (const ahead of [-1, 1].map(step => (upright ? { x: x + step, y } : { x, y: y + step })).filter(built)) {
          expect(isSolid(level.grid, ahead.x, ahead.y)).toBe(false);
        }
      }
    }
  });

  it("lets no body, however it squeezes, past a barricade that hasn't been paid for", () => {
    const grid = moverGrid(level, createLevelState(level), "player");
    const boxes = new BoxIndex<number>(64);
    const step = 4;
    const { radius } = SETTINGS.player;
    const columns = (grid.width * TILE) / step;
    const seen = new Uint8Array(columns * columns);

    [...level.blockers.map(({ box }) => box), ...level.bases].forEach((box, index) => boxes.add(box, index));

    const free = (column: number, row: number): boolean => {
      const at = { x: (column + 0.5) * step, y: (row + 0.5) * step };
      const resolved = resolveCircle(grid, at, radius, boxes.near({ left: at.x - radius, top: at.y - radius, right: at.x + radius, bottom: at.y + radius }));

      return resolved.x === at.x && resolved.y === at.y;
    };
    const areaAt = new Map(town.nodes.filter(node => town.plan.streets.land.holds(node)).map((node) => {
      const cell = nodeCell(node);

      return [cell.y * WORLD_CELLS + cell.x, town.plan.streets.groundAt(cell)?.area];
    }));
    const wide = (CELL_TILES * TILE) / step;

    // Only the crossings a ring in, whose surroundings are all built.
    for (const node of town.nodes.filter(node => ringOf(node) <= 2 && town.plan.streets.land.holds(node))) {
      const cell = nodeCell(node);
      const queue = Array.from({ length: wide * wide }, (_, index) => ({ column: cell.x * wide + (index % wide), row: cell.y * wide + Math.floor(index / wide) }))
        .filter(({ column, row }) => seen[row * columns + column] === 0 && free(column, row))
        .slice(0, 1)
        .map(({ column, row }) => row * columns + column);
      const areas = new Set<unknown>();

      for (const spot of queue) {
        seen[spot] = 1;
      }

      while (queue.length > 0) {
        const spot = queue.pop()!;
        const column = spot % columns;
        const row = (spot - column) / columns;
        const area = areaAt.get(Math.floor(row / wide) * WORLD_CELLS + Math.floor(column / wide));

        if (area !== undefined) {
          areas.add(area);
        }

        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const next = (row + dy) * columns + column + dx;

          if (seen[next] === 0 && free(column + dx, row + dy)) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }

      expect(areas.size).toBeLessThanOrEqual(1);
    }
  }, 60000);
});

describe("barrels", () => {
  it("come in every kind, each with a look of its own", () => {
    const kinds = new Set(SEEDS.flatMap(text => build(text, 3).level.barrels.map(({ kind }) => kind)));
    const looks = Object.values(BARRELS).map(({ prop }) => prop);

    expect([...kinds].sort()).toEqual(Object.keys(BARRELS).sort());
    expect(new Set([...looks, "barrel-plain"]).size).toBe(looks.length + 1);
    expect([...looks, "barrel-plain"].every(prop => catalog.has(prop))).toBe(true);
  });

  it("spill what they hold, all but the red ones, which blow up", () => {
    expect(Object.entries(BARRELS).filter(([, { spill }]) => spill === null).map(([id]) => id)).toEqual(["explosive"]);
  });

  it("do something in the rain too, where fire doesn't take", () => {
    const takes = Object.entries(BARRELS).filter(([, { blast, spill }]) => blast ?? (spill && spill.kind !== "fire")).map(([id]) => id);

    expect(takes).toEqual(Object.keys(BARRELS));
  });
});
