import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TWay } from "./lattice";

import { CELL_TILES } from "../core/grid";
import { FragmentBuilder } from "./builder";
import { WAYS } from "./lattice";
import { tilesOf } from "./lots";
import { PIECES } from "./pieces";



/**
 * A stretch of sea to build: its cells, which of its neighbors are sea too, and which are docks.
 */
export interface TWaters {
  readonly cells: readonly TTile[];
  readonly isSea: (cell: TTile) => boolean;
  /** Whether a cell on land is dockland, where boats moor */
  readonly isDock: (cell: TTile) => boolean;
  /** Whether a cell is kept open, for the boat out of town: nothing floats there */
  readonly isOpen: (cell: TTile) => boolean;
}

/**
 * How likely a cell of sea along a quay in dockland has a trawler moored there, or else a rowboat,
 * or a jetty run out from it, and a cell farther out a buoy, a boat going down, or one adrift.
 */
const CHANCES = { trawler: 0.45, rowboat: 0.5, jetty: 0.35, buoy: 0.07, wreck: 0.08, adrift: 0.03 } as const;

/**
 * How likely a boat moored at a quay has been left to sink there.
 */
const SINKING = 0.3;

/**
 * How far off the quay's wall a boat lies, in tiles.
 */
const BERTH = 1.5;

/**
 * Builds a stretch of sea: water no one can walk into, though shots cross it, lapping at the quays
 * where it meets the land; and along the docks, boats at their moorings and jetties with a barrier
 * across, or left to sink. Every shore is a quay with a wall, so the town's edge is plain to see.
 *
 * @param waters The stretch
 * @param catalog Every baked prop, by name
 * @param random The stretch's dice
 * @returns The fragment
 */
export function watersFragment(waters: TWaters, catalog: TPropCatalog, random: TRandom): TFragment {
  const { cells, isSea, isDock, isOpen } = waters;
  const builder = new FragmentBuilder(catalog);
  const beside = (cell: TTile, way: TWay): TTile => ({ x: cell.x + WAYS[way].x, y: cell.y + WAYS[way].y });
  // The cells something already floats on, so boats never lie across one another.
  const taken = new Set<TTile>();

  builder.shut(tilesOf(cells));

  for (const cell of cells) {
    const shores = (Object.keys(WAYS) as TWay[]).filter(way => !isSea(beside(cell, way)));

    builder.ground(cell, PIECES.sea, { shores });
  }

  for (const cell of cells) {
    const left = cell.x * CELL_TILES;
    const top = cell.y * CELL_TILES;
    const right = cells.find(found => found.x === cell.x + 1 && found.y === cell.y);
    const shores = (Object.keys(WAYS) as TWay[]).filter(way => !isSea(beside(cell, way)));
    const quay = shores.find(way => isDock(beside(cell, way)));

    if (taken.has(cell) || isOpen(cell)) {
      continue;
    }

    if (quay === "north" && random() < CHANCES.jetty) {
      const { width } = builder.baseOf("jetty");
      const from = left + 1 + Math.floor(random() * 3);

      // Barriers across its foot: no one gets onto it.
      builder.placeBase("jetty", from + (2 - width) / 2, top + 0.1);
      builder.placeBase("barrier-low-0", from - 0.08, top + 0.05);
      builder.placeBase("barrier-low-0", from + 0.92, top + 0.05);
    }
    else if (quay) {
      moor(builder, quay, { left, top }, right !== undefined && !shores.includes("east"), random).forEach(() => right && taken.add(right));
    }
    else if (shores.length === 0) {
      const roll = random();

      if (roll < CHANCES.buoy + CHANCES.adrift) {
        builder.placeBase(roll < CHANCES.buoy ? "buoy" : "rowboat", left + 1 + random() * 2, top + 1.5 + random() * 3);
      }
      else if (right && isSea(beside(right, "east")) && roll < CHANCES.buoy + CHANCES.adrift + CHANCES.wreck) {
        builder.placeBase(random() < 0.6 ? "trawler-sunk" : "rowboat-sunk", left + 1 + random() * 4, top + 1.5 + random() * 2.5);
        taken.add(right);
      }
    }
  }

  return builder.build();
}

/**
 * Moors a boat along a quay, now and then one left to sink there: a trawler where there's sea enough
 * on the right for it, or a rowboat.
 *
 * @param builder The fragment
 * @param quay Which side of the cell the quay is on
 * @param corner The cell's top left corner, in tiles
 * @param corner.left Its left edge
 * @param corner.top Its top edge
 * @param roomy Whether the cell to the right is open sea of the same stretch
 * @param random The stretch's dice
 * @returns What takes up the cell to the right too, if anything
 */
function moor(builder: FragmentBuilder, quay: TWay, corner: { readonly left: number; readonly top: number }, roomy: boolean, random: TRandom): string[] {
  const kind = roomy && random() < CHANCES.trawler ? "trawler" : random() < CHANCES.rowboat ? "rowboat" : null;

  if (!kind) {
    return [];
  }

  const name = random() < SINKING ? `${kind}-sunk` : kind;
  const { width, depth } = builder.baseOf(name);
  const slack = (kind === "trawler" ? CELL_TILES * 2 : CELL_TILES) - width - 1;
  const across = quay === "west" ? 0.7 : quay === "east" ? CELL_TILES - width - 0.5 : 0.5 + random() * slack;
  const down = quay === "north" ? BERTH + (kind === "trawler" ? 0.5 : 0) : quay === "south" ? CELL_TILES - depth - 0.7 : 1.5 + random() * (CELL_TILES - depth - 2.5);

  builder.placeBase(name, corner.left + across, corner.top + down);

  return kind === "trawler" ? [name] : [];
}
