import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TLandmark } from "./landmarks";
import type { TBlock, TNode, TStreets } from "./lattice";
import type { TBlockLayout, TLotLayout } from "./lots";

import { DEFENSES } from "../content/defenses";
import { PERKS } from "../content/perks";
import { pickOne } from "../core/random";
import { diceFor } from "../core/seed";
import { buildingsFragment } from "./buildings";
import { byWeight, DISTRICTS } from "./districts";
import { blocksAround, insideWorld, keyOf, nodesAround, ringOf } from "./lattice";
import { findSpots, generatedLot, lotFragment } from "./lots";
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
const SECTOR_SALT = 6;

/**
 * The rings around the start whose landmarks the seed places by hand-picked rules; sectors find
 * room for everything beyond.
 */
const NEAR_RINGS = 3;

/**
 * How many crossings each way a sector of the town spans. Past the rings around the start, each
 * holds two finds, so finds lie spread out however far the town grows.
 */
const SECTOR = 3;

/**
 * How likely each of a sector's finds is each kind: a perk machine, an upgrade bench, a spot for
 * the box, a weapon stand, or a supply crate.
 */
const SECTOR_FINDS: Readonly<Record<TLandmark["kind"], number>> = { perk: 0.3, bench: 0.22, box: 0.2, stand: 0.13, defense: 0.15 };

/**
 * The perk machines the seed places around the start; the start keeps the last one.
 */
const OUTER_PERKS: readonly TPerkId[] = ["quickHands", "toughSkin", "fleetFoot", "packMule", "lifeline"];

/**
 * The perk the start's own machine sells.
 */
const START_PERK: TPerkId = "heavyHitter";

/**
 * The perks that change how the player fights, sold farther out than the start's: a few in the
 * rings around it, and every perk machine in the sectors beyond.
 */
const FAR_PERKS: readonly TPerkId[] = (Object.keys(PERKS) as TPerkId[]).filter(perk => perk !== START_PERK && !OUTER_PERKS.includes(perk));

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
 * machine and a supply crate of spike strips at the corners of the first ring, and the last perk
 * machine, two more box spots and a crate of sentry turrets in the second ring. Past those, the
 * second ring has a machine of a perk that changes how the player fights, a crate of flame vents,
 * a bench and a weapon stand, and the third two more such machines, a crate of blade traps, a
 * bench and a stand. Where a ring runs out of walls, the rest go a ring farther out.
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
  const farPerks = shuffled(FAR_PERKS, random);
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
  // Health only comes back with Lifeline, so its machine is never far.
  place({ kind: "perk", perk: OUTER_PERKS[4] ?? "lifeline" }, corners, near, far);
  place({ kind: "perk", perk: OUTER_PERKS[2] ?? "fleetFoot" }, corners, far, farther);
  place({ kind: "perk", perk: OUTER_PERKS[3] ?? "packMule" }, far, farther);
  place({ kind: "box" }, far, farther);
  place({ kind: "box" }, far, farther);
  // A cheap defense near the start, and a turret a ring farther out.
  place({ kind: "defense", defense: "spikes" }, corners, far);
  place({ kind: "defense", defense: "turret" }, far, farther);
  // Then something to come on at every few crossings: perks that change how you fight first,
  // then the other crates, benches and stands.
  place({ kind: "perk", perk: farPerks[0] ?? "bloodthirst" }, far, farther);
  place({ kind: "perk", perk: farPerks[1] ?? "afterburner" }, farther, far);
  place({ kind: "perk", perk: farPerks[2] ?? "kickback" }, farther, far);
  place({ kind: "defense", defense: "vent" }, far, farther);
  place({ kind: "defense", defense: "blades" }, farther, far);
  place({ kind: "bench" }, far, farther);
  place({ kind: "bench" }, farther, far);
  place({ kind: "stand" }, far, farther);
  place({ kind: "stand" }, farther, far);

  return byNode;
}

/**
 * Finds the sector a crossing lies in. The start's sector spans the first ring.
 *
 * @param node The crossing
 * @returns The sector
 */
export function sectorOf(node: TNode): TTile {
  return { x: Math.floor((node.x + 1) / SECTOR), y: Math.floor((node.y + 1) / SECTOR) };
}

/**
 * Where a sector's find stands: at a crossing, against a lot's wall, or inside a lot.
 */
export type TFindPlace
  = | { readonly kind: "crossing"; readonly node: TNode }
    | { readonly kind: "lot"; readonly block: TBlock };

/**
 * A sector's find, and where it stands.
 */
export interface TSectorFind {
  readonly landmark: TLandmark;
  readonly place: TFindPlace;
}

/**
 * What a sector's finds have room for.
 */
export interface TFindRoom {
  /** How many things a crossing has room for against walls */
  readonly crossing: (node: TNode) => number;
  /** Whether a block is a lot with a spot for a find inside */
  readonly lot: (block: TBlock) => boolean;
}

/**
 * Rolls what a find is: its kind by {@link SECTOR_FINDS}, a perk machine selling a perk that
 * changes how the player fights, and a crate of any defense.
 *
 * @param random The sector's dice
 * @returns The find
 */
