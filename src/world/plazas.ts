import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TPlazaKind } from "./districts";
import type { TLotLayout, TPlazaLayout } from "./lots";

import { CELL_TILES } from "../core/grid";
import { pickOne } from "../core/random";
import { FragmentBuilder } from "./builder";
import { fireTiles, heapFire, smokeTile } from "./burning";
import { byWeight, DISTRICTS, treeFor } from "./districts";
import { keyOf } from "./lattice";
import { beforeOpenings, blockRing, cellsBox, coveredBy, tilesOf } from "./lots";
import { PIECES } from "./pieces";
import { hangStand } from "./stands";



/**
 * What each kind of square is dressed with: its ground, the loose things left on it and how many
 * for each cell, and whether barrels that burst stand there, out in the open.
 */
const DRESSING: Readonly<Record<TPlazaKind, { readonly ground: number; readonly loose: readonly string[]; readonly perCell: number; readonly barrels: boolean }>> = {
  parking: { ground: PIECES.asphalt, loose: ["cone", "cone", "trash-bag", "blood-1"], perCell: 1, barrels: false },
  square: { ground: PIECES.lot, loose: ["trash-bags", "trash-bag", "cone", "blood-1", "wheels"], perCell: 3, barrels: true },
  depot: { ground: PIECES.asphalt, loose: ["barrier-striped-0", "barrier-plastic-0", "barrier-plastic-1", "cone", "cone-short", "pipes-1", "cinder-block", "pallet"], perCell: 4, barrels: false },
  camp: { ground: PIECES.lot, loose: ["couch-0", "couch-1", "trash-bags", "trash-bags", "pallet", "pallet-broken", "blood-0", "blood-1", "blood-2", "wheels"], perCell: 4, barrels: true },
  yard: { ground: PIECES.asphalt, loose: ["pallet", "pallet-broken", "wheel", "wheels", "cinder-block", "pipes-1"], perCell: 2, barrels: false },
  park: { ground: PIECES.grass, loose: ["bush-a", "bush-b", "bush-berries", "flowers", "flowers", "plant", "grass-a", "grass-b", "stump", "log", "trash-bag"], perCell: 4, barrels: false },
};

/**
 * How many trees a park plants on each of its cells, how many spots it tries for each, how far
 * apart they stand, in tiles, and how likely each corner has a lamp post and each edge of a cell a
 * hedge.
 */
const PARK = { treesPerCell: 2, triesPerTree: 4, treeSpacing: 3, lamp: 0.75, hedge: 0.6 } as const;

/**
 * Tells whether a tile is clear of edges and of everything placed so far, and marks tiles used.
 */
interface TRoom {
  readonly clear: (x: number, y: number) => boolean;
  readonly keep: (x: number, y: number) => void;
}

/**
 * Lists the tiles round a spot.
 *
 * @param x The spot's column
 * @param y Its row
 * @param across How far either side to reach
 * @param down How far above and below to reach
 * @returns The tiles, the spot's own among them
 */
function around(x: number, y: number, across: number, down: number): TTile[] {
  return Array.from({ length: (across * 2 + 1) * (down * 2 + 1) }, (_, index) => ({ x: x - across + (index % (across * 2 + 1)), y: y - down + Math.floor(index / (across * 2 + 1)) }));
}

/**
 * Marks the tiles round a spot used.
 *
 * @param room What's clear
 * @param x The spot's column
 * @param y Its row
 * @param across How far either side to mark
 * @param down How far above and below to mark
 */
function keepAround(room: TRoom, x: number, y: number, across: number, down: number): void {
  for (const tile of around(x, y, across, down)) {
    room.keep(tile.x, tile.y);
  }
}

/**
 * Lays out a park: a fountain in its middle with benches before it, lamp posts at its corners, hedges
 * along its edges, and trees spread apart, in leaf or bare by the district. Everything stays clear
 * of its edges and of what's kept, like the rest of a square.
 *
 * @param builder The square's builder
 * @param plaza The square
 * @param random The square's dice
 * @param room What's clear
 */
