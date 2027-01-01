import type { TNullable } from "@eoussama/core";
import type { TTile } from "../core/grid";
import type { TArena } from "./arena";
import type { TCourse } from "./course";
import type { TDistrict } from "./districts";
import type { TBlock, TNode, TStreet, TWay } from "./lattice";

import { isDefined } from "@eoussama/core";

import { diceFor } from "../core/seed";
import { blockIn, inArena } from "./arena";
import { streetKey } from "./course";
import { districtOf, DISTRICTS } from "./districts";
import { Land, middleOf } from "./land";
import { ACROSS, beside, blockCells, DOWN, holdsBarricade, isLaid, keyOf, ringOf, START_CELL, WAY_LIST } from "./lattice";



/**
 * Open ground a cell is part of: its area's name, and how far out from the start it is, in rings.
 */
export interface TOpenGround {
  readonly area: string;
  readonly ring: number;
}

/**
 * What a cell of the town is: a crossing or street the areas walk, the sea, or ground of a block's
 * lot or square, which may have taken a closed street into it.
 */
export type TCellUse
  = | { readonly kind: "road" }
    | { readonly kind: "sea" }
    | { readonly kind: "block"; readonly block: TBlock };

/**
 * Tells dice for streets and blocks apart from dice for anything else at the same coordinates.
 */
const DISTRICT_SALT = 10;
const PARENT_SALT = 11;
const CLOSE_SALT = 12;
const FREE_SALT = 13;
const PLAZA_SALT = 14;

/**
 * A street, named by its crossing to the west or north and whether it runs across from there, or
 * down.
 */
interface TEdge {
  readonly from: TNode;
  readonly across: boolean;
}

/**
 * The blocks around the start, laid out by hand: they never take a street, and never open up.
 *
 * @param block The block
 * @returns Whether it's one of the start's
 */
export function isStartBlock(block: TBlock): boolean {
  return block.x >= -1 && block.x <= 0 && block.y >= -1 && block.y <= 0;
}

/**
 * Gets the quarter a crossing or block is in: four crossings, two across and two down, whose
 * streets may run free between them, with the block in their middle.
 *
 * @param at The crossing, or a block by its top-left crossing
 * @returns The quarter
 */
export function quarterOf(at: TTile): TTile {
  return { x: Math.floor(at.x / 2), y: Math.floor(at.y / 2) };
}

/**
 * Gets the street leaving a crossing one way.
 *
 * @param node The crossing
 * @param way The way
 * @returns The street
 */
function edgeOf(node: TNode, way: TWay): TEdge {
  switch (way) {
    case "east":
      return { from: node, across: true };

    case "west":
      return { from: beside(node, "west"), across: true };

    case "south":
      return { from: node, across: false };

    case "north":
      return { from: beside(node, "north"), across: false };
  }
}

/**
 * Gets the key a street is filed under.
 *
 * @param edge The street
 * @returns Its key
 */
function edgeKey(edge: TEdge): string {
  return `${keyOf(edge.from)},${edge.across ? "e" : "s"}`;
}

/**
 * Gets the block that would take a street into its lot: the block above a street across, or the
 * block left of a street down.
 *
 * @param edge The street
 * @returns The block
 */
function takerOf(edge: TEdge): TBlock {
  return beside(edge.from, edge.across ? "north" : "west");
}

/**
 * Gets a street's crossing at its east or south end.
 *
 * @param edge The street
 * @returns The crossing
 */
function endOf(edge: TEdge): TNode {
  return beside(edge.from, edge.across ? "east" : "south");
}

/**
 * Checks whether a crossing is the start's.
 *
 * @param node The crossing
 * @returns Whether it is
 */
function isStart(node: TNode): boolean {
  return node.x === 0 && node.y === 0;
}

/**
 * Finds where a cell sits in the lattice: the crossing up and left of it, and how many cells
 * across and down from that crossing.
 *
 * @param cell The cell
 * @returns The crossing, column and row
 */
