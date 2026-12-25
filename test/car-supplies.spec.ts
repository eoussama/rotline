import type { TStock } from "../src/core/armory";
import type { TFragment } from "../src/core/fragment";
import type { TTile } from "../src/core/grid";

import { describe, expect, it } from "vitest";

import { BARE_STOCK, FULL_STOCK, withAll } from "../src/core/armory";
import { addFragment, createLevel } from "../src/core/fragment";
import { CELL_TILES, isSolid } from "../src/core/grid";
import { propBase } from "../src/core/props";
import { seedOf } from "../src/core/seed";
import { boxesOverlap, inBox } from "../src/core/vec";
import { matchStock } from "../src/world/arena";
import { keyOf, WORLD_CELLS } from "../src/world/lattice";
import { matchPlan, TownPlan } from "../src/world/plan";
import { CATALOG } from "./open-ground";



const TILES = WORLD_CELLS * CELL_TILES;
const TILE = 32;
const SEEDS = ["rot", "K3F9QZ", "12345", "survivor", "bloater", "harbor"];

/**
 * Builds a seed's town two crossings out from the start, piece by piece.
 *
 * @param text The seed
 * @param stock What the run can bring
 * @returns Its pieces
 */
function town(text: string, stock: TStock = FULL_STOCK): TFragment[] {
  const plan = new TownPlan(seedOf(text)!.value, CATALOG, stock);
  const near = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({ x, y })));

  return [...plan.start(), ...near.flatMap(node => plan.reach(node))];
}

/**
 * Finds the tiles cans of gas and engines lie on.
 *
 * @param pieces The town's pieces
 * @returns The tiles
 */
function suppliesIn(pieces: readonly TFragment[]): { readonly gas: TTile[]; readonly engines: TTile[] } {
  return {
    gas: pieces.flatMap(({ barrels }) => barrels.filter(({ kind }) => kind === "gas")),
    engines: pieces.flatMap(({ props }) => props.filter(({ name }) => name === "car-engine")).map(({ name, image }) => {
      const { left, top, right, bottom } = propBase(CATALOG.get(name)!, image)!;

      return { x: Math.floor((left + right) / 2), y: Math.floor((top + bottom) / 2) };
    }),
  };
}

describe.each(SEEDS)("what's left for cars about the town grown from seed %s", (text) => {
  const pieces = town(text);
  const { gas, engines } = suppliesIn(pieces);
  const growing = createLevel(TILES, TILES, TILE);

  for (const piece of pieces) {
    addFragment(growing, piece, CATALOG);
  }

  const { level } = growing;
  const { player: from } = pieces[0]!;

  it("is enough to get a few cars going, the first can by the start", () => {
    const [start] = pieces;

    expect(start!.barrels.filter(({ kind }) => kind === "gas")).toHaveLength(1);
    expect(gas.length).toBeGreaterThan(2);
    expect(engines.length).toBeGreaterThan(0);
    expect(gas.length).toBeGreaterThan(engines.length);
  });

  it("lies where anyone gets to it on foot, once every door is open", () => {
    const doors = new Set(level.doors.flatMap(({ tiles }) => tiles).map(keyOf));
    const reached = new Set([keyOf(from!)]);
    const queue: TTile[] = [from!];

    for (const { x, y } of queue) {
      for (const next of [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]) {
        if (!reached.has(keyOf(next)) && (!isSolid(level.grid, next.x, next.y) || doors.has(keyOf(next)))) {
          reached.add(keyOf(next));
          queue.push(next);
        }
      }
    }

    expect([...gas, ...engines].filter(tile => !reached.has(keyOf(tile)))).toEqual([]);
  });

  it("is in plain sight, with nothing else on its tile or right by it that anyone would walk into", () => {
    for (const { x, y } of [...gas, ...engines].slice(1)) {
      const middle = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
      const around = { left: (x - 0.9) * TILE, top: (y - 0.9) * TILE, right: (x + 1.9) * TILE, bottom: (y + 1.9) * TILE };

      expect(level.bulks.some(({ covers }) => covers.some(cover => inBox(middle, cover)))).toBe(false);
      expect(level.bulks.flatMap(({ boxes }) => boxes).filter(box => boxesOverlap(box, around))).toEqual([]);
      expect(level.blockers.filter(({ prop, box }) => prop !== "car-engine" && boxesOverlap(box, around))).toEqual([]);
    }
  });
});

describe("what's left for cars about a town", () => {
  it("is only there when someone can drive one, and changes nothing else about it", () => {
    const [none, some] = [town("rot", BARE_STOCK), town("rot", withAll(BARE_STOCK, "vehicle"))];
    const without = some.map(piece => ({ ...piece, barrels: piece.barrels.filter(({ kind }) => kind !== "gas"), props: piece.props.filter(({ name }) => name !== "car-engine") }));

    expect(suppliesIn(none)).toEqual({ gas: [], engines: [] });
    expect(suppliesIn(some).gas.length).toBeGreaterThan(5);
    expect(without).toEqual(none);
  });

  it("is never in a match", () => {
    const plan = matchPlan(seedOf("rot")!.value, CATALOG, matchStock(FULL_STOCK), 4, null);

    expect(suppliesIn(plan.start())).toEqual({ gas: [], engines: [] });
  });
});