function layPark(builder: FragmentBuilder, plaza: TPlazaLayout, random: TRandom, room: TRoom): void {
  const { left, top, right, bottom } = cellsBox(plaza.cells);
  const middle = { x: Math.floor((left + right) / 2), y: Math.floor((top + bottom) / 2) };
  const roomy = (x: number, y: number, across: number, down: number): boolean => around(x, y, across, down).every(tile => room.clear(tile.x, tile.y));
  const trees: { x: number; y: number }[] = [];

  // The fountain, with a bench either side before it.
  if (roomy(middle.x, middle.y, 2, 1)) {
    builder.placeBase("fountain", middle.x - 1.5, middle.y - 0.6);
    keepAround(room, middle.x, middle.y, 2, 1);
    trees.push(middle);

    for (const x of [middle.x - 4, middle.x + 3]) {
      if (room.clear(x, middle.y + 1) && room.clear(x + 1, middle.y + 1)) {
        builder.placeBase("park-bench", x + 0.25, middle.y + 1.2);
        keepAround(room, x, middle.y + 1, 1, 0);
      }
    }
  }

  // Lamp posts at its corners.
  for (const corner of [{ x: left + 1, y: top + 1 }, { x: right - 2, y: top + 1 }, { x: left + 1, y: bottom - 2 }, { x: right - 2, y: bottom - 2 }]) {
    if (random() < PARK.lamp && room.clear(corner.x, corner.y)) {
      builder.placeOn("street-light-0", corner);
      keepAround(room, corner.x, corner.y, 1, 1);
    }
  }

  // Hedges along its long edges, a short way in.
  for (const cell of plaza.cells) {
    for (const y of [top + 1, bottom - 2].filter(row => row >= cell.y * CELL_TILES && row < (cell.y + 1) * CELL_TILES)) {
      const x = cell.x * CELL_TILES + 2;

      if (random() < PARK.hedge && [0, 1, 2].every(dx => room.clear(x + dx, y))) {
        builder.placeBase("hedge-long", x, y + 0.15);
        [0, 1, 2].forEach(dx => keepAround(room, x + dx, y, 0, 1));
      }
    }
  }

  // Trees, spread apart.
  const spots = tilesOf(plaza.cells).filter(({ x, y }) => room.clear(x, y));

  const wanted = trees.length + plaza.cells.length * PARK.treesPerCell;

  for (let tries = plaza.cells.length * PARK.treesPerCell * PARK.triesPerTree; tries > 0 && trees.length < wanted; tries--) {
    const spot = pickOne(spots, random);

    if (spot && room.clear(spot.x, spot.y) && trees.every(tree => Math.hypot(tree.x - spot.x, tree.y - spot.y) >= PARK.treeSpacing)) {
      builder.placeOn(treeFor(DISTRICTS[plaza.district], random), spot);
      keepAround(room, spot.x, spot.y, 1, 1);
      trees.push(spot);
    }
  }
}

/**
 * Cars parked across a square, and containers set down in a yard.
 */
const CARS = ["car-pickup-1", "car-sports-1", "car-truck-1", "car-pickup-armored-1", "car-truck-armored-1"] as const;
const CONTAINERS = ["container-green-0", "container-red-0"] as const;
const FREIGHT = ["container-blue-0", "container-blue-0", "container-ochre-0", "container-red-0"] as const;

/**
 * Loose things wider than a tile, which need the tiles either side clear too.
 */
const WIDE: ReadonlySet<string> = new Set(["couch-0", "pipes-1", "barrier-striped-0", "log"]);

/**
 * How likely a cell of a parking square has a car, a yard's container a weapon stand, a yard a
 * water tower, or a crane at the docks, in place of its first container, and a square lamp posts at its corners.
 */
const CHANCES = { car: 0.75, stand: 0.35, tower: 0.6, lamps: 0.8 } as const;

/**
 * Builds an open square: its ground, and what it's used for by its district, cars parked in rows,
 * containers set down with a stand against one, or clutter, all kept a tile off its edges so the
 * roads round it stay joined, and clear of the lots' openings beside it.
 *
 * @param plaza The square
 * @param catalog Every baked prop, by name
 * @param random The square's dice
 * @param lotAt Gets the lot on a cell, if any
 * @param stock What the player's runs can bring
 * @returns The fragment
 */
