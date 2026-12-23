import type { TBarrelId } from "../content/barrels";
import type { TFire } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";
import type { TInside } from "./districts";
import type { TLotLayout } from "./lots";

import { footprintTiles } from "../core/props";
import { pickOne } from "../core/random";
import { burntCar, carFire, fireTiles, heapFire, smokeTile } from "./burning";
import { byWeight, DISTRICTS, treeFor } from "./districts";
import { keyOf } from "./lattice";
import { PIECES } from "./pieces";



/**
 * The ground of a lot, by what it's used for.
 */
export const INSIDE_GROUND: Readonly<Record<TInside, number>> = {
  storage: PIECES.lot,
  camp: PIECES.dirt,
  junk: PIECES.dirt,
  carPark: PIECES.asphalt,
  garden: PIECES.grass,
  freight: PIECES.lot,
  bare: PIECES.lot,
};

/**
 * Things left about a lot, by what it's used for: small enough to go anywhere, and heaped in its
 * corners.
 */
const HEAPS: Readonly<Record<TInside, readonly string[]>> = {
  storage: ["barrel-plain", "pallet", "pallet", "wheels", "cinder-block", "pallet-broken"],
  camp: ["trash-bags", "trash-bag", "pallet-broken", "barrel-plain", "trash-bags", "blood-1"],
  junk: ["wheels", "wheel", "wheels", "cinder-block", "trash-bag", "pallet-broken", "barrel-plain"],
  carPark: ["cone", "trash-bag", "wheel", "cone-short"],
  garden: ["bush-a", "bush-b", "bush-berries", "flowers", "flowers", "plant", "grass-a", "grass-b"],
  freight: ["pallet", "pallet", "barrel-plain", "cinder-block", "wheels"],
  bare: ["trash-bag", "cinder-block", "blood-2", "pallet-broken"],
};

/**
 * Cars parked or left in a lot, facing up or down the screen, and lying across it.
 */
const CARS = { down: ["car-pickup-0", "car-sports-0", "car-truck-0"], across: ["car-pickup-1", "car-sports-1", "car-truck-1"] } as const;

/**
 * Containers standing in a freight yard.
 */
const FREIGHT = ["container-blue-0", "container-ochre-0", "container-red-0", "container-green-0"] as const;

/**
 * How wide a parking bay is and how deep, in tiles, and how likely a car stands in it.
 */
const BAY = { width: 3, depth: 3, taken: 0.6 } as const;

/**
 * How many tiles of open ground a lot has for each thing of a kind left in it.
 */
const TILES_PER = { heap: 5, tree: 13, flora: 4, freight: 22, wreck: 26, couch: 20 } as const;

/**
 * How many spots are tried for each thing before it's left out.
 */
const TRIES = 7;

/**
 * How many rows above a wall its containers hide, which a barrel that bursts keeps out of, so it's
 * always in sight.
 */
const HIDDEN_ROWS = 3;

/**
 * How likely a lot that isn't a garden holds a barrel that bursts, then a second one, and so on.
 */
const BARRELS = [0.7, 0.45, 0.25] as const;

/**
 * A lot's open ground, as it fills up.
 */
export interface TYard {
  readonly lot: TLotLayout;
  /** The ground tiles inside its walls */
  readonly tiles: readonly TTile[];
  /** Tiles nothing may stand on: before its openings, round its spawns and before its find */
  readonly kept: ReadonlySet<string>;
  /** Where zombies start, and the ground inside each opening they make for */
  readonly ways: readonly TTile[];
}

/**
 * Puts things down inside a lot, never where they'd shut any of its zombies in.
 */
class Dresser {
  readonly #builder: FragmentBuilder;
  readonly #random: TRandom;
  readonly #yard: TYard;
  readonly #ground: ReadonlySet<string>;
  /** Tiles something solid stands on */
  readonly #solid = new Set<string>();
  /** Tiles anything lies or stands on */
  readonly #used = new Set<string>();
  /** The rows tall things stand on, by column, which hide what's right behind them */
  readonly #tall: TTile[] = [];

