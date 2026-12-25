import type { TFragment } from "../src/core/fragment";
import type { TGrid, TTile } from "../src/core/grid";
import type { TLevel, TLevelState } from "../src/core/level";
import type { TTilesetTile } from "../src/core/props";
import type { TNode } from "../src/world/lattice";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BoxIndex } from "../src/core/box-index";
import { resolveCircle } from "../src/core/collision";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES, isSolid, tileAt } from "../src/core/grid";
import { activeSpawns, backingMiddle, columnsAt, createLevelState, moverGrid, openDoor, regionOf, standMiddle } from "../src/core/level";
import { imageForBase, isSmall, propBase, propCatalog, struckPart } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { inBox } from "../src/core/vec";
import { SETTINGS } from "../src/settings";
import { Level } from "../src/systems/level";
import { insideWorld, ringOf, WORLD_CELLS } from "../src/world/lattice";
import { TownPlan } from "../src/world/plan";



// The props as the game sees them, from the tileset the sprite baker writes.
const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const size = WORLD_CELLS * CELL_TILES;
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "7", "ZZZZZZ", "line", "horde", "2048", "QWERTY", "brute", "a", "MNPQRS", "999999", "bloater", "town", "east", "HJKLMN", "ash", "last"];

/**
 * Lists every crossing within some rings of the start.
 *
 * @param rings How many rings out
 * @returns The crossings, ring by ring
 */
function crossingsWithin(rings: number): TNode[] {
  const nodes: TNode[] = [];

  for (let y = -rings; y <= rings; y++) {
    for (let x = -rings; x <= rings; x++) {
      nodes.push({ x, y });
    }
  }

  return nodes.sort((a, b) => ringOf(a) - ringOf(b));
}

/**
 * Grows a seed's town as if the player had reached some crossings, in an order.
 *
 * @param text The seed
 * @param reached The crossings reached, in order
 * @returns The level
 */
function grow(text: string, reached: readonly TNode[]): TLevel {
  const plan = new TownPlan(seedOf(text)!.value, catalog);
  const growing = createLevel(size, size, 32);
  const fragments: TFragment[] = [...plan.start(), ...reached.flatMap(node => plan.reach(node))];

  for (const fragment of fragments) {
    addFragment(growing, fragment, catalog);
  }

  return growing.level;
}

/**
 * Builds a seed's town crossing by crossing in an order, as the camera would, noting where each
 * machine, box spot and trap terminal is drawn the moment its piece is added, as the game draws it.
 *
 * @param text The seed
 * @param order The crossings, in the order they're built
 * @returns The level, and where each was drawn
 */
function buildInOrder(text: string, order: readonly TNode[]): { level: TLevel; drawn: string[] } {
  const plan = new TownPlan(seedOf(text)!.value, catalog);
  const growing = createLevel(size, size, 32);
  const drawn: string[] = [];

  for (const fragment of [...plan.start(), ...order.flatMap(node => plan.build(node))]) {
    const added = addFragment(growing, fragment, catalog);
    const level = growing.level;

    drawn.push(
      ...added.perks.map(perk => `${perk.perk} ${perk.tile.y} ${standMiddle(level, perk.tile, true)}`),
      ...added.boxes.map(tile => `box ${tile.y} ${standMiddle(level, tile, true)}`),
      ...added.stations.map(placed => `${JSON.stringify(placed.station)} ${placed.stand.x} ${placed.stand.y}`),
      ...added.traps.map(trap => `terminal ${trap.terminal.y} ${standMiddle(level, trap.terminal, false)}`),
    );
  }

  return { level: growing.level, drawn: drawn.sort() };
}

/**
 * Shuffles a list the same way every time.
 *
 * @param items The list
 * @param salt Picks the order
 * @returns A shuffled copy
 */
function shuffledBy<T>(items: readonly T[], salt: number): T[] {
  return items.map((item, index) => ({ item, order: Math.sin((index + 1) * 12.9898 + salt * 78.233) })).sort((a, b) => a.order - b.order).map(({ item }) => item);
}

/**
 * Lists the spawns zombies can reach the player from.
 *
 * @param level The level
 * @param state The level state
 * @returns The spawn tiles
 */
function active(level: TLevel, state: TLevelState): TTile[] {
  return activeSpawns(level, state, level.playerSpawn);
}

