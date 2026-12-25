import type { TPerkId } from "../content/perks";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TStock } from "../core/armory";
import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TWall } from "./builder";
import type { TBlock } from "./lattice";
import type { TLotLayout, TOpening } from "./lots";

import { drivesAny, fillIn, FULL_STOCK, inStock } from "../core/armory";
import { CELL_TILES } from "../core/grid";
import { t } from "../core/words";
import { FragmentBuilder } from "./builder";
import { approachesTo, ROAD_NAMES, windowsIn } from "./gates";
import { barricadesOf, blockCells, keyOf, nodeCell } from "./lattice";
import { buildLot, openLot, wallsOf } from "./lots";
import { PIECES } from "./pieces";
import { STAND_BLADES, standGuns } from "./stands";



/**
 * The start's crossing, the lattice's origin.
 */
export const START_NODE: TTile = { x: 0, y: 0 };

/**
 * Where the start's own tiles begin in the world: it was laid out with its crossing 3 cells in and
 * 2 down, and its tiles are counted from there.
 */
const ORIGIN: TTile = { x: (nodeCell({ x: 0, y: 0 }).x - 3) * CELL_TILES, y: (nodeCell({ x: 0, y: 0 }).y - 2) * CELL_TILES };

/**
 * Moves a tile of the start's own into the world's.
 *
 * @param x The start's column
 * @param y The start's row
 * @returns The world's tile
 */
function at(x: number, y: number): TTile {
  return { x: ORIGIN.x + x, y: ORIGIN.y + y };
}

/**
 * Moves an opening of the start's own into the world's tiles.
 *
 * @param row Its row
 * @param from Its first column
 * @param to Its last column
 * @returns The opening
 */
function opening(row: number, from: number, to: number): TOpening {
  return { row: ORIGIN.y + row, from: ORIGIN.x + from, to: ORIGIN.x + to };
}

/**
 * One of the start's lots, as it was first laid out by hand.
 *
 * @param block The block
 * @param name What its door's prompt calls it
 * @param wall Its containers, by their color
 * @param door Its door
 * @param windows Its windows
 * @param spawn Its spawn, in the start's own tiles
 * @param taken Columns of its bottom wall stands hang on, in the start's own tiles
 * @returns The lot
 */
function handLaid(block: TBlock, name: string, wall: TWall, door: TOpening, windows: readonly TOpening[], spawn: TTile, taken: readonly number[]): TLotLayout {
  const cells = blockCells(block);

  return { kind: "lot", block, district: "downtown", name, cost: 750, cells, walls: wallsOf(cells), wall, fenced: false, doors: [door], gaps: [], windows, spawns: [at(spawn.x, spawn.y)], taken: taken.map(x => ORIGIN.x + x) };
}

/**
 * The four lots around the start: zombies wait inside until a door opens them up, and windows let
 * them out onto the start's roads.
 */
export const START_LOTS: readonly TLotLayout[] = [
  handLaid({ x: -1, y: -1 }, t("the northwest lot"), "green", opening(6, 11, 12), [opening(11, 14, 15), opening(11, 8, 9)], { x: 11, y: 9 }, [10, 17]),
  handLaid({ x: 0, y: -1 }, t("the northeast lot"), "red", opening(6, 29, 30), [opening(11, 26, 27), opening(11, 32, 33)], { x: 30, y: 9 }, [24, 31, 35]),
  handLaid({ x: -1, y: 0 }, t("the southwest lot"), "red", opening(23, 11, 12), [opening(18, 14, 15), opening(18, 8, 9)], { x: 11, y: 20 }, [9]),
  handLaid({ x: 0, y: 0 }, t("the southeast lot"), "green", opening(23, 29, 30), [opening(18, 26, 27), opening(18, 32, 33)], { x: 30, y: 20 }, []),
];

/**
 * Finds one of the start's lots.
 *
 * @param block The block
 * @returns The lot, or `undefined` for a block outside the start
 */
export function startLot(block: TBlock): TLotLayout | undefined {
  return START_LOTS.find(lot => lot.block.x === block.x && lot.block.y === block.y);
}

/**
 * The perk the start's own machine sells.
 */
export const START_PERK: TPerkId = "heavyHitter";

/**
 * The gun stands on the start's lots' outer walls, besides the pistol's, which show once the road
 * in front of them is laid.
 */
const START_GUNS: readonly (TTile & { readonly gun: TGunId })[] = [{ gun: "smg", x: 31, y: 11 }, { gun: "shotgun", x: 10, y: 11 }, { gun: "rifle", x: 35, y: 11 }];

