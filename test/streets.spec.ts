import type { TTile } from "../src/core/grid";
import type { TTilesetTile } from "../src/core/props";
import type { TNode, TWay } from "../src/world/lattice";
import type { TOpening } from "../src/world/lots";
import type { TOpenGround } from "../src/world/streets";

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES } from "../src/core/grid";
import { createLevelState, moverGrid, regionOf } from "../src/core/level";
import { propCatalog } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { isLaid, keyOf, nodeCell, WAYS, WORLD_CELLS } from "../src/world/lattice";
import { columnsOf, wallsOf, wallTiles } from "../src/world/lots";
import { TownPlan } from "../src/world/plan";
import { isStartBlock, quarterOf, Streets } from "../src/world/streets";



const catalog = propCatalog((JSON.parse(readFileSync("public/maps/props.tsj", "utf8")) as { tiles: TTilesetTile[] }).tiles);
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "7", "ZZZZZZ", "line", "horde", "2048", "QWERTY"];
const WAY_LIST: readonly TWay[] = ["north", "east", "south", "west"];
const REACH = 5;

/**
 * Lists every crossing within some rings of the start, the start's own included.
 *
 * @param rings How many rings out
 * @returns The crossings
 */
function within(rings: number): TNode[] {
  return Array.from({ length: (rings * 2 + 1) ** 2 }, (_, index) => ({ x: (index % (rings * 2 + 1)) - rings, y: Math.floor(index / (rings * 2 + 1)) - rings }));
}

/**
 * Finds the crossings joined to one by free streets: its area.
 *
 * @param streets The streets
 * @param node The crossing
 * @returns The area's crossings, by key
 */
function areaOf(streets: Streets, node: TNode): Set<string> {
  const area = new Set([keyOf(node)]);
  const queue = [node];

  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const way of WAY_LIST.filter(found => streets.street(next!, found) === "free")) {
      const neighbor = { x: next.x + WAYS[way].x, y: next.y + WAYS[way].y };

      if (!area.has(keyOf(neighbor))) {
        area.add(keyOf(neighbor));
        queue.push(neighbor);
      }
    }
  }

  return area;
}

