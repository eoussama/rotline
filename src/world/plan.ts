import type { TPerkId } from "../content/perks";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TBlock, TNode, TStreets } from "./lattice";
import type { TBlockLayout, TLotLayout } from "./lots";
import type { TLandmark } from "./roads";

import { diceFor } from "../core/seed";
import { buildingsFragment } from "./buildings";
import { DISTRICTS } from "./districts";
import { blocksAround, insideWorld, keyOf, nodesAround, ringOf } from "./lattice";
import { generatedLot, lotFragment } from "./lots";
import { plazaFragment } from "./plazas";
import { crossingFragment, roomFor } from "./roads";
import { START_LOTS, START_NODE, startFragment, startLot } from "./start";
import { Streets } from "./streets";



/**
 * Tells dice for landmarks and blocks' insides apart from dice for anything else.
 */
const LANDMARK_SALT = 3;
const INSIDE_SALT = 4;
const BUILT_SALT = 5;

/**
 * The perk machines the seed places around the start; the start keeps the last one.
 */
const OUTER_PERKS: readonly TPerkId[] = ["quickHands", "toughSkin", "fleetFoot", "packMule"];

/**
 * Shuffles a list with the given dice.
 *
 * @param items The list
 * @param random The dice
 * @returns A shuffled copy
 */
function shuffled<T>(items: readonly T[], random: TRandom): T[] {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    const held = copy[index] as T;

    copy[index] = copy[other] as T;
    copy[other] = held;
  }

  return copy;
}

/**
 * Lists the crossings in one ring around the start that fit in the world.
 *
 * @param ring The ring
 * @returns The crossings, row by row
 */
function ringNodes(ring: number): TNode[] {
  const nodes: TNode[] = [];

  for (let y = -ring; y <= ring; y++) {
    for (let x = -ring; x <= ring; x++) {
      if (ringOf({ x, y }) === ring && insideWorld({ x, y })) {
        nodes.push({ x, y });
      }
    }
  }

  return nodes;
}

/**
 * Places a seed's landmarks, each at a crossing with a lot's wall to stand against, two at most
 * to a crossing: the box's first spot and two perk machines one barricade from the start, a perk
 * machine at a corner of the first ring, and the last perk machine and two more box spots in the
 * second ring. Where a ring runs out of walls, the rest go a ring farther out.
 *
 * @param seed The run's seed
 * @param room How many things a crossing has room for against walls
 * @returns What each crossing holds, by its key
 */
export function landmarksOf(seed: number, room: (node: TNode) => number): ReadonlyMap<string, readonly TLandmark[]> {
  const random = diceFor(seed, LANDMARK_SALT);
  const left = new Map<string, number>();
  const byNode = new Map<string, TLandmark[]>();
  // The four crossings straight out from the start are one barricade away.
  const near = shuffled(ringNodes(1).filter(node => node.x === 0 || node.y === 0), random);
  const corners = shuffled(ringNodes(1).filter(node => node.x !== 0 && node.y !== 0), random);
  const far = shuffled(ringNodes(2), random);
  const farther = shuffled(ringNodes(3), random);
  const place = (landmark: TLandmark, ...choices: readonly TNode[][]): void => {
    const roomAt = (node: TNode): number => left.get(keyOf(node)) ?? Math.min(2, room(node));
    const node = choices.flat().find(found => roomAt(found) > 0);

    if (node) {
      left.set(keyOf(node), roomAt(node) - 1);
      byNode.set(keyOf(node), [...byNode.get(keyOf(node)) ?? [], landmark]);
    }
  };

  // The box starts on the first spot built, so the only other spots are a ring farther out.
  place({ kind: "box" }, near, corners, far);
  place({ kind: "perk", perk: OUTER_PERKS[0] ?? "quickHands" }, near, corners, far);
  place({ kind: "perk", perk: OUTER_PERKS[1] ?? "toughSkin" }, near, corners, far);
  place({ kind: "perk", perk: OUTER_PERKS[2] ?? "fleetFoot" }, corners, far, farther);
  place({ kind: "perk", perk: OUTER_PERKS[3] ?? "packMule" }, far, farther);
  place({ kind: "box" }, far, farther);
  place({ kind: "box" }, far, farther);

  return byNode;
}

/**
 * A seeded town that grows: which crossings and blocks are built, which crossings the player has
 * reached, and the fragments each step adds. The same seed always builds the same town, in whatever
 * order its doors are opened or the camera shows it.
 */
export class TownPlan {
  readonly seed: number;
  readonly streets: Streets;
  readonly #catalog: TPropCatalog;
  readonly #landmarks: ReadonlyMap<string, readonly TLandmark[]>;
  readonly #built = new Set<string>();
  readonly #blocks = new Set<string>();
  readonly #reached = new Set<string>();
  readonly #layouts = new Map<string, TBlockLayout>();

