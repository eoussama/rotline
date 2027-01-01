import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "../content/perks";
import type { TStock } from "../core/armory";
import type { TTile } from "../core/grid";
import type { TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TDistrict } from "./districts";
import type { TLandmark } from "./landmarks";
import type { TBlock, TNode } from "./lattice";
import type { TLotLayout, TOpening } from "./lots";
import type { Streets } from "./streets";
import { WALLS } from "../content/building";
import { COMPANIONS } from "../content/companions";
import { DEFENSES } from "../content/defenses";
import { PERKS, TRAP_PERKS } from "../content/perks";
import { VEHICLE_IDS } from "../content/vehicles";
import { IDLE_PERKS } from "../content/versus";
import { inStock } from "../core/armory";
import { CELL_TILES } from "../core/grid";
import { shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { beside, insideWorld, isLaid, keyOf, nodeCell, ringOf, WAY_LIST } from "./lattice";



/**
 * The part of a town a match is played in: the crossings from one corner of it to the other. The streets
 * between them are open, and those that lead out of it stay shut.
 */
export interface TArena {
  readonly from: TNode;
  readonly to: TNode;
}

/**
 * Tells the dice for arenas apart from those for anything else in a town.
 */
const ARENA_SALT = 51;
const FINDS_SALT = 52;
const STAND_SALT = 53;

/**
 * How many crossings an arena is across and down, for two players and for more.
 */
const SIZES = { duel: { x: 3, y: 2 }, crowd: { x: 3, y: 3 } } as const;

/**
 * How near and how far from the town's start an arena's crossings lie: past what's laid out by hand there, and
 * all it touches.
 */
const RINGS = { nearest: 4, farthest: 11 } as const;

/**
 * How many parts of town are looked at for one that has room for all an arena should hold.
 */
const CHOICES = 8;

/**
 * How many crossings around an arena are built, so no one in it ever sees where the town ends.
 */
export const AROUND = 2;

/**
 * What stands in an arena besides guns on its walls, by how many can play in it.
 */
const FINDS = {
  duel: { perks: 4, stands: 4, boxes: 1, chests: 1 },
  crowd: { perks: 6, stands: 6, boxes: 2, chests: 2 },
} as const;

/**
 * How far out from a town's start the guns on an arena's walls could hang, which says what they are.
 */
const STAND_RINGS = { nearest: 2, farthest: 5 } as const;

/**
 * Checks whether a crossing is in an arena.
 *
 * @param arena The arena
 * @param node The crossing
 * @param around How many crossings around it count too
 * @returns Whether it is
 */
export function inArena(arena: TArena, node: TNode, around = 0): boolean {
  return node.x >= arena.from.x - around && node.x <= arena.to.x + around && node.y >= arena.from.y - around && node.y <= arena.to.y + around;
}

/**
 * Lists an arena's crossings.
 *
 * @param arena The arena
 * @param around How many crossings around it to list too
 * @returns The crossings, row by row
 */
export function arenaNodes(arena: TArena, around = 0): TNode[] {
  const nodes: TNode[] = [];

  for (let y = arena.from.y - around; y <= arena.to.y + around; y++) {
    for (let x = arena.from.x - around; x <= arena.to.x + around; x++) {
      nodes.push({ x, y });
    }
  }

  return nodes;
}

/**
 * How much of a block is in an arena: all of it with the crossings at its four corners, none with none of them,
 * and with only some it's at the edge.
 *
 * @param arena The arena
 * @param block The block
 * @returns Whether it's in, out or at the edge
 */
export function blockIn(arena: TArena, block: TBlock): "in" | "out" | "edge" {
  const corners = [block, beside(block, "east"), beside(block, "south"), beside(beside(block, "east"), "south")].filter(node => inArena(arena, node)).length;

  return corners === 4 ? "in" : corners === 0 ? "out" : "edge";
}

/**
 * Finds the part of town that's built all the way round an arena, from the farthest crossings around it on one side to
 * those on the other.
 *
 * @param arena The arena
 * @returns It, in tiles
 */
export function arenaGround(arena: TArena): TTileRect {
  const from = nodeCell({ x: arena.from.x - AROUND, y: arena.from.y - AROUND });
  const to = nodeCell({ x: arena.to.x + AROUND, y: arena.to.y + AROUND });

  return { left: from.x * CELL_TILES, top: from.y * CELL_TILES, right: (to.x + 1) * CELL_TILES, bottom: (to.y + 1) * CELL_TILES };
}

/**
 * Finds the crossing in an arena's middle.
 *
 * @param arena The arena
 * @returns The crossing
 */
export function arenaMiddle(arena: TArena): TNode {
  return { x: Math.floor((arena.from.x + arena.to.x) / 2), y: Math.floor((arena.from.y + arena.to.y) / 2) };
}

/**
 * Counts the streets between an arena's crossings, if every one of them can be walked to.
 *
 * @param arena The arena
 * @param streets The town's streets
 * @returns How many there are, or `null` with a crossing out at sea or cut off from the rest
 */
function streetsIn(arena: TArena, streets: Streets): TNullable<number> {
  const nodes = arenaNodes(arena);
  const [first] = nodes;

  if (!first || !nodes.every(node => streets.land.holds(node)) || !arenaNodes(arena, AROUND).every(insideWorld)) {
    return null;
  }

  const seen = new Map([[keyOf(first), first]]);
  let laid = 0;

  for (const node of seen.values()) {
    for (const way of WAY_LIST) {
      const next = beside(node, way);

      if (inArena(arena, next) && isLaid(streets.street(node, way))) {
        laid += 1;
        seen.set(keyOf(next), next);
      }
    }
  }

  return seen.size === nodes.length ? laid / 2 : null;
}

/**
 * Lists the parts of a seed's town a match could be played in: away from the start, on land, with every crossing
 * in reach. Those in the kind of place asked for come first, then those with more than one way around, as far as
 * the town has any.
 *
 * @param seed The town's seed
 * @param streets The town's streets, as they run without an arena
 * @param players How many play
 * @param place The kind of place to look for, or `null` for any
 * @returns The best few, none in a town with no room for one
 */
export function arenasOf(seed: number, streets: Streets, players: number, place: TNullable<TDistrict> = null): TArena[] {
  const size = players > 2 ? SIZES.crowd : SIZES.duel;
  const { farthest } = RINGS;
  const corners = arenaNodes({ from: { x: -farthest, y: -farthest }, to: { x: farthest, y: farthest } });
  const arenas = shuffled(corners, diceFor(seed, ARENA_SALT, size.y)).map((from): TArena => ({ from, to: { x: from.x + size.x - 1, y: from.y + size.y - 1 } }));
  const crossings = size.x * size.y;
  const found: { readonly arena: TArena; readonly worth: number }[] = [];

  for (const arena of arenas) {
    // Far enough out that nothing around it is the start's.
    const laid = arenaNodes(arena).some(node => ringOf(node) < RINGS.nearest) ? null : streetsIn(arena, streets);

    if (laid === null) {
      continue;
    }

    const fits = place === null || streets.district(arenaMiddle(arena)) === place;
    // As many streets as crossings make one way around, and each more another.
    const worth = (fits ? 100 : 0) + Math.min(laid, crossings + 1);

    found.push({ arena, worth });

    if (found.filter(one => one.worth > 100 + crossings).length === CHOICES) {
      break;
    }
  }

  return found.sort((one, other) => other.worth - one.worth).slice(0, CHOICES).map(({ arena }) => arena);
}

/**
 * Fits a lot into an arena. One in the arena has no doors to pay for: they stand open, and there are two ways
 * in wherever its walls have room for them, so no one is cornered. One at the arena's edge opens to one side
 * alone, so no one gets out through it. Walls players can walk around have no windows, which leaves room to hang
 * things on them.
 *
 * @param lot The lot, as the town has it
 * @param where Whether it's in the arena or at its edge
 * @param faces Whether an opening faces the arena's own ground
 * @returns The lot
 */
export function fitLot(lot: TLotLayout, where: "in" | "edge", faces: (opening: TOpening) => boolean): TLotLayout {
  const { doors, gaps, windows } = lot;

  if (where === "edge") {
    const open = [...gaps, ...doors.filter(faces)];

    if (open.length === 0 || !open.every(faces)) {
      return { ...lot, doors: doors.filter(door => !faces(door)) };
    }

    return { ...lot, doors: [], gaps: open, windows: [] };
  }

  const ways = [...gaps, ...doors];
  const [first] = ways;
  // The window farthest from the one way in, on another side if there is one.
  const [second] = first && ways.length < 2 ? [...windows].sort((one, other) => farness(other, first) - farness(one, first)) : [];

  return { ...lot, doors: [], gaps: second ? [...ways, second] : ways, windows: [] };
}

/**
 * How far apart two openings of a lot are, with those on different sides farther than any on the same.
 *
 * @param one An opening
 * @param other Another
 * @returns How far, in tiles
 */
function farness(one: TOpening, other: TOpening): number {
  return Math.abs(one.row - other.row) * 100 + Math.abs(one.from - other.from);
}

/**
 * How far out the guns on the walls by a crossing or in a lot could hang from a town's start, which says what they
 * are: in an arena all kinds of them hang close together.
 *
 * @param seed The town's seed
 * @param at The crossing or block
 * @returns The ring
 */
export function standRing(seed: number, at: TTile): number {
  const { nearest, farthest } = STAND_RINGS;

  return nearest + Math.floor(diceFor(seed, STAND_SALT, at.x, at.y)() * (farthest - nearest + 1));
}

/**
 * Leaves out of what a town can hold all that has no place in a match: walls and defenses to build, companions, cars
 * to drive, and the perks that only help with those or with staying alive in a run.
 *
 * @param stock What the players have between them
 * @returns What a match can hold
 */
export function matchStock(stock: TStock): TStock {
  const idle = [
    ...Object.keys(WALLS).map(wall => `wall:${wall}`),
    ...Object.keys(DEFENSES).map(defense => `defense:${defense}`),
    ...Object.keys(COMPANIONS).map(companion => `companion:${companion}`),
    ...VEHICLE_IDS.map(make => `vehicle:${make}`),
    ...[...IDLE_PERKS, ...Object.values(TRAP_PERKS)].map(perk => `perk:${perk}`),
  ];

  return { locked: new Set([...stock.locked, ...idle]), fresh: [] };
}

/**
 * What an arena holds, in the order it finds room: the mystery box and the bench first, then perk machines and
 * guns by turns.
 *
 * @param arena The arena
 * @param stock What a match can hold
 * @param random The dice
 * @returns The finds
 */
export function arenaFinds(arena: TArena, stock: TStock, random: TRandom): TLandmark[] {
  const { perks, stands, boxes, chests } = FINDS[arenaNodes(arena).length > SIZES.duel.x * SIZES.duel.y ? "crowd" : "duel"];
  const machines = shuffled((Object.keys(PERKS) as TPerkId[]).filter(perk => inStock(stock, "perk", perk)), random).slice(0, perks);
  const turns = Array.from({ length: Math.max(perks, stands) }, (_, index): TLandmark[] => {
    const { [index]: perk } = machines;

    return [...(perk ? [{ kind: "perk", perk } as const] : []), ...(index < stands ? [{ kind: "stand" } as const] : [])];
  }).flat();

  return [
    { kind: "box" },
    { kind: "bench" },
    ...turns.slice(0, 4),
    { kind: "chest" },
    ...Array.from<TLandmark>({ length: boxes - 1 }).fill({ kind: "box" }),
    ...turns.slice(4),
    ...Array.from<TLandmark>({ length: chests - 1 }).fill({ kind: "chest" }),
  ];
}

/**
 * Gets the dice an arena's finds are placed with.
 *
 * @param seed The town's seed
 * @returns The dice
 */
export function findsDice(seed: number): TRandom {
  return diceFor(seed, FINDS_SALT);
}
