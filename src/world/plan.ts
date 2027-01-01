import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TVehicleId } from "../content/vehicles";
import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TArena } from "./arena";
import type { TNeighbor } from "./car-room";
import type { TCourse } from "./course";
import type { TDistrict } from "./districts";
import type { THarbor } from "./harbor";
import type { TLandmark } from "./landmarks";
import type { TBlock, TNode, TStreets } from "./lattice";
import type { TBlockLayout, TLotLayout, TOpening } from "./lots";
import type { TRoadPaint } from "./road-paint";

import { isDefined } from "@eoussama/core";
import { DEFENSES } from "../content/defenses";
import { PACK_PERK, PERKS, TRAP_PERKS } from "../content/perks";
import { BARE_STOCK, drivesAny, fillIn, freshFirst, FULL_STOCK, inStock } from "../core/armory";
import { WHOLE_WORKS } from "../core/car-parts";
import { CELL_TILES } from "../core/grid";
import { propBase } from "../core/props";
import { pickOne, shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { boxesOverlap, distanceSquared } from "../core/vec";
import { SETTINGS } from "../settings";
import { arenaFinds, arenaMiddle, arenaNodes, arenasOf, AROUND, blockIn, findsDice, fitLot, inArena, standRing } from "./arena";
import { leaveAskew } from "./askew";
import { FragmentBuilder } from "./builder";
import { buildingsFragment } from "./buildings";
import { carsIn, groundOf, imageAbout, neighborOf } from "./car-room";
import { leaveSupplies } from "./car-supplies";
import { CAR_PROPS, CARS, waysOf } from "./cars";
import { courseOf, gridAhead, gridTiles, lanesAt, leavesWay, roadOf } from "./course";
import { byWeight, DISTRICTS } from "./districts";
import { meanGrowth, overgrowthOf } from "./greenery";
import { harborOf, inWake, pierFragment } from "./harbor";
import { isOpen } from "./landmarks";
import { areaCells, blocksAround, insideWorld, keyOf, nodeCell, nodesAround, ringOf } from "./lattice";
import { blockRing, findSpots, generatedLot, lotFragment, spacedSpots } from "./lots";
import { PIECES, SOFT_PIECES } from "./pieces";
import { plazaFragment } from "./plazas";
import { cellOf, paintOn } from "./road-paint";
import { crossingFragment, hasBay, roomFor } from "./roads";
import { START_LOTS, START_NODE, START_PERK, startFragment, startLot } from "./start";
import { leaveBadly } from "./stranded";
import { isStartBlock, Streets } from "./streets";
import { watersFragment } from "./waters";
import { woodFragment } from "./woods";
import { wearCars } from "./worn-cars";



/**
 * Tells dice for landmarks and blocks' insides apart from dice for anything else.
 */
const LANDMARK_SALT = 3;
const INSIDE_SALT = 4;
const BUILT_SALT = 5;
const SECTOR_SALT = 6;
const WATER_SALT = 8;
const WOOD_SALT = 9;
const STRANDED_SALT = 17;
const LOT_SUPPLY_SALT = 20;
const ROAD_SUPPLY_SALT = 21;
const GARAGE_SALT = 23;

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
const SECTOR_FINDS: Readonly<Record<Exclude<TLandmark["kind"], "garage" | "melee">, number>> = { perk: 0.3, bench: 0.22, box: 0.2, stand: 0.13, defense: 0.15, chest: 0.12 };

/**
 * A repair station.
 */
const GARAGE: TLandmark = { kind: "garage" };

/**
 * How often a repair station takes a find's place, of those by a street with room for its bay.
 */
const SECTOR_GARAGES = 0.3;

/**
 * The perk machines the seed places around the start; the start keeps the last one.
 */
const OUTER_PERKS: readonly TPerkId[] = ["quickHands", "toughSkin", "fleetFoot", "packMule", "lifeline"];

/**
 * The perks that change how the player fights, sold farther out than the start's: a few in the
 * rings around it, and every perk machine in the sectors beyond. The one that makes more of whoever comes along has just
 * the one machine, a couple of rings out.
 */
const FAR_PERKS: readonly TPerkId[] = (Object.keys(PERKS) as TPerkId[]).filter(perk => perk !== START_PERK && perk !== PACK_PERK && !OUTER_PERKS.includes(perk));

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
 * Puts landmarks down where there's room for them.
 */
interface TPlacer {
  /** Everything put down so far */
  readonly placed: TLandmarks;
  /**
   * Puts one down at the first of some crossings with a lot's wall to stand against, or inside a lot beside one of them, and says where, or `null` with no room or when it's locked
   */
  readonly place: (landmark: TLandmark, ...choices: readonly TNode[][]) => TNullable<TTile>;
}

/**
 * Starts putting landmarks down.
 *
 * @param room What crossings and lots have room for
 * @param stock What the players' runs can bring
 * @param takes Whether a lot may hold one
 * @param most How many a crossing holds at most
 * @param mostInside How many a lot does
 * @returns What puts them down
 */
function placerOf(room: TFindRoom, stock: TStock, takes: (block: TBlock) => boolean, most = 2, mostInside = 1): TPlacer {
  const left = new Map<string, number>();
  const byNode = new Map<string, TLandmark[]>();
  const byBlock = new Map<string, TLandmark[]>();
  const roomAt = (node: TNode): number => left.get(keyOf(node)) ?? Math.min(most, room.crossing(node));
  const heldIn = (block: TBlock): TLandmark[] => byBlock.get(keyOf(block)) ?? [];

  return {
    placed: { crossings: byNode, lots: byBlock },
    place: (landmark, ...choices) => {
      if (!isOpen(landmark, stock)) {
        return null;
      }

      const bay = landmark.kind === "garage";

      for (const nodes of choices) {
        // A bay takes up half the street, so no crossing has room for two.
        const node = nodes.find(found => roomAt(found) > 0 && (!bay || (room.bay(found) && !byNode.get(keyOf(found))?.some(({ kind }) => kind === landmark.kind))));

        if (node) {
          left.set(keyOf(node), roomAt(node) - 1);
          byNode.set(keyOf(node), [...byNode.get(keyOf(node)) ?? [], landmark]);

          return node;
        }

        // The box keeps to the streets: it starts on the first spot built, and a crossing's lots are built
        // before its streets. So does a repair station, as nothing drives into every lot.
        const block = landmark.kind === "box" || bay ? undefined : nodes.flatMap(blocksAround).find(found => takes(found) && heldIn(found).length < Math.min(mostInside, room.lot(found)));

        if (block) {
          byBlock.set(keyOf(block), [...heldIn(block), landmark]);

          return block;
        }
      }

      return null;
    },
  };
}

/**
 * Places what an arena holds, spread over its crossings and the lots that open onto it.
 *
 * @param seed The town's seed
 * @param arena The arena
 * @param room What crossings and lots have room for
 * @param stock What a match can hold
 * @returns What each crossing holds, and each lot, by their keys
 */
function arenaLandmarks(seed: number, arena: TArena, room: TFindRoom, stock: TStock): TLandmarks {
  const random = findsDice(seed);
  const nodes = shuffled(arenaNodes(arena), random);
  const { placed, place } = placerOf(room, stock, () => true, 2, 2);

  // Each starts looking a crossing on from the one before, so they lie spread out.
  arenaFinds(arena, stock, random).forEach((landmark, index) => {
    const from = index % nodes.length;

    place(landmark, [...nodes.slice(from), ...nodes.slice(0, from)]);
  });

  return placed;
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
 * the lots beside them, and where those are full too, a ring farther out. A repair station stands two rings out and
 * another past it, wherever there's a street with room left for its bay. What the player hasn't
 * unlocked isn't there; a perk of theirs takes a locked one's place near the start.
 *
 * @param seed The run's seed
 * @param room What crossings and lots have room for
 * @param stock What the player's runs can bring
 * @returns What each crossing holds, and each lot, by their keys
 */
function landmarksOf(seed: number, room: TFindRoom, stock: TStock): TLandmarks {
  const random = diceFor(seed, LANDMARK_SALT);
  // The four crossings straight out from the start are one barricade away.
  const near = shuffled(ringNodes(1).filter(node => node.x === 0 || node.y === 0), random);
  const corners = shuffled(ringNodes(1).filter(node => node.x !== 0 && node.y !== 0), random);
  const far = shuffled(ringNodes(2), random);
  const farther = shuffled(ringNodes(3), random);
  // What was just unlocked comes first, so its first run has it for sure.
  const others = freshFirst(stock, "perk", shuffled(openPerks(stock).filter(perk => !CRATE_PERKS.has(perk)), random));
  const [quickHands, toughSkin, fleetFoot, packMule, lifeline] = fillIn(stock, "perk", OUTER_PERKS, others);
  const farPerks = others.filter(perk => ![quickHands, toughSkin, fleetFoot, packMule, lifeline].includes(perk));
  // Lots farther out are the sectors' to fill.
  const { placed, place } = placerOf(room, stock, block => !isStartBlock(block) && blockRing(block) <= NEAR_RINGS);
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
  // Few streets have room for a car to pull up by a wall, and no lot does, so these come before all that fits in one.
  place(GARAGE, far, farther);
  place(GARAGE, farther);
  // Only those with someone who comes along have a use for this one, so it isn't among the rest to be drawn from, and
  // it has just the one place.
  machine(PACK_PERK, far, farther, corners, near);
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

  return placed;
}

/**
 * Finds the tile in a crossing's middle.
 *
 * @param node The crossing
 * @returns The tile
 */
function middleTile(node: TNode): TTile {
  const { x, y } = nodeCell(node);

  return { x: x * CELL_TILES + 2, y: y * CELL_TILES + 2 };
}

/**
 * What the seed puts near the start: at each crossing, and inside each lot, by their keys.
 */
interface TLandmarks {
  readonly crossings: ReadonlyMap<string, readonly TLandmark[]>;
  readonly lots: ReadonlyMap<string, readonly TLandmark[]>;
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
  /** How many things a crossing has room for against walls, and whether one can be a repair station with its bay */
  readonly crossing: (node: TNode) => number;
  readonly bay: (node: TNode) => boolean;
  /** How many finds a block has room for inside, none if it isn't a lot */
  readonly lot: (block: TBlock) => number;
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
  // On dice of their own, so unlocking repair stations moves nothing else.
  const garages = diceFor(seed, GARAGE_SALT, sector.x, sector.y);
  const fitting = (end: TNode, landmark: TLandmark): TLandmark => (isOpen(GARAGE, stock) && garages() < SECTOR_GARAGES && room.bay(end) ? GARAGE : landmark);
  const finds: TSectorFind[] = rolled.filter(({ end }) => room.crossing(end) > 0).map(({ end, landmark }) => ({ landmark: fitting(end, landmark), place: { kind: "crossing", node: end } }));
  // A lot is free for a find while no other find stands in it or at one of its corners.
  const free = (block: TBlock): boolean => !finds.some(({ place }) => (place.kind === "lot" ? keyOf(place.block) === keyOf(block) : blocksAround(place.node).some(found => keyOf(found) === keyOf(block))));

  for (const { end, landmark } of rolled.filter(({ end }) => room.crossing(end) === 0)) {
    // A lot beside the crossing or beside the middle. A lot belongs to the sector its top left
    // crossing lies in, so no two sectors share one.
    const block = [...beside(end), ...beside(middle)].find(found => keyOf(sectorOf(found)) === keyOf(sector) && free(found) && room.lot(found) > 0);

    if (block) {
      finds.push({ landmark, place: { kind: "lot", block } });
    }
  }

  return finds;
}

/**
 * A seeded town that grows: which crossings and blocks are built, which crossings the player has
 * reached, and the fragments each step adds. The same seed always builds the same town, in whatever
 * order its doors are opened or the camera shows it. With an arena it's a match's: the arena and the town around
 * it, where nothing past the arena is of any use. Raced through, it starts from where the race does, with cars lined up.
 */
export class TownPlan {
  readonly seed: number;
  readonly streets: Streets;
  /** Where the boat out of town lies, or `null` in a town without one */
  readonly harbor: TNullable<THarbor>;
  /** The part of town a match is played in, or `null` for a run's town */
  readonly arena: TNullable<TArena>;
  /** The way a race is run through town, or `null` when there's none */
  readonly course: TNullable<TCourse>;
  /** The make of car everyone races in */
  readonly #racer: TNullable<TVehicleId>;
  /** The road a race is run down, in tiles */
  readonly #road: readonly TTileRect[];
  /** What's painted on it */
  readonly #paint: readonly TRoadPaint[];
  readonly #catalog: TPropCatalog;
  readonly #stock: TStock;
  readonly #landmarks: TLandmarks;
  /** Each sector's finds, worked out the first time one of its crossings or lots is built */
  readonly #finds = new Map<string, readonly TSectorFind[]>();
  readonly #built = new Set<string>();
  readonly #blocks = new Map<string, TNeighbor>();
  readonly #reached = new Set<string>();
  readonly #layouts = new Map<string, TBlockLayout>();
  /** What each crossing and lot has room for, worked out once: placing finds asks over and over */
  readonly #crossingRoom = new Map<string, number>();
  readonly #lotRoom = new Map<string, number>();
  readonly #room: TFindRoom = { crossing: node => this.#roomAt(node), bay: node => this.#hasBay(node), lot: block => this.#roomIn(block) };

  /**
   * Plans a town.
   *
   * @param seed The run's seed
   * @param catalog Every baked prop, by name
   * @param stock What the player's runs can bring, everything when left out
   * @param withHarbor Whether there's a boat to get away on
   * @param arena The part of town a match is played in, or `null` for a run
   * @param racer The make of car a race is run in, or `null` for no race
   */
  constructor(seed: number, catalog: TPropCatalog, stock: TStock = FULL_STOCK, withHarbor = false, arena: TNullable<TArena> = null, racer: TNullable<TVehicleId> = null) {
    this.seed = seed;
    this.arena = arena;
    this.#racer = racer;
    this.course = racer && courseOf(seed, new Streets(seed));
    this.#road = this.course ? roadOf(this.course) : [];
    this.#paint = this.course ? paintOn(this.course) : [];
    this.streets = new Streets(seed, arena, this.course);
    this.harbor = withHarbor ? harborOf(seed, this.streets) : null;
    this.#catalog = catalog;
    this.#stock = stock;
    this.#landmarks = arena ? arenaLandmarks(seed, arena, this.#room, stock) : landmarksOf(seed, this.#room, stock);
  }

  /**
   * Starts the town: the start, then everything around it, or a match's whole arena and what's around that. A race has a
   * start of its own.
   *
   * @returns The fragments, in order
   */
  start(): TFragment[] {
    if (this.arena) {
      const player = new FragmentBuilder(this.#catalog).player(middleTile(arenaMiddle(this.arena))).build();

      return [player, ...[...arenaNodes(this.arena), ...arenaNodes(this.arena, 1)].flatMap(node => this.build(node))];
    }

    if (this.course) {
      const [first = START_NODE] = this.course.nodes;

      return [new FragmentBuilder(this.#catalog).player(gridAhead(this.course)).build(), ...this.reach(first)];
    }

    return [this.#begin(), ...this.reach(START_NODE)];
  }

  /**
   * Builds the town's own start, with its four lots.
   *
   * @returns It
   */
  #begin(): TFragment {
    this.#built.add(keyOf(START_NODE));

    const start = startFragment(this.seed, this.#catalog, this.#stock);
    const stands = neighborOf(start, this.#catalog);

    for (const lot of START_LOTS) {
      this.#blocks.set(keyOf(lot.block), stands);
    }

    return start;
  }

  /**
   * How many things the seed puts at crossings and inside lots near the start, or in a match's arena.
   *
   * @returns How many
   */
  get landmarks(): number {
    return [...this.#landmarks.crossings.values(), ...this.#landmarks.lots.values()].flat().length;
  }

  /**
   * Lists where players may come into a match: two tiles on every street cell of its arena, whether or not
   * anything stands there.
   *
   * @returns The tiles, none outside a match
   */
  get spots(): TTile[] {
    return (this.arena ? arenaNodes(this.arena) : []).flatMap(node => areaCells(node, this.#streetsOf(node))).flatMap(({ cell }) => [2, 3].map(offset => ({ x: cell.x * CELL_TILES + offset, y: cell.y * CELL_TILES + offset })));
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
   * the crossing, and any sea by it. Out at sea there's only water, and past an arena only as much town as
   * can be seen from it.
   *
   * @param node The crossing
   * @returns The fragments to add, in order; none if it's built already or past the world's edge
   */
  build(node: TNode): TFragment[] {
    if (!insideWorld(node) || this.#built.has(keyOf(node)) || (this.arena && !inArena(this.arena, node, AROUND))) {
      return [];
    }

    // A race may come by the town's own start, which is all one piece: no one starts there then.
    if (ringOf(node) <= 1 && !this.#built.has(keyOf(START_NODE))) {
      return [this.#opened(this.#raced({ ...this.#begin(), player: null })), ...this.build(node)];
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

      const built = this.#supplied(this.#parked(this.#fragmentOf(layout, random), []), layout.district, LOT_SUPPLY_SALT, block);

      this.#blocks.set(keyOf(block), neighborOf(built, this.#catalog));

      return built;
    });

    const reserved = this.#reservedAt(node);
    const { ring, stock } = this.#wallsAt(node, ringOf(node), !this.arena || inArena(this.arena, node));
    const { fragment, kept } = crossingFragment({
      seed: this.seed,
      node,
      streets: this.#streetsOf(node),
      district: this.streets.district(node),
      landmarks: this.landmarksAt(node),
      lotAt: cell => this.lotAt(cell),
      isSea: cell => this.#isSea(cell),
      growthOn: cell => meanGrowth(overgrowthOf(land, cell)),
      reserved,
      ring,
      sealed: this.arena !== null,
    }, this.#catalog, stock);
    const pier = this.harbor && keyOf(this.harbor.node) === keyOf(node) ? [pierFragment(this.harbor, this.#catalog)] : [];

    // A match's streets are kept as they are, the same for everyone from wherever they come.
    const around = [...new Set(blocksAround(node).map(block => this.#blocks.get(keyOf(block)))), ...waters.map(water => neighborOf(water, this.#catalog))].filter(isDefined);
    const grid = this.#isGrid(node);
    const raced = this.#raced(fragment);
    const left = this.arena || grid ? raced : leaveBadly(raced, this.#catalog, diceFor(this.seed, STRANDED_SALT, node.x, node.y), { kept, around });
    const parked = this.#opened(this.#parked(left, reserved));
    const crossing = grid ? this.#linedUp(parked) : this.#supplied(parked, this.streets.district(node), ROAD_SUPPLY_SALT, node, kept);

    return [...blocks, crossing, ...waters, ...pier];
  }

  /**
   * Clears a race's road of whatever would stop a car dead that it can neither send flying nor break, such as couches
   * and pipes, and paints the way on it.
   *
   * @param built The piece of town
   * @returns It, so
   */
  #raced(built: TFragment): TFragment {
    const cells = new Set(built.ground.map(({ cell }) => keyOf(cell)));

    return this.#road.length === 0
      ? built
      : {
          ...built,
          paint: this.#paint.filter(paint => cells.has(cellOf(paint))),
          props: built.props.filter(({ name, image }) => {
            const spec = this.#catalog.get(name);
            const base = spec?.solid && !CAR_PROPS.has(name) && !Object.hasOwn(SETTINGS.carry.things, name) ? propBase(spec, image) : null;

            return !base || !this.#road.some(ground => boxesOverlap(ground, base));
          }),
        };
  }

  /**
   * Has the cars left on a race's road that there's no getting past at speed gone from it. The rest stay, to go around.
   *
   * @param built The piece of town
   * @returns It, so
   */
  #opened(built: TFragment): TFragment {
    if (this.#road.length === 0) {
      return built;
    }

    const cars = carsIn(built, this.#catalog);
    const kept: TTileRect[] = [];

    return {
      ...built,
      props: built.props.filter((prop) => {
        const car = cars.get(prop);
        const grounds = car ? groundOf(car) : [];

        if (grounds.length > 0 && !leavesWay(this.#road, [...kept, ...grounds])) {
          return false;
        }

        kept.push(...grounds);

        return true;
      }),
    };
  }

  /**
   * Checks whether a race starts from a crossing.
   *
   * @param node The crossing
   * @returns Whether one does
   */
  #isGrid(node: TNode): boolean {
    const first = this.course?.nodes[0];

    return first !== undefined && keyOf(first) === keyOf(node);
  }

  /**
   * Lines up the cars a race is run in, whole and with full tanks, pointing the way it goes.
   *
   * @param built The crossing it starts from
   * @returns It, with the cars on it
   */
  #linedUp(built: TFragment): TFragment {
    const { course } = this;
    const model = CARS.across.find(({ make }) => make === this.#racer)?.model;
    const ahead = course?.way === "east" ? 1 : -1;
    const car = model && waysOf(model).find(({ faces }) => Math.cos(faces) * ahead > 0.999);
    const spec = car && this.#catalog.get(car.prop);

    if (!course || !spec) {
      return built;
    }

    return { ...built, props: [...built.props, ...lanesAt(course, 0).spots.map(spot => ({ name: spec.name, image: imageAbout(spec, spot), worn: 1, works: WHOLE_WORKS }))] };
  }

  /**
   * Lets greenery into a piece of town, and has its cars stand a little askew, each as worn as it's been left.
   *
   * @param built The piece of town
   * @param reserved Tiles no car stands on
   * @returns It, so
   */
  #parked(built: TFragment, reserved: readonly TTile[]): TFragment {
    return wearCars(leaveAskew(this.#overgrown(built), this.#catalog, this.seed, reserved), this.seed);
  }

  /**
   * Leaves gas and engines in a piece of town for its cars, in a town where anyone can drive one.
   *
   * @param built The piece of town
   * @param district What part of town it's in
   * @param salt What tells its dice from any others
   * @param at Where it is among others of its kind
   * @param kept Tiles to leave clear, by their keys
   * @returns It, so
   */
  #supplied(built: TFragment, district: TDistrict, salt: number, at: TTile, kept?: ReadonlySet<string>): TFragment {
    return drivesAny(this.#stock) ? leaveSupplies(built, this.#catalog, district, diceFor(this.seed, salt, at.x, at.y), kept) : built;
  }

  /**
   * Lists the tiles by a crossing where nothing is put down: where a match's players come from, where a race starts, and
   * under the boat's parts.
   *
   * @param node The crossing
   * @returns The tiles
   */
  #reservedAt(node: TNode): TTile[] {
    if (this.arena && keyOf(arenaMiddle(this.arena)) === keyOf(node)) {
      const start = middleTile(node);

      return [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => ({ x: start.x + dx, y: start.y + dy })));
    }

    if (this.course && this.#isGrid(node)) {
      return gridTiles(this.course);
    }

    return this.harbor?.parts.filter(part => keyOf(part.node) === keyOf(node)).map(({ tile }) => tile) ?? [];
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

    if (near || this.arena || ringOf(node) <= NEAR_RINGS) {
      return near ?? [];
    }

    return this.finds(sectorOf(node)).filter(({ place }) => place.kind === "crossing" && keyOf(place.node) === keyOf(node)).map(({ landmark }) => landmark);
  }

  /**
   * Gets what the seed puts inside a lot.
   *
   * @param block The lot's block
   * @returns The finds, none in most
   */
  findsIn(block: TBlock): readonly TLandmark[] {
    const near = this.#landmarks.lots.get(keyOf(block));

    if (near || this.arena) {
      return near ?? [];
    }

    return this.finds(sectorOf(block)).filter(({ place }) => place.kind === "lot" && keyOf(place.block) === keyOf(block)).map(({ landmark }) => landmark);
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
   * Checks whether a crossing has room for a repair station and its bay.
   *
   * @param node The crossing
   * @returns Whether it does
   */
  #hasBay(node: TNode): boolean {
    return hasBay(node, this.#streetsOf(node), cell => this.lotAt(cell));
  }

  /**
   * Counts how many finds a block has room for inside.
   *
   * @param block The block
   * @returns How many, none for anything but a lot
   */
  #roomIn(block: TBlock): number {
    let room = this.#lotRoom.get(keyOf(block));

    if (room === undefined) {
      const layout = this.streets.land.holdsBlock(block) ? this.layoutOf(block) : null;

      room = layout?.kind === "lot" && this.#opensUp(layout) ? spacedSpots(findSpots(layout)).length : 0;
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
        ?? this.#fitted(generatedLot(this.seed, block, cells, district, cell => this.streets.groundAt(cell)));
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
    const { ring, stock } = this.#wallsAt(layout.block, blockRing(layout.block), this.#opensUp(layout));

    switch (layout.kind) {
      case "lot":
        return lotFragment(layout, this.#catalog, random, this.findsIn(layout.block), stock, ring);

      case "plaza":
        return plazaFragment(layout, this.#catalog, random, cell => this.lotAt(cell), stock, ring);

      case "buildings":
        return buildingsFragment(layout, this.#catalog, random);

      case "wood":
        return woodFragment(layout, this.#catalog, random);
    }
  }

  /**
   * Says what the walls somewhere can hold: in a match, all kinds of things all over the arena, and nothing past
   * it.
   *
   * @param at The crossing or block
   * @param ring How far out from the start it lies
   * @param played Whether players can get to it in a match
   * @returns How far out it counts as, and what it can hold
   */
  #wallsAt(at: TTile, ring: number, played: boolean): { readonly ring: number; readonly stock: TStock } {
    if (!this.arena) {
      return { ring, stock: this.#stock };
    }

    return played ? { ring: standRing(this.seed, at), stock: this.#stock } : { ring: 0, stock: BARE_STOCK };
  }

  /**
   * Checks whether an opening of a lot faces the arena's own ground.
   *
   * @param cells The lot's cells
   * @param opening The opening
   * @returns Whether it does
   */
  #facesArena(cells: readonly TTile[], opening: TOpening): boolean {
    const covered = new Set(cells.map(keyOf));
    const area = this.arena && this.streets.groundAt(nodeCell(arenaMiddle(this.arena)))?.area;

    return [-1, 1].map(dy => ({ x: Math.floor(opening.from / CELL_TILES), y: Math.floor((opening.row + dy) / CELL_TILES) })).some(cell => !covered.has(keyOf(cell)) && this.streets.groundAt(cell)?.area === area);
  }

  /**
   * Checks whether players can walk into a block in a match.
   *
   * @param layout What it holds
   * @returns Whether they can, always outside a match
   */
  #opensUp(layout: TBlockLayout): boolean {
    if (!this.arena) {
      return true;
    }

    return layout.kind === "lot" ? layout.gaps.some(gap => this.#facesArena(layout.cells, gap)) : blockIn(this.arena, layout.block) === "in";
  }

  /**
   * Fits a lot to the arena it's in or beside, if any.
   *
   * @param lot The lot, as the town has it
   * @returns The lot
   */
  #fitted(lot: TLotLayout): TLotLayout {
    const where = this.arena ? blockIn(this.arena, lot.block) : "out";

    return where === "out" ? lot : fitLot(lot, where, opening => this.#facesArena(lot.cells, opening));
  }

  /**
   * Checks whether a block has to keep its lot: every other one in an arena and all those along its top, which
   * would be bare without rooms to fight in and walls to hang things on.
   *
   * @param block The block
   * @returns Whether it does
   */
  #keepsLot(block: TBlock): boolean {
    if (!this.arena) {
      return false;
    }

    const { from, to } = this.arena;

    return blockIn(this.arena, block) === "in" ? (block.x + block.y) % 2 !== 0 : block.y === from.y - 1 && block.x >= from.x - 1 && block.x <= to.x;
  }

  /**
   * Checks whether a block is left to trees, by its district's odds.
   *
   * @param block The block
   * @returns Whether it is
   */
  #wooded(block: TBlock): boolean {
    return !this.#keepsLot(block) && blockRing(block) >= WOOD_RING && diceFor(this.seed, WOOD_SALT, block.x, block.y)() < DISTRICTS[this.streets.district(block)].wooded;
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
    return !this.#keepsLot(block) && cells.every(cell => cell.y === cells[0]?.y) && diceFor(this.seed, BUILT_SALT, block.x, block.y)() < DISTRICTS[this.streets.district(block)].built;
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

/**
 * Plans the town a match is played in, around the part of it with the most to find, or all of it in a town with no
 * room for an arena.
 *
 * @param seed The town's seed
 * @param catalog Every baked prop, by name
 * @param stock What a match can hold
 * @param players How many play
 * @param place The kind of place to look for, or `null` for any
 * @returns The plan
 */
export function matchPlan(seed: number, catalog: TPropCatalog, stock: TStock, players: number, place: TNullable<TDistrict>): TownPlan {
  let best: TNullable<TownPlan> = null;

  for (const arena of arenasOf(seed, new Streets(seed), players, place)) {
    const plan = new TownPlan(seed, catalog, stock, false, arena);

    best = best && best.landmarks >= plan.landmarks ? best : plan;

    // None can have more than all there is to find.
    if (best.landmarks >= arenaFinds(arena, stock, findsDice(seed)).length) {
      break;
    }
  }

  return best ?? new TownPlan(seed, catalog, stock);
}