export function plazaFragment(plaza: TPlazaLayout, catalog: TPropCatalog, random: TRandom, lotAt: (cell: TTile) => TLotLayout | null, stock: TStock): TFragment {
  const builder = new FragmentBuilder(catalog);
  const kind = pickOne(DISTRICTS[plaza.district].plazas, random) ?? "square";
  const dressing = DRESSING[kind];
  const covered = coveredBy(plaza.cells);
  // Off its edges by a tile, and clear in front of the lots' openings beside it.
  const kept = new Set(plaza.cells.flatMap(cell => [-1, 1].flatMap(dy => lotAt({ x: cell.x, y: cell.y + dy }) ?? [])).flatMap(lot => [...beforeOpenings(lot)]));
  const free = (x: number, y: number): boolean => covered(x, y) && !kept.has(keyOf({ x, y }));
  const clear = (x: number, y: number): boolean => free(x, y) && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => covered(x + dx, y + dy)));
  // The middle of a cell, where a car or a container fits with a way round it.
  const roomy = (corner: TTile): boolean => [1, 2, 3, 4].every(dx => [1, 2, 3].every(dy => free(corner.x + dx, corner.y + dy)));
  const keep = (x: number, y: number): void => {
    kept.add(keyOf({ x, y }));
  };

  for (const cell of plaza.cells) {
    builder.ground(cell, dressing.ground);
  }

  const docks = plaza.district === "docks";
  const tower = kind === "yard" && random() < CHANCES.tower;

  for (const [index, cell] of plaza.cells.entries()) {
    const corner = { x: cell.x * CELL_TILES, y: cell.y * CELL_TILES };

    // The yard's landmark, standing over everything else.
    if (tower && index === 0 && roomy(corner)) {
      builder.placeOn(docks ? "crane" : "water-tower", { x: corner.x + 2, y: corner.y + 3 });
      [0, 1, 2, 3, 4, 5].forEach(dx => [1, 2, 3, 4].forEach(dy => keep(corner.x + dx, corner.y + dy)));
      continue;
    }

    // Lamp posts light a square's corners.
    if (kind === "square" && random() < CHANCES.lamps && clear(corner.x + 1, corner.y + 1)) {
      builder.placeOn("street-light-0", { x: corner.x + 1, y: corner.y + 1 });
      [0, 1, 2].forEach(dx => [0, 1, 2].forEach(dy => keep(corner.x + dx, corner.y + dy)));
    }

    if (kind === "parking" && random() < CHANCES.car) {
      // Across the cell's middle rows, with room to walk above and below.
      if (roomy(corner)) {
        builder.placeBase(pickOne(CARS, random) ?? "car-pickup-1", corner.x + 0.7 + random() * 0.4, corner.y + 2.4);
        [0, 1, 2, 3, 4, 5].forEach(dx => [1, 2, 3].forEach(dy => keep(corner.x + dx, corner.y + dy)));
      }
    }

    if (kind === "yard") {
      if (roomy(corner)) {
        builder.placeBase(pickOne(docks ? FREIGHT : CONTAINERS, random) ?? "container-green-0", corner.x + 0.85, corner.y + 2 - 0.1);
        [0, 1, 2, 3, 4, 5].forEach(dx => [1, 2, 3].forEach(dy => keep(corner.x + dx, corner.y + dy)));

        // A stand against its middle, facing the way in.
        if (random() < CHANCES.stand) {
          hangStand(builder, { x: corner.x + 3, y: corner.y + 2 }, blockRing(plaza.block), random, stock);
          [2, 3, 4].forEach(x => keep(corner.x + x, corner.y + 4));
        }
      }
    }
  }

  if (kind === "park") {
    layPark(builder, plaza, random, { clear, keep });
  }

  const spots = tilesOf(plaza.cells).filter(({ x, y }) => clear(x, y));

  for (let count = Math.round(plaza.cells.length * dressing.perCell * (0.5 + random() * 0.5)); count > 0; count--) {
    const tile = pickOne(spots, random);
    const name = pickOne(dressing.loose, random);
    const reach = WIDE.has(name ?? "") ? [-1, 0, 1] : [0];

    if (tile && name && reach.every(dx => clear(tile.x + dx, tile.y))) {
      builder.placeOn(name, tile);
      reach.forEach(dx => [-1, 0, 1].forEach(dy => keep(tile.x + dx, tile.y + dy)));
    }
  }

  // A camp's fire, still burning, with nothing near it and in plain sight of whoever comes.
  if (kind === "camp" && random() < DISTRICTS[plaza.district].burning * 2) {
    const fires = spots.flatMap(tile => ([-1, 1] as const).map(side => ({ tile, fire: heapFire(tile, side) })));
    const camp = pickOne(fires.filter(({ tile, fire }) => [...fireTiles(fire), smokeTile(fire), { x: tile.x, y: tile.y + 2 }].every(({ x, y }) => clear(x, y))), random);

    if (camp) {
      builder.placeOn("pallet-burnt", camp.tile);
      builder.fire(camp.fire);
      fireTiles(camp.fire).forEach(({ x, y }) => keep(x, y));
    }
  }

  if (dressing.barrels && random() < 0.7) {
    const tile = pickOne(spots.filter(({ x, y }) => clear(x, y)), random);

    if (tile) {
      builder.barrel(tile, byWeight(DISTRICTS[plaza.district].barrels, random()));
    }
  }

  return builder.build();
}