  /**
   * Starts on an empty lot.
   *
   * @param builder The lot's fragment
   * @param yard Its open ground
   * @param random The lot's dice
   */
  constructor(builder: FragmentBuilder, yard: TYard, random: TRandom) {
    this.#builder = builder;
    this.#yard = yard;
    this.#random = random;
    this.#ground = new Set(yard.tiles.map(keyOf));
  }

  /**
   * Checks whether a tile inside the lot is still empty.
   *
   * @param tile The tile
   * @returns Whether it is
   */
  empty(tile: TTile): boolean {
    const key = keyOf(tile);

    return this.#ground.has(key) && !this.#yard.kept.has(key) && !this.#used.has(key);
  }

  /**
   * Checks whether a tile lies against the lot's wall.
   *
   * @param tile The tile
   * @returns Whether it does
   */
  againstWall(tile: TTile): boolean {
    return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => !this.#ground.has(keyOf({ x: tile.x + dx, y: tile.y + dy })));
  }

  /**
   * Puts something down by its base's top left corner, if all the ground under it is empty and
   * every one of the lot's zombies can still get out.
   *
   * @param name The prop
   * @param left Where its base's left edge goes
   * @param top Where its base's top edge goes
   * @param tall Whether it hides what's behind it
   * @returns Whether it was put down
   */
  put(name: string, left: number, top: number, tall = false): boolean {
    const { width, depth } = this.#builder.baseOf(name);
    const tiles = footprintTiles({ left, top, right: left + width, bottom: top + depth });

    if (!tiles.every(tile => this.empty(tile)) || !this.#leavesWay(tiles)) {
      return false;
    }

    this.#builder.placeBase(name, left, top);
    tiles.forEach((tile) => {
      this.#used.add(keyOf(tile));
      this.#solid.add(keyOf(tile));
    });

    if (tall) {
      this.#tall.push(...tiles);
    }

    return true;
  }

  /**
   * Puts something down in the middle of a tile.
   *
   * @param name The prop
   * @param tile The tile
   * @returns Whether it was put down
   */
  putOn(name: string, tile: TTile): boolean {
    const { width, depth } = this.#builder.baseOf(name);

    return this.put(name, tile.x + (1 - width) / 2, tile.y + (1 - depth) / 2);
  }

  /**
   * Tries to put down a number of things, each on spots picked by the dice.
   *
   * @param count How many
   * @param spots Where they may go
   * @param put Puts one down on a spot
   */
  scatter(count: number, spots: readonly TTile[], put: (spot: TTile) => boolean): void {
    for (let thing = 0; thing < count; thing++) {
      for (let attempt = 0; attempt < TRIES; attempt++) {
        const spot = pickOne(spots, this.#random);

        if (!spot || put(spot)) {
          break;
        }
      }
    }
  }

  /**
   * Puts down a wreck by its base's top left corner, on fire if there's room round it that no one has
   * to cross, else as it stood.
   *
   * @param car The car
   * @param left Where its base's left edge goes
   * @param top Where its base's top edge goes
   * @returns Whether it was put down
   */
  burningCar(car: string, left: number, top: number): boolean {
    const burnt = burntCar(car);
    const fire = burnt === null ? undefined : this.#fireFrom(side => carFire(this.#builder, burnt, left, top, side));

    if (burnt === null || !fire) {
      return this.put(car, left, top, true);
    }

    return this.put(burnt, left, top, true) && this.#light(fire);
  }

  /**
   * Sets a heap burning on a tile, if there's room round it that no one has to cross.
   *
   * @param tile The tile
   * @returns Whether it was
   */
  burningHeap(tile: TTile): boolean {
    const fire = this.empty(tile) ? this.#fireFrom(side => heapFire(tile, side)) : undefined;

    if (!fire) {
      return false;
    }

    this.#builder.placeOn("pallet-burnt", tile);

    return this.#light(fire);
  }

  /**
   * Finds a way for a fire to burn: its flames in sight, on empty ground no one has to cross, and its
   * smoke hanging where nothing is kept clear.
   *
   * @param burn Gets the fire with its smoke to one side
   * @returns The fire, or `undefined` if there's no room for it
   */
  #fireFrom(burn: (side: -1 | 1) => TFire): TFire | undefined {
    return ([-1, 1] as const).map(burn).find((fire) => {
      const reached = fireTiles(fire).filter(tile => this.#ground.has(keyOf(tile)));

      return this.inSight({ x: Math.floor(fire.x), y: Math.floor(fire.y) }) && reached.every(tile => this.empty(tile)) && !this.#yard.kept.has(keyOf(smokeTile(fire))) && this.#leavesWay(reached);
    });
  }

  /**
   * Lights a fire, and keeps everything else out of it.
   *
   * @param fire The fire
   * @returns That it burns
   */
  #light(fire: TFire): true {
    this.#builder.fire(fire);

    for (const tile of fireTiles(fire)) {
      this.#used.add(keyOf(tile));
      this.#solid.add(keyOf(tile));
    }

    return true;
  }