/**
 * Checks whether a tile is open ground with open ground beside it.
 *
 * @param grid The grid
 * @param tile The tile
 * @returns Whether a neighbor is open
 */
function besideFloor(grid: TGrid, tile: TTile): boolean {
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => !isSolid(grid, tile.x + dx, tile.y + dy));
}

/**
 * Checks that everything usable in a town stands against something solid, with open ground on
 * both sides and in front.
 *
 * @param level The town
 */
function expectStandsAgainstWalls(level: TLevel): void {
  const grid = moverGrid(level, createLevelState(level), "zombie");
  const passages = new Set([...level.doors, ...level.windows].flatMap(opening => opening.tiles).map(tile => `${tile.x},${tile.y}`));
  const explosive = new Set(level.barrels.map(tile => `${tile.x},${tile.y}`));
  const backing = (x: number, y: number): boolean => isSolid(grid, x, y) && !passages.has(`${x},${y}`) && !explosive.has(`${x},${y}`);
  const clear = (x: number, y: number): boolean => !isSolid(grid, x, y) && !passages.has(`${x},${y}`);
  const spots = [
    ...level.perks.map(perk => ({ name: perk.perk, row: perk.tile.y, columns: columnsAt(standMiddle(level, perk.tile, true)) })),
    ...level.boxes.map((tile, index) => ({ name: `box spot ${index}`, row: tile.y, columns: columnsAt(standMiddle(level, tile, true)) })),
    ...level.traps.map(trap => ({ name: `trap ${trap.id} terminal`, row: trap.terminal.y, columns: columnsAt(standMiddle(level, trap.terminal, false)) })),
    ...level.stations.map(placed => ({ name: `${placed.station.kind} station`, row: placed.tile.y + 1, columns: [placed.tile.x] })),
  ];

  for (const { name, row, columns } of spots) {
    const first = Math.min(...columns);
    const last = Math.max(...columns);

    expect({
      name,
      behind: columns.every(x => backing(x, row - 1)),
      // Nothing takes a tile of its own: the ground it's drawn over stays walkable.
      open: columns.every(x => clear(x, row)),
      sides: clear(first - 1, row) && clear(last + 1, row),
      front: columns.every(x => clear(x, row + 1)),
    }).toEqual({ name, behind: true, open: true, sides: true, front: true });
  }
}

/**
 * Checks that every station hangs on a wall the player can walk up to.
 *
 * @param level The town
 */
function expectStationsReachable(level: TLevel): void {
  for (const { tile } of level.stations) {
    expect(isSolid(level.grid, tile.x, tile.y)).toBe(true);
    expect(besideFloor(level.grid, tile)).toBe(true);
  }
}

describe.each(SEEDS)("the town grown from seed %s", (text) => {
  const level = grow(text, crossingsWithin(1));

  it("is walled by its props, and starts the player on open ground, closed off by doors and windows", () => {
    expect(level.grid.solid.filter(Boolean).length).toBeGreaterThan(500);
    expect(isSolid(level.grid, level.playerSpawn.x, level.playerSpawn.y)).toBe(false);

    const start = regionOf(moverGrid(level, createLevelState(level), "zombie"), level.playerSpawn);

    // The crossing and its four short roads, a few hundred tiles at most: nothing leaks out.
    expect(start.size).toBeGreaterThan(100);
    expect(start.size).toBeLessThan(250);
  });

  it("leaves door and window tiles open, since they block by themselves", () => {
    for (const { tiles } of [...level.doors, ...level.windows]) {
      for (const tile of tiles) {
        expect(isSolid(level.grid, tile.x, tile.y)).toBe(false);
      }
    }
  });

  it("hangs every station on a wall the player can walk up to", () => {
    expectStationsReachable(level);
  });

  it("starts with zombies coming only through windows into the start", () => {
    const start = active(level, createLevelState(level));

    expect(start.length).toBeGreaterThan(0);
    expect(start.length).toBeLessThan(level.enemySpawns.length);
  });

  it("stands everything usable against something solid, with open ground on both sides", () => {
    expectStandsAgainstWalls(level);
  });

  it("keeps every barrel that bursts in sight, clear of what tall props hide", () => {
    // Hydrants stand on the curbs wherever they fall, like the rest of the street.
    for (const barrel of level.barrels.filter(({ kind }) => kind !== "hydrant")) {
      const middle = { x: (barrel.x + 0.5) * 32, y: (barrel.y + 0.5) * 32 };

      expect(level.bulks.some(({ covers }) => covers.some(cover => inBox(middle, cover)))).toBe(false);
    }
  });

  it("keeps each trap terminal on its own tile, right beside its wires, and the wires on open ground", () => {
    for (const { terminal, tiles } of level.traps) {
      expect(standMiddle(level, terminal, false)).toBe(terminal.x + 0.5);
      expect(tiles.some(tile => Math.abs(tile.x - terminal.x) + Math.abs(tile.y - terminal.y) === 1)).toBe(true);
      expect(tiles.every(tile => !isSolid(level.grid, tile.x, tile.y))).toBe(true);
    }
  });
});