function placeOf(cell: TTile): { readonly node: TNode; readonly column: number; readonly row: number } {
  const across = cell.x - START_CELL.x;
  const down = cell.y - START_CELL.y;
  const node = { x: Math.floor(across / ACROSS), y: Math.floor(down / DOWN) };

  return { node, column: across - node.x * ACROSS, row: down - node.y * DOWN };
}

/**
 * A seed's streets: which run free, which are gated by barricades, and which are closed off into
 * the lots beside them. Every crossing keeps one street toward the start that never closes, so the
 * whole town stays connected; quarters in open districts run free and may open a square in their
 * middle, and closed districts take most streets into their lots, leaving alleys with one way
 * through. Streets end at the sea. In a town with an arena, its streets all run free, and those out of
 * it are gated; in one that's raced through, so do those on the way. Everything here is worked out from
 * the seed and the coordinates alone, so it's the same whatever has been built.
 */
export class Streets {
  readonly land: Land;
  readonly #seed: number;
  readonly #arena: TNullable<TArena>;
  /** The streets a race goes down, by name */
  readonly #raced: ReadonlySet<string>;
  /** Each block's district, worked out once */
  readonly #districts = new Map<string, TDistrict>();
  readonly #streets = new Map<string, TStreet>();
  /** Whether each street is closed, kept apart since a street across looks up the one above it */
  readonly #closings = new Map<string, boolean>();
  /** Each crossing's area, by the crossing */
  readonly #areas = new Map<string, string>();

  /**
   * Lays out a seed's streets.
   *
   * @param seed The run's seed
   * @param arena The part of town a match is played in, if any
   * @param course The way a race is run through it, if any
   */
  constructor(seed: number, arena: TNullable<TArena> = null, course: TNullable<TCourse> = null) {
    this.#seed = seed;
    this.#arena = arena;
    this.#raced = new Set(course?.nodes.slice(1).map((node, index) => streetKey(course.nodes[index] ?? node, node)));
    this.land = new Land(seed);
  }