  /**
   * Plans a town.
   *
   * @param seed The run's seed
   * @param catalog Every baked prop, by name
   */
  constructor(seed: number, catalog: TPropCatalog) {
    this.seed = seed;
    this.streets = new Streets(seed);
    this.#catalog = catalog;
    this.#landmarks = landmarksOf(seed, node => roomFor(node, this.#streetsOf(node), cell => this.lotAt(cell)));
  }

  /**
   * Starts the town: the start, then everything around it.
   *
   * @returns The fragments, in order
   */
  start(): TFragment[] {
    this.#built.add(keyOf(START_NODE));

    for (const lot of START_LOTS) {
      this.#blocks.add(keyOf(lot.block));
    }

    return [startFragment(this.#catalog), ...this.reach(START_NODE)];
  }

  /**
   * Grows the town around a crossing the player can now reach: every crossing around it is built,
   * with the blocks around those, so what lies past each barricade is always there.
   *
   * @param node The crossing
   * @returns The fragments to add, in order; none if it was reached before
   */
  reach(node: TNode): TFragment[] {
    if (this.#reached.has(keyOf(node))) {
      return [];
    }

    this.#reached.add(keyOf(node));

    return [node, ...nodesAround(node)].flatMap(found => this.build(found));
  }

  /**
   * Builds a crossing's area and the blocks around it not built yet: their lots and squares, then
   * the crossing.
   *
   * @param node The crossing
   * @returns The fragments to add, in order; none if it's built already or past the world's edge
   */
  build(node: TNode): TFragment[] {
    if (!insideWorld(node) || this.#built.has(keyOf(node))) {
      return [];
    }

    this.#built.add(keyOf(node));

    const blocks = blocksAround(node).filter(block => !this.#blocks.has(keyOf(block))).map((block) => {
      const layout = this.layoutOf(block);
      const random = diceFor(this.seed, INSIDE_SALT, block.x, block.y);

      this.#blocks.add(keyOf(block));

      return this.#fragmentOf(layout, random);
    });

    return [...blocks, crossingFragment(this.seed, node, this.#catalog, cell => this.lotAt(cell), this.#landmarks.get(keyOf(node)) ?? [], this.#streetsOf(node), this.streets.district(node))];
  }

  /**
   * Gets what a block holds: the start's own lot, an open square, buildings, or a lot laid out by
   * the seed over its cells.
   *
   * @param block The block
   * @returns Its layout
   */
  layoutOf(block: TBlock): TBlockLayout {
    let layout = this.#layouts.get(keyOf(block));

    if (!layout) {
      const cells = this.streets.cellsOf(block);
      const district = this.streets.district(block);

      layout = startLot(block)
        ?? (this.streets.plaza(block) ? { kind: "plaza", block, district, cells } : null)
        ?? (this.#builtUp(block, cells) ? { kind: "buildings", block, district, cells } : null)
        ?? generatedLot(this.seed, block, cells, district, cell => this.streets.groundAt(cell));
      this.#layouts.set(keyOf(block), layout);
    }

    return layout;
  }

  /**
   * Gets the lot on a cell, if a lot covers it.
   *
   * @param cell The cell
   * @returns The lot, or `null` for a road or a square
   */
  lotAt(cell: TTile): TLotLayout | null {
    const use = this.streets.use(cell);
    const layout = use.kind === "block" ? this.layoutOf(use.block) : null;

    return layout?.kind === "lot" ? layout : null;
  }

  /**
   * Builds what a block holds.
   *
   * @param layout The block's layout
   * @param random The block's dice
   * @returns The fragment
   */
  #fragmentOf(layout: TBlockLayout, random: TRandom): TFragment {
    switch (layout.kind) {
      case "lot":
        return lotFragment(layout, this.#catalog, random);

      case "plaza":
        return plazaFragment(layout, this.#catalog, random, cell => this.lotAt(cell));

      case "buildings":
        return buildingsFragment(layout, this.#catalog, random);
    }
  }

  /**
   * Checks whether a block is built up with buildings, by its district's odds: only a block whose
   * cells run in one row, since buildings front the street below in a single line.
   *
   * @param block The block
   * @param cells Its cells
   * @returns Whether it is
   */
  #builtUp(block: TBlock, cells: readonly TTile[]): boolean {
    return cells.every(cell => cell.y === cells[0]?.y) && diceFor(this.seed, BUILT_SALT, block.x, block.y)() < DISTRICTS[this.streets.district(block)].built;
  }

  /**
   * Gets how a crossing's streets run.
   *
   * @param node The crossing
   * @returns How its street runs each way
   */
  #streetsOf(node: TNode): TStreets {
    return way => this.streets.street(node, way);
  }
}