describe.each(SEEDS.slice(0, 4))("the town grown far out from seed %s", (text) => {
  const level = grow(text, crossingsWithin(5));

  it("finds more perk machines, benches and box spots out past the start's", () => {
    expect(level.perks.length).toBeGreaterThan(5);
    expect(level.stations.filter(({ station }) => station.kind === "bench").length + level.boxes.length).toBeGreaterThan(4);
  });

  it("stands every find out there against something solid, with open ground on both sides", () => {
    expectStandsAgainstWalls(level);
  });

  it("hangs every station out there on a wall the player can walk up to", () => {
    expectStationsReachable(level);
  });
});

describe("a seed's landmarks", () => {
  it.each(SEEDS)("puts every outer perk machine and box spot within two rings, for seed %s", (text) => {
    const level = grow(text, crossingsWithin(2));

    // The start's and the rings' perks at least once; finds farther out may bring other machines
    // into the lots grown.
    expect([...new Set(level.perks.map(({ perk }) => perk))]).toEqual(expect.arrayContaining(["fleetFoot", "heavyHitter", "packMule", "quickHands", "toughSkin"]));
    expect(level.boxes.length).toBeGreaterThanOrEqual(3);
  });

  it.each(SEEDS)("never gives a crossing two repair stations, which it has no room for, for seed %s", (text) => {
    const { value } = seedOf(text)!;
    const plan = new TownPlan(value, catalog);
    const planned = crossingsWithin(3).map(node => ({ node, count: plan.landmarksAt(node).filter(({ kind }) => kind === "garage").length }));

    expect(planned.filter(({ count }) => count > 1)).toEqual([]);
    // Each gets built, too.
    expect(planned.filter(({ node, count }) => count > new TownPlan(value, catalog).build(node).flatMap(({ stations }) => stations).filter(({ station }) => station.kind === "garage").length)).toEqual([]);
  });

  it.each(SEEDS)("starts the box one barricade from the start, for seed %s", (text) => {
    const level = grow(text, []);
    const [first] = level.boxes;

    expect(first).toBeDefined();
    // On a road straight out from the start.
    expect(Math.abs(first!.x - level.playerSpawn.x) + Math.abs(first!.y - level.playerSpawn.y)).toBeLessThan(CELL_TILES * 5);
  });
});