describe.each(SEEDS)("the streets of seed %s", (text) => {
  const streets = new Streets(seedOf(text)!.value);
  const nodes = within(REACH).filter(node => streets.land.holds(node));
  const blocks = within(REACH - 1).filter(block => streets.land.holdsBlock(block));

  it("never closes a crossing's way toward the start, so every crossing joins the start", () => {
    for (const node of nodes) {
      const home = streets.homeward(node);

      if (home) {
        expect(isLaid(streets.street(node, home))).toBe(true);
      }
    }
  });

  it("ends the town in the sea: no street leads there, and no cell of it is ground anyone walks", () => {
    const sea = within(REACH * 2).filter(node => !streets.land.holds(node));

    expect(sea.length).toBeGreaterThan(0);

    for (const node of sea) {
      expect(streets.use(nodeCell(node))).toEqual({ kind: "sea" });
      expect(streets.groundAt(nodeCell(node))).toBeNull();
      expect(WAY_LIST.map(way => streets.street(node, way))).toEqual(["sea", "sea", "sea", "sea"]);
    }
  });

  it("keeps the start's four streets gated and its blocks to themselves", () => {
    for (const way of WAY_LIST) {
      expect(streets.street({ x: 0, y: 0 }, way)).toBe("gated");
    }

    for (const block of within(1).filter(isStartBlock)) {
      expect(streets.takes(block)).toEqual({ right: false, down: false });
      expect(streets.plaza(block)).toBe(false);
    }
  });

  it("frees streets only inside a quarter, so an area is four crossings at most", () => {
    for (const node of nodes) {
      for (const way of WAY_LIST.filter(found => streets.street(node, found) === "free")) {
        const neighbor = { x: node.x + WAYS[way].x, y: node.y + WAYS[way].y };

        expect(keyOf(quarterOf(neighbor))).toBe(keyOf(quarterOf(node)));
      }

      expect(areaOf(streets, node).size).toBeLessThanOrEqual(4);
    }
  });

  it("opens a square only where its four crossings are one area", () => {
    for (const block of nodes.filter(found => streets.plaza(found))) {
      const area = areaOf(streets, block);

      for (const corner of [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]) {
        expect(area.has(keyOf({ x: block.x + corner.x, y: block.y + corner.y }))).toBe(true);
      }
    }
  });

  it("hands every cell to one road or one block", () => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);

    for (const block of blocks) {
      for (const cell of plan.streets.cellsOf(block)) {
        const use = plan.streets.use(cell);

        expect(use.kind === "block" && keyOf(use.block)).toBe(keyOf(block));
      }
    }
  });

  it("gives every lot a way in, each onto open ground, its open ones all onto one area", () => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);

    for (const block of blocks) {
      const layout = plan.layoutOf(block);

      if (layout.kind === "lot") {
        const ways = [...layout.doors, ...layout.gaps];
        const beyond = (way: TOpening): TTile[] => columnsOf(way)
          .flatMap(x => [-1, 1].map(dy => ({ x: Math.floor(x / CELL_TILES), y: Math.floor((way.row + dy) / CELL_TILES) })))
          .filter(cell => !layout.cells.some(own => keyOf(own) === keyOf(cell)));

        expect(ways.length).toBeGreaterThan(0);
        expect(ways.flatMap(beyond).every(cell => plan.streets.use(cell).kind === "road" || plan.layoutOf((plan.streets.use(cell) as { block: TNode }).block).kind === "plaza")).toBe(true);
        expect(new Set(layout.gaps.flatMap(beyond).map(cell => plan.streets.groundAt(cell)?.area)).size).toBeLessThanOrEqual(1);
      }
    }
  });

  it("opens every lot toward the side the player comes from: the open ground beside it nearest the start", () => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);

    for (const block of blocks) {
      const layout = plan.layoutOf(block);

      if (layout.kind === "lot" && !isStartBlock(block)) {
        const own = new Set(layout.cells.map(cell => keyOf(cell)));
        const beyond = (cell: TTile): TOpenGround[] => [-1, 1].map(dy => ({ x: cell.x, y: cell.y + dy })).filter(found => !own.has(keyOf(found))).flatMap(found => plan.streets.groundAt(found) ?? []);
        const around = layout.cells.flatMap(beyond);
        const nearest = Math.min(...around.map(ground => ground.ring));
        const homeward = new Set(around.filter(ground => ground.ring === nearest).map(ground => ground.area));
        const ways = [...layout.doors, ...layout.gaps].flatMap(way => columnsOf(way).flatMap(x => beyond({ x: Math.floor(x / CELL_TILES), y: Math.floor(way.row / CELL_TILES) })));

        expect(ways.some(ground => homeward.has(ground.area))).toBe(true);
      }
    }
  });
});

