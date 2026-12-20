import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TWallColor } from "./builder";
import type { TBlock } from "./lattice";
import type { TLotLayout, TOpening } from "./lots";

import { CELL_TILES } from "../core/grid";
import { FragmentBuilder } from "./builder";
import { barricadesOf, blockCells, nodeCell } from "./lattice";
import { buildLot, openLot, wallsOf } from "./lots";
import { PIECES } from "./pieces";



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
 * @param color Its containers' color
 * @param door Its door
 * @param windows Its windows
 * @param spawn Its spawn, in the start's own tiles
 * @param taken Columns of its bottom wall stands hang on, in the start's own tiles
 * @returns The lot
 */
function handLaid(block: TBlock, name: string, color: TWallColor, door: TOpening, windows: readonly TOpening[], spawn: TTile, taken: readonly number[]): TLotLayout {
  const cells = blockCells(block);

  return { kind: "lot", block, district: "downtown", name, cost: 750, cells, walls: wallsOf(cells), color, fenced: false, doors: [door], gaps: [], windows, spawns: [at(spawn.x, spawn.y)], taken: taken.map(x => ORIGIN.x + x) };
}

/**
 * The four lots around the start: zombies wait inside until a door opens them up, and windows let
 * them out onto the start's roads.
 */
export const START_LOTS: readonly TLotLayout[] = [
  handLaid({ x: -1, y: -1 }, "the northwest lot", "green", opening(6, 11, 12), [opening(11, 14, 15), opening(11, 8, 9)], { x: 11, y: 9 }, [10, 17]),
  handLaid({ x: 0, y: -1 }, "the northeast lot", "red", opening(6, 29, 30), [opening(11, 26, 27), opening(11, 32, 33)], { x: 30, y: 9 }, [24, 31, 35]),
  handLaid({ x: -1, y: 0 }, "the southwest lot", "red", opening(23, 11, 12), [opening(18, 14, 15), opening(18, 8, 9)], { x: 11, y: 20 }, [9]),
  handLaid({ x: 0, y: 0 }, "the southeast lot", "green", opening(23, 29, 30), [opening(18, 26, 27), opening(18, 32, 33)], { x: 30, y: 20 }, []),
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
 * Builds the start: the crossing where the player begins, its four arms up to their barricades,
 * and the four lots around them with their windows, doors, spawns and stands. Stands on the lots'
 * outer walls wait for the roads in front of them.
 *
 * @param catalog Every baked prop, by name
 * @returns The fragment
 */
export function startFragment(catalog: TPropCatalog): TFragment {
  const builder = new FragmentBuilder(catalog);
  const crossing = nodeCell({ x: 0, y: 0 });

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

  for (const [name, x, y] of [["cone", 13, 13], ["cone", 13, 16], ["cone", 28, 13], ["cone", 28, 16], ["wheels", 10, 9], ["barrel", 28, 9], ["hydrant", 23, 22]] as const) {
    builder.placeOn(name, at(x, y));
  }

  for (const [name, x, y] of [["trash-bags", 22, 9], ["trash-bag", 15, 14], ["blood-1", 20, 14]] as const) {
    builder.placeOn(name, at(x, y));
  }

  builder.player(at(20, 14));

  for (const lot of START_LOTS) {
    openLot(builder, lot);
  }

  // Barricades across its four roads, where the lattice puts every crossing's.
  for (const barricade of barricadesOf(START_NODE)) {
    builder.door(`the ${barricade.way} road`, 500, barricade.span, [START_NODE, barricade.leadsTo]);
  }

  builder
    .perk("heavyHitter", at(12, 19))
    .barrel(at(16, 15))
    .barrel(at(25, 13))
    .gun("pistol", at(17, 11))
    .station({ kind: "bench" }, at(24, 11))
    .melee("bat", at(9, 6))
    .melee("axe", at(32, 6))
    // Stands on the lots' outer walls, which show once the road in front of them is laid.
    .gun("smg", at(31, 11))
    .gun("shotgun", at(10, 11))
    .gun("rifle", at(35, 11))
    .melee("spear", at(9, 23))
    // Grenades in the lower right lot, across from Heavy Hitter's machine in the lower left.
    .explosive("grenade", at(30, 18));

  return builder.build();
}