describe("growing the town", () => {
  it.each(SEEDS.slice(0, 5))("gives the player more ground with every door opened, growing as the game does, for seed %s", (text) => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);
    const growing = createLevel(size, size, 32);
    const level = new Level(growing.level);
    const add = (fragments: readonly TFragment[]): void => {
      for (const fragment of fragments) {
        level.grow(addFragment(growing, fragment, catalog));
      }
    };

    add(plan.start());

    let area = regionOf(level.grid("zombie"), level.data.playerSpawn);

    // Opens a dozen doors beside the player's ground, one at a time.
    for (let opened = 0; opened < 12; opened++) {
      const grid = level.grid("zombie");
      const door = level.data.doors.find(found => !level.state.open.has(found.id) && found.tiles.some(tile => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => area.has((tile.y + dy) * grid.width + tile.x + dx))));

      expect(door).toBeDefined();
      level.open(door!);

      for (const node of door!.opens ?? []) {
        add(plan.reach(node));
      }

      const grown = regionOf(level.grid("zombie"), level.data.playerSpawn);

      expect(grown.size).toBeGreaterThan(area.size);
      area = grown;
    }
  });

  it.each(SEEDS.slice(0, 5))("builds the same town whatever order its crossings are reached in, for seed %s", (text) => {
    const nodes = crossingsWithin(2);
    const forward = grow(text, nodes);
    const backward = grow(text, [...nodes].reverse());
    const sorted = (list: readonly unknown[]): string[] => list.map(item => JSON.stringify(item)).sort();

    expect(backward.grid.solid).toEqual(forward.grid.solid);
    expect(backward.wallFront).toEqual(forward.wallFront);
    expect(sorted(backward.stations)).toEqual(sorted(forward.stations));
    expect(sorted(backward.perks)).toEqual(sorted(forward.perks));
    expect(sorted(backward.doors.map(door => door.tiles))).toEqual(sorted(forward.doors.map(door => door.tiles)));
    expect(sorted(backward.windows.map(window => window.tiles))).toEqual(sorted(forward.windows.map(window => window.tiles)));
  });

  it.each(SEEDS.slice(5, 10))("draws everything in the same place whatever order the camera builds crossings in, for seed %s", (text) => {
    const nodes = crossingsWithin(3);
    const first = buildInOrder(text, nodes);

    for (const salt of [1, 2, 3]) {
      const other = buildInOrder(text, shuffledBy(nodes, salt));

      expect(other.drawn).toEqual(first.drawn);
      expect(other.level.grid.solid).toEqual(first.level.grid.solid);
    }
  });

  it.each(SEEDS.slice(0, 3))("keeps a survivor-sized body out of the lots, though it walks right up to every prop's edge, where zombies can still come at it, for seed %s", (text) => {
    const level = grow(text, crossingsWithin(1));
    const town = new Level(level);

    // Every door open: the whole town is the player's, all but what the boarded windows shut off.
    level.doors.forEach(door => town.open(door));

    const grid = town.grid("player");
    const step = 4;
    const radius = SETTINGS.player.radius;
    const columns = (grid.width * grid.tileSize) / step;
    // Where the body's middle can be: clear of every solid tile and every base.
    const free = (column: number, row: number): boolean => {
      const at = { x: column * step + step / 2, y: row * step + step / 2 };
      const resolved = resolveCircle(grid, at, radius, town.playerBlockersNear(at, radius));

      return resolved.x === at.x && resolved.y === at.y;
    };
    const tiles = regionOf(town.grid("zombie"), level.playerSpawn);
    const start = { column: Math.floor(((level.playerSpawn.x + 0.5) * grid.tileSize) / step), row: Math.floor(((level.playerSpawn.y + 0.5) * grid.tileSize) / step) };
    const seen = new Set([start.row * columns + start.column]);
    const queue = [start];
    let escaped = 0;
    let against = 0;
    let lost = 0;

    while (queue.length > 0) {
      const { column, row } = queue.pop()!;
      const tile = Math.floor((row * step) / grid.tileSize) * grid.width + Math.floor((column * step) / grid.tileSize);

      // Every spot the body reaches lies in the ground the walls' tiles close off, or the edges of
      // props it walks right up to.
      escaped += tiles.has(tile) || (level.margins.has(tile) || level.edges.has(tile)) ? 0 : 1;

      // Up against a prop, such as a parked car, zombies still have ground to come at it from.
      if ((level.margins.has(tile) || level.edges.has(tile))) {
        const ground = tileAt(grid, town.groundNear({ x: column * step + step / 2, y: row * step + step / 2 }));

        against += 1;
        lost += tiles.has(ground.y * grid.width + ground.x) ? 0 : 1;
      }

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = { column: column + dx, row: row + dy };
        const key = next.row * columns + next.column;

        if (!seen.has(key) && free(next.column, next.row)) {
          seen.add(key);
          queue.push(next);
        }
      }
    }

    expect(seen.size).toBeGreaterThan(1000);
    expect(escaped).toBe(0);
    expect(against).toBeGreaterThan(0);
    expect(lost).toBe(0);
  });
});