describe("streets across seeds", () => {
  it("mix crossings of every kind, four-way crossings well under half", () => {
    const kinds = new Map<string, number>();

    for (const text of SEEDS) {
      const streets = new Streets(seedOf(text)!.value);

      for (const node of within(REACH).filter(found => streets.land.holds(found))) {
        const ways = WAY_LIST.filter(way => isLaid(streets.street(node, way))).join(" ");
        const kind = ways.split(" ").length === 4 ? "four" : ways.split(" ").length === 3 ? "T" : ways.split(" ").length === 1 ? "end" : ways === "north south" || ways === "east west" ? "straight" : "corner";

        kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      }
    }

    const total = [...kinds.values()].reduce((sum, count) => sum + count, 0);

    expect((kinds.get("four") ?? 0) / total).toBeLessThan(0.4);

    for (const kind of ["T", "corner", "straight", "end"]) {
      expect(kinds.get(kind) ?? 0).toBeGreaterThan(0);
    }
  });

  it("give some lots a second way in, and leave some ways open, with no barricade", () => {
    const lots = SEEDS.flatMap((text) => {
      const plan = new TownPlan(seedOf(text)!.value, catalog);

      return within(REACH - 1).filter(block => plan.streets.land.holdsBlock(block)).map(block => plan.layoutOf(block)).filter(layout => layout.kind === "lot");
    });

    expect(lots.filter(lot => lot.doors.length + lot.gaps.length > 1).length).toBeGreaterThan(lots.length / 10);
    expect(lots.filter(lot => lot.gaps.length > 0).length).toBeGreaterThan(lots.length / 10);
    expect(lots.filter(lot => lot.doors.length === 1 && lot.gaps.length === 0).length).toBeGreaterThan(lots.length / 3);
  });

  it("group districts in patches, each beside others like it, every one of them found somewhere", () => {
    const found = new Set<string>();
    let same = 0;
    let pairs = 0;

    for (const text of SEEDS) {
      const streets = new Streets(seedOf(text)!.value);

      for (const node of within(REACH)) {
        found.add(streets.district(node));
        same += streets.district(node) === streets.district({ x: node.x + 1, y: node.y }) ? 1 : 0;
        pairs++;
      }
    }

    // Eight kinds of district: laid out at random, one in eight neighbors at most would match.
    expect(found.size).toBe(8);
    expect(same / pairs).toBeGreaterThan(0.4);
  });
});

describe("lots' walls", () => {
  it("trace a block's lot as containers down its ends and along its long sides", () => {
    const walls = wallsOf([{ x: 10, y: 10 }, { x: 11, y: 10 }]);

    expect(walls.down).toEqual([{ line: 60, from: 60, to: 65 }, { line: 70, from: 60, to: 65 }]);
    expect(walls.along).toEqual([{ line: 60, from: 62, to: 69 }, { line: 65, from: 62, to: 69 }]);
  });

  it("close the corner where an L-shaped yard turns inward", () => {
    // Three cells across on top, two below: the corner is right of the lower row's last cell.
    const walls = wallTiles(wallsOf([{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }, { x: 10, y: 11 }, { x: 11, y: 11 }]));
    const corner = { x: 12 * CELL_TILES - 1, y: 11 * CELL_TILES - 1 };

    expect(walls.has(keyOf(corner))).toBe(true);
    expect(walls.has(keyOf({ x: corner.x + 1, y: corner.y }))).toBe(true);
    expect(walls.has(keyOf({ x: corner.x, y: corner.y + 1 }))).toBe(true);
  });
});

describe.each(SEEDS.slice(0, 4))("the areas of seed %s", (text) => {
  it("keep apart behind their barricades: from any crossing, only its own area's crossings are reached", () => {
    const plan = new TownPlan(seedOf(text)!.value, catalog);
    const size = WORLD_CELLS * CELL_TILES;
    const growing = createLevel(size, size, 32);

    for (const fragment of [...plan.start(), ...within(3).flatMap(node => plan.build(node))]) {
      addFragment(growing, fragment, catalog);
    }

    const level = growing.level;
    // As zombies see it: every door shut, every window boarded.
    const grid = moverGrid(level, createLevelState(level), "zombie");
    const cellNode = new Map(within(4).map(node => [keyOf(nodeCell(node)), node]));

    for (const node of within(2)) {
      const cell = nodeCell(node);
      // From any open tile of the crossing: clutter may stand on some.
      const open = Array.from({ length: CELL_TILES * CELL_TILES }, (_, index) => ({ x: cell.x * CELL_TILES + (index % CELL_TILES), y: cell.y * CELL_TILES + Math.floor(index / CELL_TILES) })).find(tile => !grid.solid[tile.y * grid.width + tile.x])!;
      const region = regionOf(grid, open);
      const reached = new Set([...region].map(index => keyOf({ x: Math.floor((index % grid.width) / CELL_TILES), y: Math.floor(Math.floor(index / grid.width) / CELL_TILES) })).flatMap(key => (cellNode.has(key) ? [keyOf(cellNode.get(key)!)] : [])));

      expect([...reached].sort()).toEqual([...areaOf(plan.streets, node)].sort());
    }
  });
});