/**
 * The melee stands around the start.
 */
const START_BLADES: readonly (TTile & { readonly blade: TMeleeId })[] = [{ blade: "bat", x: 9, y: 6 }, { blade: "axe", x: 32, y: 6 }, { blade: "spear", x: 9, y: 23 }];

/**
 * Builds the start: the crossing where the player begins, its four arms up to their barricades,
 * and the four lots around them with their windows, doors, spawns and stands. Stands on the lots'
 * outer walls wait for the roads in front of them. A stand whose weapon is still locked shows
 * another the player unlocked, or isn't there. The seed gives some of its barricades boarded windows.
 *
 * @param seed The run's seed
 * @param catalog Every baked prop, by name
 * @param stock What the player's runs can bring, everything when left out
 * @returns The fragment
 */
export function startFragment(seed: number, catalog: TPropCatalog, stock: TStock = FULL_STOCK): TFragment {
  const builder = new FragmentBuilder(catalog);
  const crossing = nodeCell({ x: 0, y: 0 });
  const barricades = barricadesOf(START_NODE).map(barricade => ({ ...barricade, windows: windowsIn(seed, START_NODE, barricade) }));
  // Where zombies come through a barricade's window, nothing stands in their way.
  const kept = new Set(approachesTo(barricades.flatMap(({ windows }) => windows)).map(keyOf));

  builder
    .ground(crossing, PIECES.crossing)
    .ground({ x: crossing.x, y: crossing.y - 1 }, PIECES.nsCracked)
    .ground({ x: crossing.x, y: crossing.y + 1 }, PIECES.ns)
    .ground({ x: crossing.x - 1, y: crossing.y }, PIECES.ewCracked)
    .ground({ x: crossing.x + 1, y: crossing.y }, PIECES.ewCracked2);

  for (const lot of START_LOTS) {
    for (const cell of lot.cells) {
      builder.ground(cell, PIECES.lot);
    }

    buildLot(builder, lot);
  }

  for (const [name, x, y] of [["cone", 13, 13], ["cone", 13, 16], ["cone", 28, 13], ["cone", 28, 16], ["wheels", 10, 9], ["barrel-plain", 28, 9]] as const) {
    if (!kept.has(keyOf(at(x, y)))) {
      builder.placeOn(name, at(x, y));
    }
  }

  if (!kept.has(keyOf(at(23, 22)))) {
    builder.barrel(at(23, 22), "hydrant");
  }

  for (const [name, x, y] of [["trash-bags", 22, 9], ["trash-bag", 15, 14], ["blood-1", 20, 14]] as const) {
    builder.placeOn(name, at(x, y));
  }

  builder.player(at(20, 14));

  for (const lot of START_LOTS) {
    openLot(builder, lot);
  }

  // Barricades across its four roads, where the lattice puts every crossing's.
  for (const { way, span, leadsTo, windows } of barricades) {
    builder.door(ROAD_NAMES[way], 500, span, [START_NODE, leadsTo], windows);
  }

  if (inStock(stock, "perk", START_PERK)) {
    builder.perk(START_PERK, at(12, 19));
  }

  // A can of gas, for a car nearby that has run out.
  if (drivesAny(stock) && !kept.has(keyOf(at(18, 20)))) {
    builder.barrel(at(18, 20), "gas");
  }

  builder
    .barrel(at(16, 15), "explosive")
    .barrel(at(25, 13), "sticky")
    .gun("pistol", at(17, 11));

  if (inStock(stock, "station", "bench")) {
    builder.station({ kind: "bench" }, at(24, 11));
  }

  // Grenades in the lower right lot, across from Heavy Hitter's machine in the lower left, or sensor
  // bombs while they're all the player has.
  const [explosive] = fillIn(stock, "explosive", ["grenade"], ["mine"]);

  if (explosive) {
    builder.explosive(explosive, at(30, 18));
  }

  fillIn(stock, "gun", START_GUNS.map(({ gun }) => gun), standGuns(stock)).forEach((gun, index) => {
    const place = START_GUNS[index];

    if (gun && place) {
      builder.gun(gun, at(place.x, place.y));
    }
  });

  fillIn(stock, "melee", START_BLADES.map(({ blade }) => blade), STAND_BLADES).forEach((blade, index) => {
    const place = START_BLADES[index];

    if (blade && place) {
      builder.melee(blade, at(place.x, place.y));
    }
  });

  return builder.build();
}