describe("small props", () => {
  it("stop shots over all they're drawn over, but for poles, which go on overhead", () => {
    const small = [...catalog.values()].flatMap((spec) => {
      const image = imageForBase(spec, 0, 0);
      const base = spec.solid && !spec.low ? propBase(spec, image) : null;

      return base && isSmall(base) ? [{ name: spec.name, cut: struckPart(base, image.top).top > image.top }] : [];
    });
    const cut = small.filter(prop => prop.cut).map(({ name }) => name);

    expect(small.length).toBeGreaterThan(cut.length);
    expect(cut.length).toBeGreaterThan(0);
    expect(cut.filter(name => !/^(?:street-light|traffic-light|traffic-arm|town-sign)/.test(name))).toEqual([]);
  });
});

describe("the world's edge", () => {
  it.each(["rot", "K3F9QZ"])("walls off ground the town never builds, so a survivor-sized body never reaches it, for seed %s", (text) => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);
    const growing = createLevel(size, size, 32);
    const everywhere = crossingsWithin(20).filter(node => insideWorld(node));

    for (const fragment of [...plan.start(), ...everywhere.flatMap(node => plan.build(node))]) {
      addFragment(growing, fragment, catalog);
    }

    const { level } = growing;
    const state = level.doors.reduce(openDoor, createLevelState(level));
    const grid = moverGrid(level, state, "player");
    const boxes = new BoxIndex<number>(64);

    [...level.blockers.map(blocker => blocker.box), ...level.bases.map(({ box }) => box)].forEach((box, index) => boxes.add(box, index));

    const step = 4;
    const radius = SETTINGS.player.radius;
    const cellSize = grid.tileSize * CELL_TILES;
    const columns = (grid.width * grid.tileSize) / step;
    const cells = Math.ceil(grid.width / CELL_TILES);
    const laid = (x: number, y: number): boolean => x >= 0 && y >= 0 && growing.laid.has(Math.floor(y / cellSize) * cells + Math.floor(x / cellSize));
    const free = (column: number, row: number): boolean => {
      const at = { x: column * step + step / 2, y: row * step + step / 2 };
      const near = boxes.near({ left: at.x - radius, top: at.y - radius, right: at.x + radius, bottom: at.y + radius });
      const resolved = resolveCircle(grid, at, radius, near);

      return resolved.x === at.x && resolved.y === at.y;
    };
    const start = Math.floor(((level.playerSpawn.y + 0.5) * grid.tileSize) / step) * columns + Math.floor(((level.playerSpawn.x + 0.5) * grid.tileSize) / step);
    const seen = new Uint8Array(columns * columns);
    const queue = [start];
    let reached = 0;
    let touched = 0;

    seen[start] = 1;

    while (queue.length > 0) {
      const spot = queue.pop()!;
      const column = spot % columns;
      const row = (spot - column) / columns;
      const x = column * step + step / 2;
      const y = row * step + step / 2;
      const reach = radius + 2;

      reached += 1;
      // Nothing but built ground just past the body's edge, whichever way it looks.
      touched += [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([dx = 0, dy = 0]) => !laid(x + dx, y + dy)) ? 1 : 0;

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = (row + dy) * columns + column + dx;

        if (column + dx >= 0 && column + dx < columns && row + dy >= 0 && row + dy < columns && seen[next] === 0 && free(column + dx, row + dy)) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }

    expect(reached).toBeGreaterThan(100000);
    expect(touched).toBe(0);
  }, 60000);
});

describe("the start", () => {
  const level = grow("rot", crossingsWithin(1));

  it("centers what stands against a short wall on it, and nudges it half a tile toward the middle of a long one", () => {
    const pistol = level.stations.find(({ station }) => station.kind === "gun" && station.gun === "pistol")!.tile;
    const smg = level.stations.find(({ station }) => station.kind === "gun" && station.gun === "smg")!.tile;

    // A two-tile wall end: half a tile over, onto the line between its tiles.
    expect(backingMiddle(level, pistol) % 1).toBe(0);
    // A four-tile container, the SMG at its right end: half a tile toward its middle.
    expect(backingMiddle(level, smg)).toBe(smg.x);
  });

  it("hides the ground behind every tall prop from shots", () => {
    expect(level.bulks.length).toBeGreaterThan(20);
    expect(level.bulks.every(({ covers }) => covers.length > 0 && covers.every(({ left, top, right, bottom }) => bottom > top && right > left))).toBe(true);
  });
});