  /**
   * Gets a crossing's or block's district.
   *
   * @param at The crossing, or a block by its top-left crossing
   * @returns The district
   */
  district(at: TTile): TDistrict {
    let district = this.#districts.get(keyOf(at));

    if (!district) {
      const middle = middleOf(at);

      district = districtOf(this.land.climate(middle), this.land.inland(middle), diceFor(this.#seed, DISTRICT_SALT, at.x, at.y));
      this.#districts.set(keyOf(at), district);
    }

    return district;
  }

  /**
   * Gets the district a cell is in.
   *
   * @param cell The cell
   * @returns The district of the block whose top left crossing is nearest up and left of it
   */
  districtAt(cell: TTile): TDistrict {
    return this.district(placeOf(cell).node);
  }

  /**
   * Gets the street a crossing always keeps toward the start: west or east toward the start's
   * column, or north or south toward its row, picked by the seed where both lead there over land.
   *
   * @param node The crossing
   * @returns The way, or `null` for the start itself
   */
  homeward(node: TNode): TWay | null {
    const [first, second] = this.land.homeward(node);

    if (first && second) {
      return diceFor(this.#seed, PARENT_SALT, node.x, node.y)() < 0.5 ? first : second;
    }

    return first ?? null;
  }

  /**
   * Gets how the street leaving a crossing one way runs.
   *
   * @param node The crossing
   * @param way The way
   * @returns How it runs
   */
  street(node: TNode, way: TWay): TStreet {
    const edge = edgeOf(node, way);
    const key = edgeKey(edge);
    let street = this.#streets.get(key);

    if (!street) {
      street = !this.land.holds(edge.from) || !this.land.holds(endOf(edge)) ? "sea" : this.#closed(edge) ? "closed" : this.#free(edge) ? "free" : "gated";

      if (this.#arena && isLaid(street)) {
        const ends = [edge.from, endOf(edge)].filter(node => inArena(this.#arena as TArena, node)).length;

        street = ends === 2 ? "free" : ends === 1 ? "gated" : street;
      }

      if (this.#raced.has(streetKey(edge.from, endOf(edge)))) {
        street = "free";
      }

      this.#streets.set(key, street);
    }

    return street;
  }

  /**
   * Gets which streets a block takes into its lot: the one down its right side, the one along its
   * bottom, both, or neither.
   *
   * @param block The block
   * @returns What it takes
   */
  takes(block: TBlock): { readonly right: boolean; readonly down: boolean } {
    return {
      right: this.street(beside(block, "east"), "south") === "closed",
      down: this.street(beside(block, "south"), "east") === "closed",
    };
  }

  /**
   * Checks whether a block is left open as a square: the middle block of a quarter whose four
   * crossings are one area, so walking across it goes round no barricade. At an arena's edge there are none.
   *
   * @param block The block
   * @returns Whether it's a square
   */
  plaza(block: TBlock): boolean {
    const middle = block.x % 2 === 0 && block.y % 2 === 0;

    if (!middle || isStartBlock(block) || !this.#joined(quarterOf(block)) || (this.#arena && blockIn(this.#arena, block) === "edge")) {
      return false;
    }

    return diceFor(this.#seed, PLAZA_SALT, block.x, block.y)() < DISTRICTS[this.district(block)].plaza;
  }

  /**
   * Lists the cells of a block's ground: its own two, and those of the streets it takes.
   *
   * @param block The block
   * @returns The cells, its own first
   */
  cellsOf(block: TBlock): TTile[] {
    const [left, right] = blockCells(block);
    const takes = this.takes(block);

    return [
      left,
      right,
      ...(takes.right ? [beside(right, "east")] : []),
      ...(takes.down ? [beside(left, "south"), beside(right, "south")] : []),
    ];
  }

  /**
   * Finds what a cell is: a crossing or street, a block's ground, or the sea.
   *
   * @param cell The cell
   * @returns What it is
   */
  use(cell: TTile): TCellUse {
    const { node, column, row } = placeOf(cell);

    if (row === 1 && column > 0) {
      return this.land.holdsBlock(node) ? { kind: "block", block: node } : { kind: "sea" };
    }

    if (row === 0 && column === 0) {
      return { kind: this.land.holds(node) ? "road" : "sea" };
    }

    const way = row === 0 ? "east" : "south";

    switch (this.street(node, way)) {
      case "closed":
        return { kind: "block", block: takerOf(edgeOf(node, way)) };

      case "sea":
        return { kind: "sea" };

      default:
        return { kind: "road" };
    }
  }

  /**
   * Finds what open ground a cell is part of: its area, the crossings joined by free streets whose
   * roads, or square, it's part of, and how far out the crossing holding it is. Cells of two areas
   * are kept apart by a barricade.
   *
   * @param cell The cell
   * @returns Its area's name and ring, or `null` for a lot's or buildings' ground, or the sea
   */
  groundAt(cell: TTile): TOpenGround | null {
    const use = this.use(cell);

    if (use.kind === "block") {
      return this.plaza(use.block) ? { area: this.#areaOf(use.block), ring: ringOf(use.block) } : null;
    }

    if (use.kind === "sea") {
      return null;
    }

    // A street across is held half by each end; a street down by the end holding its barricade.
    const { node, column, row } = placeOf(cell);
    const owner = row === 0
      ? (column === 2 ? beside(node, "east") : node)
      : (holdsBarricade(node, "south") ? node : beside(node, "south"));

    return { area: this.#areaOf(owner), ring: ringOf(owner) };
  }

  /**
   * Names a crossing's area by the first of its crossings: those it reaches over free streets.
   *
   * @param node The crossing
   * @returns The area's name
   */
  #areaOf(node: TNode): string {
    let name = this.#areas.get(keyOf(node));

    if (!isDefined(name)) {
      const area = new Map([[keyOf(node), node]]);

      for (const reached of area.values()) {
        for (const way of WAY_LIST.filter(found => this.street(reached, found) === "free")) {
          const next = beside(reached, way);

          area.set(keyOf(next), next);
        }
      }

      name = [...area.keys()].sort()[0] ?? keyOf(node);
      this.#areas.set(keyOf(node), name);
    }

    return name;
  }

  /**
   * Checks whether a street is closed: the block beside it rolled to take it, unless that's a
   * start block or the street is a crossing's way toward the start, and for a street across,
   * unless the block above took its own top street, which would leave its lot no road to open
   * onto.
   *
   * @param edge The street
   * @returns Whether it's closed
   */
  #closed(edge: TEdge): boolean {
    const key = edgeKey(edge);
    let closed = this.#closings.get(key);

    if (closed === undefined) {
      closed = this.#wantsClosed(edge) && (!edge.across || !this.#closed({ from: beside(edge.from, "north"), across: true }));
      this.#closings.set(key, closed);
    }

    return closed;
  }

  /**
   * Checks whether the block beside a street would take it, by the seed alone: never a street
   * along one of the start's lots, whose doors and windows were laid out by hand facing them.
   *
   * @param edge The street
   * @returns Whether it would
   */
  #wantsClosed(edge: TEdge): boolean {
    const taker = takerOf(edge);

    // The block on the street's other side: below a street across, right of a street down.
    if (isStartBlock(taker) || isStartBlock(edge.from) || this.#homeward(edge)) {
      return false;
    }

    // By the sea a block keeps its street across, or it might be left facing nothing but water, and
    // no street is taken by a block that isn't there.
    if (!this.land.holdsBlock(taker) || (edge.across && ![-1, 0, 1].every(down => [0, 1].every(across => this.land.holds({ x: edge.from.x + across, y: edge.from.y + down }))))) {
      return false;
    }

    return diceFor(this.#seed, CLOSE_SALT, edge.from.x, edge.from.y, edge.across ? 0 : 1)() < DISTRICTS[this.district(taker)].closed;
  }

  /**
   * Checks whether a street is either end's way toward the start.
   *
   * @param edge The street
   * @returns Whether it is
   */
  #homeward(edge: TEdge): boolean {
    const end = endOf(edge);

    return edge.across
      ? this.homeward(edge.from) === "east" || this.homeward(end) === "west"
      : this.homeward(edge.from) === "south" || this.homeward(end) === "north";
  }

  /**
   * Checks whether a street runs free: it's inside one quarter, and rolled free, or its quarter's
   * other free streets join all four of its crossings anyway, so a barricade there would gate
   * nothing.
   *
   * @param edge The street
   * @returns Whether it's free
   */
  #free(edge: TEdge): boolean {
    const quarter = quarterOf(edge.from);

    if (keyOf(quarterOf(endOf(edge))) !== keyOf(quarter) || isStart(edge.from) || isStart(endOf(edge))) {
      return false;
    }

    return this.#rolledFree(edge) || this.#joined(quarter);
  }

  /**
   * Checks whether a street inside a quarter rolled free, by the seed alone: never one of the
   * start's, never a closed one, and never one leading out to sea.
   *
   * @param edge The street
   * @returns Whether it did
   */
  #rolledFree(edge: TEdge): boolean {
    if (isStart(edge.from) || isStart(endOf(edge)) || this.#closed(edge)) {
      return false;
    }

    if (!this.land.holds(edge.from) || !this.land.holds(endOf(edge))) {
      return false;
    }

    return diceFor(this.#seed, FREE_SALT, edge.from.x, edge.from.y, edge.across ? 0 : 1)() < DISTRICTS[this.district(edge.from)].free;
  }

  /**
   * Checks whether a quarter's free streets join all four of its crossings: any three of the four
   * streets round its middle block do.
   *
   * @param quarter The quarter
   * @returns Whether they're one area
   */
  #joined(quarter: TTile): boolean {
    const corner = { x: quarter.x * 2, y: quarter.y * 2 };
    const round: readonly TEdge[] = [
      { from: corner, across: true },
      { from: beside(corner, "south"), across: true },
      { from: corner, across: false },
      { from: beside(corner, "east"), across: false },
    ];

    return round.filter(edge => this.#rolledFree(edge)).length >= 3;
  }
}
