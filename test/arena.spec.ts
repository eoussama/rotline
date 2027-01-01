import type { TTile } from "../src/core/grid";
import type { TTilesetTile } from "../src/core/props";
import type { TArena } from "../src/world/arena";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { TRAP_PERKS } from "../src/content/perks";
import { IDLE_PERKS } from "../src/content/versus";
import { FULL_STOCK, inStock } from "../src/core/armory";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { regionOf } from "../src/core/level";
import { propCatalog } from "../src/core/props";
import { SETTINGS } from "../src/settings";
import { Level } from "../src/systems/level";
import { arenaGround, arenaNodes, arenasOf, AROUND, matchStock } from "../src/world/arena";
import { insideWorld, ringOf, WORLD_CELLS } from "../src/world/lattice";
import { matchPlan, TownPlan } from "../src/world/plan";
import { Streets } from "../src/world/streets";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SIZE = WORLD_CELLS * CELL_TILES;
const STOCK = matchStock(FULL_STOCK);
const SEEDS = Array.from({ length: 24 }, (_, index) => 1 + index * 7919);
const MATCHES = SEEDS.flatMap(seed => [2, 4].map(players => [seed, players] as const));

/**
 * An arena built whole, with all that can be seen from it.
 */
interface TBuiltArena {
  readonly plan: TownPlan;
  readonly arena: TArena;
  readonly level: Level;
  /** Checks whether players can walk to a tile, or to the one right beside it */
  readonly reached: (tile: TTile) => boolean;
  readonly near: (tile: TTile) => boolean;
  /** Every tile they can walk to */
  readonly region: ReadonlySet<number>;
}

/**
 * Builds a seed's arena, with every window in it broken in.
 *
 * @param seed The seed
 * @param players How many play
 * @returns What there is
 */
function build(seed: number, players: number): TBuiltArena {
  const plan = matchPlan(seed, catalog, STOCK, players, null);
  const arena = plan.arena as TArena;
  const growing = createLevel(SIZE, SIZE, SETTINGS.tileSize);
  const level = new Level(growing.level);

  for (const fragment of [...plan.start(), ...arenaNodes(arena, AROUND).flatMap(node => plan.build(node))]) {
    level.grow(addFragment(growing, fragment, catalog));
  }

  // As zombies see it, where the gaps between a fence and a wall are shut too, with players' windows.
  const region = regionOf(level.grid("zombie"), level.data.playerSpawn);
  const reached = (tile: TTile): boolean => region.has(tile.y * SIZE + tile.x);

  return { plan, arena, level, region, reached, near: tile => [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([x = 0, y = 0]) => reached({ x: tile.x + x, y: tile.y + y })) };
}

describe("arenas", () => {
  it.each(MATCHES)("keeps everyone in it: seed %i for %i", (seed, players) => {
    const { plan, arena, level, region } = build(seed, players);
    const areaAt = (x: number, y: number): string | undefined => plan.streets.groundAt({ x: Math.floor(x / CELL_TILES), y: Math.floor(y / CELL_TILES) })?.area;
    const { x, y } = level.data.playerSpawn;
    const areas = new Set([...region].map(index => areaAt(index % SIZE, Math.floor(index / SIZE))));

    // Rooms and nooks in walls aren't part of any area; every street and square is.
    areas.delete(undefined);

    expect([...areas]).toEqual([areaAt(x, y)]);
    expect(arenaNodes(arena, AROUND).every(insideWorld)).toBe(true);
    expect(arenaNodes(arena).every(node => ringOf(node) >= 4)).toBe(true);
  });

  it.each(MATCHES)("holds all a match needs, all of it in reach: seed %i for %i", (seed, players) => {
    const { plan, level, reached, near } = build(seed, players);
    const { boxes, perks, stations, playerSpawn } = level.data;
    const kinds = stations.filter(({ tile }) => near({ x: tile.x, y: tile.y + 1 })).map(({ station }) => station.kind);

    expect(level.clearOf([playerSpawn])).toEqual([playerSpawn]);
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.every(near)).toBe(true);
    expect(perks.length).toBeGreaterThanOrEqual(3);
    expect(perks.every(({ tile }) => near(tile))).toBe(true);
    expect(kinds.filter(kind => kind === "bench")).toHaveLength(1);
    expect(kinds.filter(kind => ["gun", "melee", "explosive"].includes(kind)).length).toBeGreaterThan(0);
    // Enough places to come in at that no one can watch them all, and for zombies as well.
    expect(level.clearOf(plan.spots).filter(reached).length).toBeGreaterThanOrEqual(players * 8);
    expect(level.spawns.length).toBeGreaterThanOrEqual(3);
  });

  it.each(MATCHES)("has ground everywhere it can be looked at: seed %i for %i", (seed, players) => {
    const plan = matchPlan(seed, catalog, STOCK, players, null);
    const arena = plan.arena as TArena;
    const growing = createLevel(SIZE, SIZE, SETTINGS.tileSize);
    const laid = new Set([...plan.start(), ...arenaNodes(arena, AROUND).flatMap(node => plan.build(node))].flatMap(fragment => addFragment(growing, fragment, catalog).ground.map(({ cell }) => `${cell.x},${cell.y}`)));
    const { left, top, right, bottom } = arenaGround(arena);
    const across = (right - left) / CELL_TILES;
    const cells = Array.from({ length: across * ((bottom - top) / CELL_TILES) }, (_, index) => `${left / CELL_TILES + (index % across)},${top / CELL_TILES + Math.floor(index / across)}`);

    expect(cells.length).toBeGreaterThan(100);
    expect(cells.filter(cell => !laid.has(cell))).toEqual([]);
  });

  it("holds nothing that has no use in a match", () => {
    const { level } = build(77, 4);

    expect(level.data.stations.some(({ station }) => station.kind === "defense")).toBe(false);
    expect(level.data.perks.some(({ perk }) => [...IDLE_PERKS, ...Object.values(TRAP_PERKS)].includes(perk))).toBe(false);
    expect(inStock(STOCK, "gun", "smg")).toBe(true);
    expect(inStock(STOCK, "companion", "pug")).toBe(false);
  });

  it("comes out the same every time", () => {
    const [one, other] = [matchPlan(5, catalog, STOCK, 4, null), matchPlan(5, catalog, STOCK, 4, null)];

    expect(one.arena).toEqual(other.arena);
    expect(one.start()).toEqual(other.start());
  });

  it.each(["park", "docks", "industrial"] as const)("looks for the kind of place that was asked for, such as %s", (place) => {
    const found = SEEDS.filter((seed) => {
      const plan = matchPlan(seed, catalog, STOCK, 2, place);

      return plan.streets.district({ x: Math.floor((plan.arena!.from.x + plan.arena!.to.x) / 2), y: plan.arena!.from.y }) === place;
    });

    expect(found.length).toBeGreaterThan(SEEDS.length / 3);
  }, 60000);

  it("has room in nearly any town, and the whole town where there's none", () => {
    expect(Array.from({ length: 300 }, (_, seed) => arenasOf(seed, new Streets(seed), 4).length).every(count => count > 0)).toBe(true);
    expect(new TownPlan(1, catalog).arena).toBeNull();
    expect(new TownPlan(1, catalog).spots).toEqual([]);
  }, 60000);
});