function rollFind(random: TRandom): TLandmark {
  const kind = byWeight(SECTOR_FINDS, random());
  const perk = pickOne(FAR_PERKS, random) ?? "bloodthirst";
  const defense = pickOne(Object.keys(DEFENSES) as TDefenseId[], random) ?? "spikes";

  return kind === "perk" ? { kind, perk } : kind === "defense" ? { kind, defense } : { kind };
}

/**
 * Picks a sector's finds, and where they stand: one at each end of the sector's middle row or
 * column, by the sector's parity, so the two lie two crossings apart and neighbors' finds as far;
 * each at its crossing if there's room past the rings around the start, else in a lot of the
 * sector's beside it or beside the middle.
 *
 * @param seed The run's seed
 * @param sector The sector
 * @param room What crossings and lots have room for
 * @returns The finds, none when the sector has no room
 */
export function sectorFinds(seed: number, sector: TTile, room: TFindRoom): TSectorFind[] {
  const random = diceFor(seed, SECTOR_SALT, sector.x, sector.y);
  const middle = { x: sector.x * SECTOR, y: sector.y * SECTOR };
  const sideways = (sector.x + sector.y) % 2 === 0;
  const open = (node: TNode): boolean => ringOf(node) > NEAR_RINGS && insideWorld(node);
  const ends = [-1, 1].map(offset => (sideways ? { x: middle.x + offset, y: middle.y } : { x: middle.x, y: middle.y + offset })).filter(open);
  // Only the blocks around crossings that are built are ever laid out.
  const beside = (node: TNode): TBlock[] => (open(node) ? blocksAround(node) : []);
  const rolled = ends.map(end => ({ end, landmark: rollFind(random) }));
  const finds: TSectorFind[] = rolled.filter(({ end }) => room.crossing(end) > 0).map(({ end, landmark }) => ({ landmark, place: { kind: "crossing", node: end } }));
  // A lot is free for a find while no other find stands in it or at one of its corners.
  const free = (block: TBlock): boolean => !finds.some(({ place }) => (place.kind === "lot" ? keyOf(place.block) === keyOf(block) : blocksAround(place.node).some(found => keyOf(found) === keyOf(block))));

  for (const { end, landmark } of rolled.filter(({ end }) => room.crossing(end) === 0)) {
    // A lot beside the crossing or beside the middle. A lot belongs to the sector its top left
    // crossing lies in, so no two sectors share one.
    const block = [...beside(end), ...beside(middle)].find(found => keyOf(sectorOf(found)) === keyOf(sector) && free(found) && room.lot(found));

    if (block) {
      finds.push({ landmark, place: { kind: "lot", block } });
    }
  }

  return finds;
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
  /** Each sector's finds, worked out the first time one of its crossings or lots is built */
  readonly #finds = new Map<string, readonly TSectorFind[]>();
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
    this.#landmarks = landmarksOf(seed, node => this.#roomAt(node));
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

    return [...blocks, crossingFragment(this.seed, node, this.#catalog, cell => this.lotAt(cell), this.landmarksAt(node), this.#streetsOf(node), this.streets.district(node))];
  }

  /**
   * Gets what the seed puts at a crossing: the landmarks around the start, or out past them, its
   * sector's find if one stands there.
   *
   * @param node The crossing
   * @returns Its landmarks
   */
  landmarksAt(node: TNode): readonly TLandmark[] {
    const near = this.#landmarks.get(keyOf(node));

    if (near || ringOf(node) <= NEAR_RINGS) {
      return near ?? [];
    }

    return this.finds(sectorOf(node)).filter(({ place }) => place.kind === "crossing" && keyOf(place.node) === keyOf(node)).map(({ landmark }) => landmark);
  }

  /**
   * Gets the find the seed puts inside a lot, if it gave the lot one.
   *
   * @param block The lot's block
   * @returns The find, or `null`
   */
  #lotFind(block: TBlock): TNullable<TLandmark> {
    return this.finds(sectorOf(block)).find(({ place }) => place.kind === "lot" && keyOf(place.block) === keyOf(block))?.landmark ?? null;
  }

  /**
   * Gets a sector's finds, and where they stand.
   *
   * @param sector The sector
   * @returns The finds, none when it has no room
   */
  finds(sector: TTile): readonly TSectorFind[] {
    let found = this.#finds.get(keyOf(sector));

    if (found === undefined) {
      found = sectorFinds(this.seed, sector, {
        crossing: node => this.#roomAt(node),
        lot: (block) => {
          const layout = this.layoutOf(block);

          return layout.kind === "lot" && findSpots(layout).length > 0;
        },
      });
      this.#finds.set(keyOf(sector), found);
    }

    return found;
  }

  /**
   * Counts how many things a crossing has room for against lots' walls.
   *
   * @param node The crossing
   * @returns How many
   */
  #roomAt(node: TNode): number {
    return roomFor(node, this.#streetsOf(node), cell => this.lotAt(cell));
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
        return lotFragment(layout, this.#catalog, random, this.#lotFind(layout.block));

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
