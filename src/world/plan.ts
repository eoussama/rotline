import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { THarbor } from "./harbor";
import type { TLandmark } from "./landmarks";
import type { TBlock, TNode, TStreets } from "./lattice";
import type { TBlockLayout, TLotLayout } from "./lots";

import { DEFENSES } from "../content/defenses";
import { PERKS, TRAP_PERKS } from "../content/perks";
import { fillIn, freshFirst, FULL_STOCK, inStock } from "../core/armory";
import { pickOne, shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { distanceSquared } from "../core/vec";
import { buildingsFragment } from "./buildings";
import { byWeight, DISTRICTS } from "./districts";
import { meanGrowth, overgrowthOf } from "./greenery";
import { harborOf, inWake, pierFragment } from "./harbor";
import { isOpen } from "./landmarks";
import { blocksAround, insideWorld, keyOf, nodeCell, nodesAround, ringOf } from "./lattice";
import { blockRing, findSpots, generatedLot, lotFragment } from "./lots";
import { PIECES, SOFT_PIECES } from "./pieces";
import { plazaFragment } from "./plazas";
import { crossingFragment, roomFor } from "./roads";
import { START_LOTS, START_NODE, START_PERK, startFragment, startLot } from "./start";
import { isStartBlock, Streets } from "./streets";
import { watersFragment } from "./waters";
import { woodFragment } from "./woods";



/**
 * Tells dice for landmarks and blocks' insides apart from dice for anything else.
 */
const LANDMARK_SALT = 3;
const INSIDE_SALT = 4;
const BUILT_SALT = 5;
const SECTOR_SALT = 6;
const WATER_SALT = 8;
const WOOD_SALT = 9;

/**
 * How many cells across and down each crossing builds the sea over: its own and those up to the next.
 */
const PARCEL = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] as const;

/**
 * The nearest ring a wood can grow in: nearer in, every wall is kept for what a run needs early on.
 */
const WOOD_RING = 3;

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
 * the box, a weapon stand, a supply crate, or a supply chest.
 */
const SECTOR_FINDS: Readonly<Record<Exclude<TLandmark["kind"], "melee">, number>> = { perk: 0.3, bench: 0.22, box: 0.2, stand: 0.13, defense: 0.15, chest: 0.12 };

/**
 * The perk machines the seed places around the start; the start keeps the last one.
 */
const OUTER_PERKS: readonly TPerkId[] = ["quickHands", "toughSkin", "fleetFoot", "packMule", "lifeline"];

/**
 * The perks that change how the player fights, sold farther out than the start's: a few in the
 * rings around it, and every perk machine in the sectors beyond.
 */
const FAR_PERKS: readonly TPerkId[] = (Object.keys(PERKS) as TPerkId[]).filter(perk => perk !== START_PERK && !OUTER_PERKS.includes(perk));

/**
 * The perks that each make one kind of defense better, whose machines stand near that defense's
 * crate.
 */
const CRATE_PERKS: ReadonlySet<TPerkId> = new Set(Object.values(TRAP_PERKS));

/**
 * Lists the defenses a run can bring.
 *
 * @param stock What it can bring
 * @returns The defenses
 */
function openDefenses(stock: TStock): TDefenseId[] {
  return (Object.keys(DEFENSES) as TDefenseId[]).filter(defense => inStock(stock, "defense", defense));
}

/**
 * Lists the perks found past the first ones that a run can bring.
 *
 * @param stock What it can bring
 * @returns The perks
 */