  /**
   * Checks whether what's on a tile would be in sight: nothing tall stands right below
   * it, nor the lot's own bottom wall.
   *
   * @param tile The tile
   * @returns Whether it would
   */
  inSight(tile: TTile): boolean {
    return Array.from({ length: HIDDEN_ROWS }, (_, index) => ({ x: tile.x, y: tile.y + index + 1 }))
      .every(below => this.#ground.has(keyOf(below)) && !this.#tall.some(({ x, y }) => Math.abs(x - below.x) <= 1 && y === below.y));
  }

  /**
   * Stands a barrel that bursts on a tile, if it's empty and in sight there.
   *
   * @param tile The tile
   * @param kind What's in it
   * @returns Whether it was
   */
  barrel(tile: TTile, kind: TBarrelId): boolean {
    if (!this.empty(tile) || !this.inSight(tile) || !this.#leavesWay([tile])) {
      return false;
    }

    this.#builder.barrel(tile, kind);
    this.#used.add(keyOf(tile));
    this.#solid.add(keyOf(tile));

    return true;
  }

  /**
   * Checks whether, with more tiles taken, every spawn still reaches every opening.
   *
   * @param taken The tiles
   * @returns Whether they do
   */
  #leavesWay(taken: readonly TTile[]): boolean {
    const [first] = this.#yard.ways;

    if (!first) {
      return true;
    }

    const shut = new Set([...this.#solid, ...taken.map(keyOf)]);
    const reached = new Map([[keyOf(first), first]]);

    for (const { x, y } of reached.values()) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = { x: x + dx, y: y + dy };
        const key = keyOf(next);

        if (this.#ground.has(key) && !shut.has(key) && !reached.has(key)) {
          reached.set(key, next);
        }
      }
    }

    return this.#yard.ways.every(way => reached.has(keyOf(way)));
  }
}

/**
 * Parks cars in painted bays along a lot's top and bottom walls, wherever a row of bays fits.
 *
 * @param dresser What puts things down
 * @param builder The lot's fragment
 * @param yard The lot's open ground
 * @param random The lot's dice
 */
function layBays(dresser: Dresser, builder: FragmentBuilder, yard: TYard, random: TRandom): void {
  const rows = [...new Set(yard.tiles.map(({ y }) => y))];
  const columns = [...new Set(yard.tiles.map(({ x }) => x))].sort((a, b) => a - b);
  const ground = new Set(yard.tiles.map(keyOf));

  for (const y of rows) {
    const fits = (x: number): boolean => Array.from({ length: BAY.width * BAY.depth }, (_, index) => ({ x: x + (index % BAY.width), y: y + Math.floor(index / BAY.width) })).every(tile => dresser.empty(tile));
    // Bays back onto a wall: the lot's top one, or its bottom one.
    const backed = (x: number): boolean => !ground.has(keyOf({ x, y: y - 1 })) || !ground.has(keyOf({ x, y: y + BAY.depth }));

    for (let index = 0; index < columns.length;) {
      const x = columns[index]!;

      if (!fits(x) || !backed(x)) {
        index++;
        continue;
      }

      for (const line of [x, x + BAY.width]) {
        const { width } = builder.baseOf("bay-line");

        builder.placeBase("bay-line", line - width / 2, y + 0.2);
      }

      if (random() < BAY.taken) {
        const car = pickOne(CARS.down, random) ?? CARS.down[0];
        const { width, depth } = builder.baseOf(car);

        dresser.put(car, x + (BAY.width - width) / 2, y + (BAY.depth - depth) / 2, true);
      }

      index += BAY.width;
    }
  }
}

