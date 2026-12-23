import type { TPartId } from "../content/getaway";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TBox } from "../core/vec";
import type { TNode, TWay } from "./lattice";
import type { Streets } from "./streets";

import { invariant } from "@eoussama/core";

import { PART_IDS } from "../content/getaway";
import { CELL_TILES } from "../core/grid";
import { shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { distance } from "../core/vec";
import { FragmentBuilder } from "./builder";
import { holdsBarricade, keyOf, nodeCell, ringOf, WAYS } from "./lattice";
import { PIECES } from "./pieces";
import { barricadeCost } from "./roads";



/**
 * Tells the harbor's dice apart from dice for anything else.
 */
const HARBOR_SALT = 15;

/**
 * How far out the harbor is looked for, in rings.
 */
const FARTHEST = 9;

/**
 * What the doors on the way to the boat and its parts should come to, in points: a good run's worth.
 * And the least the way to the boat alone costs, so it's never right by the start.
 */
const DOORS = { all: 7000, boat: 2500 } as const;

/**
 * The rings the boat's parts lie in, and how near each other they can, in crossings.
 */
const PART_RINGS = { from: 1, to: 2 } as const;
const PART_GAP = 2;

/**
 * Where on a crossing's own cell a part lies, in tiles: clear of where zombies come up and of
 * everything against the walls.
 */
const PART_AT: TTile = { x: 4, y: 3 };

/**
 * The boat, by its hull on the water, in tiles; how far off the pier it lies on each side of it, further
 * below one, where its cabin stands up over the pier; and how many cells of open water it needs ahead.
 */
const BOAT = { length: 5.48, depth: 1.2, gap: { north: 0.3, south: 1.1, east: 0.35, west: 0.35 }, clear: 4 } as const;

/**
 * How far from the pier's edge the player stands to get on, in tiles.
 */
const STEP = 0.7;

/**
 * How many cells ahead of the pier the water is kept open for the boat to leave by.
 */
const WAKE_CELLS = 8;

/**
 * Where bollards stand along the pier's sides, in tiles.
 */
const BOLLARDS = [1, 4] as const;

/**
 * A part of the boat's lying somewhere in town: which, by which crossing, and the tile.
 */
export interface TPartPlace {
  readonly part: TPartId;
  readonly node: TNode;
  readonly tile: TTile;
}

/**
 * Where the boat out of town lies, and what it still needs. Places are in tiles.
 */
export interface THarbor {
  /** The crossing by the sea, and the cell of water next to it built over as a pier */
  readonly node: TNode;
  readonly way: TWay;
  readonly pier: TTile;
  /** The middle of the boat's hull, and which way it points and leaves: right, or left */
  readonly boat: TTile;
  readonly heading: 1 | -1;
  /** Where the player gets on */
  readonly board: TTile;
  readonly parts: readonly TPartPlace[];
  /** What every door on the way to the boat and the parts costs together, at the most */
  readonly doors: number;
}

/**
 * A way through town to a crossing: what its doors cost, and which they are.
 */
interface TRoute {
  readonly node: TNode;
  readonly cost: number;
  readonly doors: ReadonlyMap<string, number>;
}

/**
 * Finds the cheapest way from the start to each crossing around it, by the doors on it.
 *
 * @param streets The town's streets
 * @returns The ways, by crossing
 */
function routesOf(streets: Streets): Map<string, TRoute> {
  const start: TRoute = { node: { x: 0, y: 0 }, cost: 0, doors: new Map() };
  const best = new Map([[keyOf(start.node), start]]);
  const waiting = [start];

  while (waiting.length > 0) {
    waiting.sort((a, b) => b.cost - a.cost);

    const route = waiting.pop();

    if (!route || best.get(keyOf(route.node)) !== route) {
      continue;
    }

    for (const way of Object.keys(WAYS) as TWay[]) {
      const street = streets.street(route.node, way);
      const node = { x: route.node.x + WAYS[way].x, y: route.node.y + WAYS[way].y };

      if ((street !== "free" && street !== "gated") || ringOf(node) > FARTHEST) {
        continue;
      }

      const price = street === "gated" ? barricadeCost(holdsBarricade(route.node, way) ? node : route.node) : 0;
      const cost = route.cost + price;

      if (cost < (best.get(keyOf(node))?.cost ?? Infinity)) {
        const next = { node, cost, doors: price > 0 ? new Map([...route.doors, [[keyOf(route.node), keyOf(node)].sort().join("|"), price]]) : route.doors };

        best.set(keyOf(node), next);
        waiting.push(next);
      }
    }
  }

  return best;
}

/**
 * Finds how the boat would lie off a pier run out from a crossing one way, with open water ahead of it.
 *
 * @param streets The town's streets
 * @param node The crossing
 * @param way The way out to sea
 * @param clear How many cells of open water it needs ahead
 * @returns The pier, the boat and where to get on, or `null` where there's no room
 */
function berthAt(streets: Streets, node: TNode, way: TWay, clear: number): Pick<THarbor, "pier" | "boat" | "heading" | "board"> | null {
  if (streets.street(node, way) !== "sea") {
    return null;
  }

  const cell = nodeCell(node);
  const pier = { x: cell.x + WAYS[way].x, y: cell.y + WAYS[way].y };
  const isSea = (x: number, y: number): boolean => streets.use({ x, y }).kind === "sea";
  const upright = way === "north" || way === "south";
  const row = upright ? pier.y + WAYS[way].y : pier.y;
  const open = (heading: number): boolean => Array.from({ length: clear }, (_, index) => index + (upright ? 0 : 1)).every(step => isSea(pier.x + heading * step, row));
  const heading = way === "east" ? 1 : way === "west" ? -1 : ([1, -1] as const).find(open);

  // It lies across the pier's end, or stern on at the side, and leaves to the right or left.
  if (!heading || !isSea(pier.x, pier.y) || !open(heading) || (upright && ![-1, 1].every(side => isSea(pier.x + side, row)))) {
    return null;
  }

  const left = pier.x * CELL_TILES;
  const top = pier.y * CELL_TILES;
  const half = CELL_TILES / 2;
  const middle = { x: left + half, y: top + half };
  const gap = BOAT.gap[way];
  const out = WAYS[way];

  return {
    pier,
    heading,
    boat: { x: middle.x + out.x * (half + gap + BOAT.length / 2), y: middle.y + out.y * (half + gap + BOAT.depth / 2) },
    board: { x: middle.x + out.x * (half - STEP), y: middle.y + out.y * (half - STEP) },
  };
}

/**
 * Picks where the boat's parts lie: at three crossings near the start, apart from each other, such that
 * the doors on the way to them and the boat together come nearest what a run should pay.
 *
 * @param routes The way to each crossing
 * @param harbor The way to the boat
 * @param seed The run's seed
 * @returns The crossings, one for each part
 */
function partNodes(routes: ReadonlyMap<string, TRoute>, harbor: TRoute, seed: number): TRoute[] {
  const near = shuffled([...routes.values()].filter(({ node }) => ringOf(node) >= PART_RINGS.from && ringOf(node) <= PART_RINGS.to && keyOf(node) !== keyOf(harbor.node)), diceFor(seed, HARBOR_SALT));
  let best: { readonly routes: TRoute[]; readonly off: number } | null = null;

  for (const [index, first] of near.entries()) {
    for (const [offset, second] of near.slice(index + 1).entries()) {
      for (const third of near.slice(index + offset + 2)) {
        const picked = [first, second, third];
        const crowded = picked.reduce((sum, route, at) => sum + picked.slice(at + 1).filter(other => distance(route.node, other.node) < PART_GAP).length, 0);
        // Being apart counts for more than the price.
        const off = Math.abs(doorsOf([harbor, ...picked]) - DOORS.all) + crowded * DOORS.all;

        if (!best || off < best.off) {
          best = { routes: picked, off };
        }
      }
    }
  }

  return best?.routes ?? near.slice(0, PART_IDS.length);
}

/**
 * Adds up what the doors on several ways cost, each paid for once.
 *
 * @param routes The ways
 * @returns The points
 */
function doorsOf(routes: readonly TRoute[]): number {
  return [...new Map(routes.flatMap(route => [...route.doors])).values()].reduce((sum, price) => sum + price, 0);
}

/**
 * Finds where in a town the boat out of it lies: at the crossing by the sea with the cheapest way there
 * that isn't right by the start, on a pier run out into the water; and where the parts it needs lie. All
 * from the seed, so a town always has it in the same place.
 *
 * @param seed The run's seed
 * @param streets The town's streets
 * @returns The harbor
 */
export function harborOf(seed: number, streets: Streets): THarbor {
  const routes = routesOf(streets);
  const nearest = [...routes.values()].sort((a, b) => a.cost - b.cost || keyOf(a.node).localeCompare(keyOf(b.node)));

  // With less room to sail, or nearer, only when a town has nothing better.
  for (const { clear, least } of [{ clear: BOAT.clear, least: DOORS.boat }, { clear: 2, least: DOORS.boat }, { clear: 2, least: 0 }]) {
    for (const route of nearest.filter(found => found.cost >= least)) {
      for (const way of ["east", "west", "north", "south"] as const) {
        const berth = berthAt(streets, route.node, way, clear);

        if (berth) {
          const parts = partNodes(routes, route, seed);

          return {
            node: route.node,
            way,
            ...berth,
            parts: parts.flatMap(({ node }, index) => {
              const part = PART_IDS[index];
              const cell = nodeCell(node);

              return part ? [{ part, node, tile: { x: cell.x * CELL_TILES + PART_AT.x, y: cell.y * CELL_TILES + PART_AT.y } }] : [];
            }),
            doors: doorsOf([route, ...parts]),
          };
        }
      }
    }
  }

  // Every town is an island, so there's always a shore.
  invariant(false, `Town ${seed} has no harbor`);
}

/**
 * Finds the water the boat's hull covers at its berth, for how near it the player is.
 *
 * @param harbor The harbor
 * @param harbor.boat The middle of the boat's hull
 * @returns The box, in tiles
 */
export function hullOf({ boat }: THarbor): TBox {
  return { left: boat.x - BOAT.length / 2, top: boat.y - BOAT.depth / 2, right: boat.x + BOAT.length / 2, bottom: boat.y + BOAT.depth / 2 };
}

/**
 * Checks whether a cell is around the boat, or on its way out to sea, where nothing else floats.
 *
 * @param harbor The harbor
 * @param harbor.pier The pier's cell
 * @param harbor.boat The middle of the boat's hull
 * @param harbor.heading Which way the boat leaves
 * @param cell The cell
 * @returns Whether it is
 */
export function inWake({ pier, boat, heading }: THarbor, cell: TTile): boolean {
  const row = Math.floor(boat.y / CELL_TILES);
  const ahead = (cell.x - pier.x) * heading;

  return Math.abs(cell.y - row) <= 1 && ahead >= -1 && ahead <= WAKE_CELLS;
}

/**
 * Builds the harbor's pier: a cell of quay run out into the water, bollards down its sides, and nothing
 * else in the way.
 *
 * @param harbor The harbor
 * @param harbor.pier The pier's cell
 * @param harbor.way Which way it runs out to sea
 * @param catalog Every baked prop, by name
 * @returns The fragment
 */
export function pierFragment({ pier, way }: THarbor, catalog: TPropCatalog): TFragment {
  const builder = new FragmentBuilder(catalog);
  const left = pier.x * CELL_TILES;
  const top = pier.y * CELL_TILES;
  const last = CELL_TILES - 1;

  builder.ground(pier, PIECES.lot);

  for (const along of BOLLARDS) {
    for (const side of [0, last]) {
      builder.placeOn("bollard", way === "north" || way === "south" ? { x: left + side, y: top + along } : { x: left + along, y: top + side });
    }
  }

  return builder.build();
}