function openPerks(stock: TStock): TPerkId[] {
  return FAR_PERKS.filter(perk => inStock(stock, "perk", perk));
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
 * second ring has a machine of a perk that changes how the player fights, crates of flame vents and
 * boomboxes, a chainsaw, a bench and a weapon stand, and the third four more such machines, crates
 * of blade traps, tesla coils and mortars, a bench and a stand. A supply chest stands as
 * near the start as there's room for, and another farther out. The machine of the perk that makes a
 * defense better stands near its crate. Where a ring's crossings run out of walls, the rest go inside
 * the lots beside them, and where those are full too, a ring farther out. What the player hasn't
 * unlocked isn't there; a perk of theirs takes a locked one's place near the start.
 *
 * @param seed The run's seed
 * @param room What crossings and lots have room for
 * @param stock What the player's runs can bring
 * @returns What each crossing holds, and each lot, by their keys
 */
function landmarksOf(seed: number, room: TFindRoom, stock: TStock): TLandmarks {
  const random = diceFor(seed, LANDMARK_SALT);
  const left = new Map<string, number>();
  const byNode = new Map<string, TLandmark[]>();
  const byBlock = new Map<string, TLandmark>();
  // The four crossings straight out from the start are one barricade away.
  const near = shuffled(ringNodes(1).filter(node => node.x === 0 || node.y === 0), random);
  const corners = shuffled(ringNodes(1).filter(node => node.x !== 0 && node.y !== 0), random);
  const far = shuffled(ringNodes(2), random);
  const farther = shuffled(ringNodes(3), random);
  // What was just unlocked comes first, so its first run has it for sure.
  const others = freshFirst(stock, "perk", shuffled(openPerks(stock).filter(perk => !CRATE_PERKS.has(perk)), random));
  const [quickHands, toughSkin, fleetFoot, packMule, lifeline] = fillIn(stock, "perk", OUTER_PERKS, others);
  const farPerks = others.filter(perk => ![quickHands, toughSkin, fleetFoot, packMule, lifeline].includes(perk));
  const place = (landmark: TLandmark, ...choices: readonly TNode[][]): TNullable<TTile> => {
    const roomAt = (node: TNode): number => left.get(keyOf(node)) ?? Math.min(2, room.crossing(node));

    if (!isOpen(landmark, stock)) {
      return null;
    }

    for (const nodes of choices) {
      const node = nodes.find(found => roomAt(found) > 0);

      if (node) {
        left.set(keyOf(node), roomAt(node) - 1);
        byNode.set(keyOf(node), [...byNode.get(keyOf(node)) ?? [], landmark]);

        return node;
      }

      // Lots farther out are the sectors' to fill. The box keeps to the streets: it starts on the first
      // spot built, and a crossing's lots are built before its streets.
      const block = landmark.kind === "box" ? undefined : nodes.flatMap(blocksAround).find(found => !isStartBlock(found) && blockRing(found) <= NEAR_RINGS && !byBlock.has(keyOf(found)) && room.lot(found));

      if (block) {
        byBlock.set(keyOf(block), landmark);

        return block;
      }
    }

    return null;
  };
  const machine = (perk: TNullable<TPerkId> | undefined, ...choices: readonly TNode[][]): void => {
    if (perk) {
      place({ kind: "perk", perk }, ...choices);
    }
  };
  // A crate, and near it the machine of the perk that makes what it sells better.
  const crate = (defense: TDefenseId, ...choices: readonly TNode[][]): void => {
    const node = place({ kind: "defense", defense }, ...choices);

    if (node) {
      machine(TRAP_PERKS[defense], [...corners, ...far, ...farther].toSorted((a, b) => distanceSquared(a, node) - distanceSquared(b, node)));
    }
  };

  // The box starts on the first spot built, so the only other spots are a ring farther out.
  place({ kind: "box" }, near, corners, far);
  machine(quickHands, near, corners, far);
  machine(toughSkin, near, corners, far);
  // Health only comes back with Lifeline, so its machine is never far.
  machine(lifeline, corners, near, far);
  machine(fleetFoot, corners, far, farther);
  machine(packMule, far, farther);
  // Something free behind the first barricades, where there's room left.
  place({ kind: "chest" }, corners, far, farther);
  place({ kind: "box" }, far, farther);
  place({ kind: "box" }, far, farther);
  // A cheap defense near the start, and a turret a ring farther out.
  crate("spikes", corners, far);
  crate("turret", far, farther);
  place({ kind: "chest" }, farther, far);
  // Then something to come on at every few crossings: perks that change how you fight first,
  // then the other crates, benches and stands.
  machine(farPerks[0], far, farther);
  machine(farPerks[1], farther, far);
  machine(farPerks[2], farther, far);
  place({ kind: "melee", melee: "chainsaw" }, far, farther);
  crate("vent", far, farther);
  crate("blades", farther, far);
  crate("boombox", far, farther);
  crate("tesla", farther, far);
  crate("mortar", farther, far);
  place({ kind: "bench" }, far, farther);
  place({ kind: "bench" }, farther, far);
  place({ kind: "stand" }, far, farther);
  place({ kind: "stand" }, farther, far);
  machine(farPerks[3], farther, far);
  machine(farPerks[4], farther, far);

  return { crossings: byNode, lots: byBlock };
}

/**
 * What the seed puts near the start: at each crossing, and inside each lot, by their keys.
 */
interface TLandmarks {
  readonly crossings: ReadonlyMap<string, readonly TLandmark[]>;
  readonly lots: ReadonlyMap<string, TLandmark>;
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
 * What finds have room for.
 */
export interface TFindRoom {
  /** How many things a crossing has room for against walls */
  readonly crossing: (node: TNode) => number;
  /** Whether a block is a lot with a spot for a find inside */
  readonly lot: (block: TBlock) => boolean;
}

/**
 * Rolls what a find is: its kind by {@link SECTOR_FINDS} among those the player has unlocked
 * anything for, a perk machine selling a perk that changes how the player fights, and a crate of
 * any defense.
 *
 * @param random The sector's dice
 * @param stock What the player's runs can bring
 * @returns The find
 */
function rollFind(random: TRandom, stock: TStock): TLandmark {
  const perks = openPerks(stock);
  const defenses = openDefenses(stock);
  const share = (kind: "bench" | "box" | "chest"): number => (isOpen({ kind }, stock) ? SECTOR_FINDS[kind] : 0);
  const kind = byWeight({
    perk: perks.length > 0 ? SECTOR_FINDS.perk : 0,
    bench: share("bench"),
    box: share("box"),
    stand: SECTOR_FINDS.stand,
    defense: defenses.length > 0 ? SECTOR_FINDS.defense : 0,
    chest: share("chest"),
  }, random());
  const perk = pickOne(perks, random);
  const defense = pickOne(defenses, random);

  switch (kind) {
    case "perk":
      return perk ? { kind, perk } : { kind: "stand" };

    case "defense":
      return defense ? { kind, defense } : { kind: "stand" };

    default:
      return { kind };
  }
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
 * @param stock What the player's runs can bring, everything when left out
 * @returns The finds, none when the sector has no room
 */
export function sectorFinds(seed: number, sector: TTile, room: TFindRoom, stock: TStock = FULL_STOCK): TSectorFind[] {
  const random = diceFor(seed, SECTOR_SALT, sector.x, sector.y);
  const middle = { x: sector.x * SECTOR, y: sector.y * SECTOR };
  const sideways = (sector.x + sector.y) % 2 === 0;
  const open = (node: TNode): boolean => ringOf(node) > NEAR_RINGS && insideWorld(node);
  const ends = [-1, 1].map(offset => (sideways ? { x: middle.x + offset, y: middle.y } : { x: middle.x, y: middle.y + offset })).filter(open);
  // Only the blocks around crossings that are built are ever laid out.
  const beside = (node: TNode): TBlock[] => (open(node) ? blocksAround(node) : []);
  const rolled = ends.map(end => ({ end, landmark: rollFind(random, stock) }));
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
  /** Where the boat out of town lies, or `null` in a town without one */
  readonly harbor: TNullable<THarbor>;
  readonly #catalog: TPropCatalog;
  readonly #stock: TStock;
  readonly #landmarks: TLandmarks;
  /** Each sector's finds, worked out the first time one of its crossings or lots is built */
  readonly #finds = new Map<string, readonly TSectorFind[]>();
  readonly #built = new Set<string>();
  readonly #blocks = new Set<string>();
  readonly #reached = new Set<string>();
  readonly #layouts = new Map<string, TBlockLayout>();
  /** What each crossing and lot has room for, worked out once: placing finds asks over and over */
  readonly #crossingRoom = new Map<string, number>();
  readonly #lotRoom = new Map<string, boolean>();
  readonly #room: TFindRoom = { crossing: node => this.#roomAt(node), lot: block => this.#hasRoom(block) };

  /**
   * Plans a town.
   *
   * @param seed The run's seed
   * @param catalog Every baked prop, by name
   * @param stock What the player's runs can bring, everything when left out
   * @param withHarbor Whether there's a boat to get away on
   */
  constructor(seed: number, catalog: TPropCatalog, stock: TStock = FULL_STOCK, withHarbor = false) {
    this.seed = seed;
    this.streets = new Streets(seed);
    this.harbor = withHarbor ? harborOf(seed, this.streets) : null;
    this.#catalog = catalog;
    this.#stock = stock;
    this.#landmarks = landmarksOf(seed, this.#room, stock);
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

    return [startFragment(this.seed, this.#catalog, this.#stock), ...this.reach(START_NODE)];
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
   * the crossing, and any sea by it. Out at sea there's only water.
   *
   * @param node The crossing
   * @returns The fragments to add, in order; none if it's built already or past the world's edge
   */
  build(node: TNode): TFragment[] {
    if (!insideWorld(node) || this.#built.has(keyOf(node))) {
      return [];
    }

    this.#built.add(keyOf(node));

    const { land } = this.streets;
    const waters = this.#watersBy(node);

    if (!land.holds(node)) {
      return waters;
    }

    const blocks = blocksAround(node).filter(block => land.holdsBlock(block) && !this.#blocks.has(keyOf(block))).map((block) => {
      const layout = this.layoutOf(block);
      const random = diceFor(this.seed, INSIDE_SALT, block.x, block.y);

      this.#blocks.add(keyOf(block));

      return this.#fragmentOf(layout, random);
    });

    const crossing = crossingFragment({
      seed: this.seed,
      node,
      streets: this.#streetsOf(node),
      district: this.streets.district(node),
      landmarks: this.landmarksAt(node),
      lotAt: cell => this.lotAt(cell),
      isSea: cell => this.#isSea(cell),
      growthOn: cell => meanGrowth(overgrowthOf(land, cell)),
      reserved: this.harbor?.parts.filter(part => keyOf(part.node) === keyOf(node)).map(({ tile }) => tile) ?? [],
    }, this.#catalog, this.#stock);
    const pier = this.harbor && keyOf(this.harbor.node) === keyOf(node) ? [pierFragment(this.harbor, this.#catalog)] : [];

    return [...[...blocks, crossing].map(fragment => this.#overgrown(fragment)), ...waters, ...pier];
  }

  /**
   * Builds the sea on the cells by a crossing, up to the next ones, if there's any.
   *
   * @param node The crossing
   * @returns Its fragment, or none
   */
  #watersBy(node: TNode): TFragment[] {
    const corner = nodeCell(node);
    const cells = PARCEL.map(([dx, dy]) => ({ x: corner.x + dx, y: corner.y + dy })).filter(cell => this.#isSea(cell));

    if (cells.length === 0) {
      return [];
    }

    return [watersFragment({ cells, isSea: cell => this.#isSea(cell), isDock: cell => this.streets.districtAt(cell) === "docks", isOpen: cell => this.#isKept(cell) }, this.#catalog, diceFor(this.seed, WATER_SALT, node.x, node.y))];
  }

  /**
   * Checks whether a cell is sea, with no pier over it.
   *
   * @param cell The cell
   * @returns Whether it is
   */
  #isSea(cell: TTile): boolean {
    return this.streets.use(cell).kind === "sea" && !(this.harbor && keyOf(this.harbor.pier) === keyOf(cell));
  }

  /**
   * Checks whether a cell is water around the boat out of town, or on its way to sea.
   *
   * @param cell The cell
   * @returns Whether it is
   */
  #isKept(cell: TTile): boolean {
    return this.harbor !== null && inWake(this.harbor, cell);
  }

  /**
   * Lets grass grow over a fragment's paved ground, by how green that part of town is.
   *
   * @param fragment The fragment
   * @returns The fragment, overgrown
   */
  #overgrown(fragment: TFragment): TFragment {
    return {
      ...fragment,
      ground: fragment.ground.map((laid) => {
        const grass = overgrowthOf(this.streets.land, laid.cell);

        return SOFT_PIECES.has(laid.piece) || laid.piece === PIECES.asphalt || meanGrowth(grass) === 0 ? laid : { ...laid, grass };
      }),
    };
  }

  /**
   * Gets what the seed puts at a crossing: the landmarks around the start, or out past them, its
   * sector's find if one stands there.
   *
   * @param node The crossing
   * @returns Its landmarks
   */
  landmarksAt(node: TNode): readonly TLandmark[] {
    const near = this.#landmarks.crossings.get(keyOf(node));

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
  findIn(block: TBlock): TNullable<TLandmark> {
    return this.#landmarks.lots.get(keyOf(block)) ?? this.finds(sectorOf(block)).find(({ place }) => place.kind === "lot" && keyOf(place.block) === keyOf(block))?.landmark ?? null;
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
      found = sectorFinds(this.seed, sector, this.#room, this.#stock);
      this.#finds.set(keyOf(sector), found);
    }

    return found;
  }

  /**
   * Counts how many things a crossing has room for against lots' walls.
   *
   * @param node The crossing
   * @returns How many, none out at sea
   */
  #roomAt(node: TNode): number {
    let room = this.#crossingRoom.get(keyOf(node));

    if (room === undefined) {
      room = this.streets.land.holds(node) ? roomFor(node, this.#streetsOf(node), cell => this.lotAt(cell)) : 0;
      this.#crossingRoom.set(keyOf(node), room);
    }

    return room;
  }

  /**
   * Checks whether a block is a lot with room for a find inside.
   *
   * @param block The block
   * @returns Whether it is
   */
  #hasRoom(block: TBlock): boolean {
    let room = this.#lotRoom.get(keyOf(block));

    if (room === undefined) {
      const layout = this.streets.land.holdsBlock(block) ? this.layoutOf(block) : null;

      room = layout?.kind === "lot" && findSpots(layout).length > 0;
      this.#lotRoom.set(keyOf(block), room);
    }

    return room;
  }

  /**
   * Gets what a block holds: the start's own lot, an open square, a wood, buildings, or a lot laid
   * out by the seed over its cells.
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
        ?? (this.#wooded(block) ? { kind: "wood", block, district, cells } : null)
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
        return lotFragment(layout, this.#catalog, random, this.findIn(layout.block), this.#stock);

      case "plaza":
        return plazaFragment(layout, this.#catalog, random, cell => this.lotAt(cell), this.#stock);

      case "buildings":
        return buildingsFragment(layout, this.#catalog, random);

      case "wood":
        return woodFragment(layout, this.#catalog, random);
    }
  }

  /**
   * Checks whether a block is left to trees, by its district's odds.
   *
   * @param block The block
   * @returns Whether it is
   */
  #wooded(block: TBlock): boolean {
    return blockRing(block) >= WOOD_RING && diceFor(this.seed, WOOD_SALT, block.x, block.y)() < DISTRICTS[this.streets.district(block)].wooded;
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