/**
 * Dresses a lot for what it's used for: a garden's trees along its hedges, beds of flowers, and a
 * fountain where there's room; cars in their bays; freight stacked in the open; wrecks and heaps of
 * tires; a camp's couches and rubbish; and heaps in the corners. Whatever stands there, its zombies
 * can always get out.
 *
 * @param builder The lot's fragment
 * @param inside What the lot is used for
 * @param yard Its open ground
 * @param random The lot's dice
 */
export function dressLot(builder: FragmentBuilder, inside: TInside, yard: TYard, random: TRandom): void {
  const dresser = new Dresser(builder, yard, random);
  const { tiles } = yard;
  const style = DISTRICTS[yard.lot.district];
  const many = (tilesPer: number): number => Math.round((tiles.length / tilesPer) * (0.7 + random() * 0.6));
  const edges = tiles.filter(tile => dresser.againstWall(tile));
  const middle = tiles.filter(tile => !dresser.againstWall(tile));
  const heap = (spot: TTile): boolean => dresser.putOn(pickOne(HEAPS[inside], random) ?? "trash-bag", spot);
  const big = (names: readonly string[]) => (spot: TTile): boolean => dresser.put(pickOne(names, random) ?? names[0]!, spot.x + 0.1, spot.y + 0.1, true);

  switch (inside) {
    case "garden":
      // Only a yard has the middle for a fountain.
      dresser.scatter(yard.lot.cells.length > 2 ? 1 : 0, middle, spot => dresser.put("fountain", spot.x, spot.y));
      dresser.scatter(many(TILES_PER.tree), edges, spot => dresser.putOn(treeFor(style, random), spot));
      dresser.scatter(random() < 0.6 ? 1 : 0, tiles, spot => dresser.put("park-bench", spot.x + 0.2, spot.y + 0.4));
      dresser.scatter(many(TILES_PER.flora), tiles, heap);
      break;

    case "carPark":
      layBays(dresser, builder, yard, random);
      dresser.scatter(many(TILES_PER.heap * 3), edges, heap);
      break;

    case "freight":
      dresser.scatter(many(TILES_PER.freight), middle, big(FREIGHT));
      dresser.scatter(many(TILES_PER.heap), tiles, heap);
      break;

    case "junk":
      dresser.scatter(many(TILES_PER.wreck), tiles, (spot) => {
        const car = pickOne([...CARS.across, ...CARS.down], random) ?? CARS.across[0];
        const [left, top] = [spot.x + 0.1, spot.y + 0.1];

        return random() < style.burning ? dresser.burningCar(car, left, top) : dresser.put(car, left, top, true);
      });
      dresser.scatter(random() < 0.5 ? 1 : 0, tiles, spot => dresser.put("pipes-1", spot.x + 0.2, spot.y + 0.3));
      dresser.scatter(many(TILES_PER.heap), edges, heap);
      break;

    case "camp":
      // Someone kept warm here.
      dresser.scatter(random() < style.burning * 2 ? 1 : 0, middle, spot => dresser.burningHeap(spot));
      dresser.scatter(many(TILES_PER.couch), tiles, spot => dresser.put(random() < 0.6 ? "couch-0" : "couch-1", spot.x + 0.1, spot.y + 0.1));
      dresser.scatter(many(TILES_PER.heap), tiles, heap);
      break;

    case "storage":
      dresser.scatter(many(TILES_PER.heap) + 1, edges, heap);
      break;

    case "bare":
      dresser.scatter(many(TILES_PER.heap * 2), edges, heap);
      break;
  }

  for (const chance of inside === "garden" ? [] : BARRELS) {
    const kind = byWeight(style.barrels, random());

    dresser.scatter(random() < chance ? 1 : 0, tiles, spot => dresser.barrel(spot, kind));
  }
}
