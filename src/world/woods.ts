import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog } from "../core/props";
import type { TRandom } from "../core/random";
import type { TWoodLayout } from "./lots";

import { pickOne } from "../core/random";
import { FragmentBuilder } from "./builder";
import { DISTRICTS, treeFor } from "./districts";
import { keyOf } from "./lattice";
import { tilesOf, wallsOf, wallTiles } from "./lots";
import { PIECES } from "./pieces";



/**
 * How far below a wood's top hedge its trees start, in tiles, so their crowns barely reach over the
 * street behind and hide no one there.
 */
const FIRST_ROW = 3;

/**
 * How far apart its trees stand, in tiles, and how likely each spot is left open.
 */
const TREES = { across: 1.7, down: 1.15, missing: 0.12 } as const;

/**
 * What grows under the trees and before them, and how many tiles there are to each.
 */
const UNDERGROWTH = { plants: ["bush-a", "bush-b", "bush-berries", "flowers", "flowers", "plant", "grass-a", "grass-b", "stump", "log"], tilesPer: 3 } as const;

/**
 * Builds a wood: grass under trees standing close together, with a clipped hedge all round it, so
 * it's plain to see no one gets in. Shots fly over the hedge and between the trees.
 *
 * @param wood The block
 * @param catalog Every baked prop, by name
 * @param random The block's dice
 * @returns The fragment
 */
export function woodFragment(wood: TWoodLayout, catalog: TPropCatalog, random: TRandom): TFragment {
  const builder = new FragmentBuilder(catalog);
  const style = DISTRICTS[wood.district];
  const walls = wallsOf(wood.cells);
  const hedged = wallTiles(walls);
  const inside = tilesOf(wood.cells).filter(tile => !hedged.has(keyOf(tile)));
  const open = new Set(inside.map(keyOf));

  for (const cell of wood.cells) {
    builder.ground(cell, PIECES.grass);
  }

  for (const run of walls.down) {
    builder.verticalWall(run.line, run.from, run.to, "hedge");
  }

  for (const run of walls.along) {
    builder.horizontalWall(run.line, run.from, run.to, new Set(), "hedge");
  }

  builder.shut(inside);

  // Trees in rows, each nudged off its row's line, and every other row half a step along.
  const top = Math.min(...inside.map(({ y }) => y));
  const bottom = Math.max(...inside.map(({ y }) => y));
  const left = Math.min(...inside.map(({ x }) => x));
  const right = Math.max(...inside.map(({ x }) => x));
  const shaded = (tile: TTile): boolean => open.has(keyOf(tile)) && Array.from({ length: FIRST_ROW - 1 }, (_, index) => index + 1).every(up => open.has(keyOf({ x: tile.x, y: tile.y - up })));

  for (let row = 0; top + FIRST_ROW - 1 + row * TREES.down <= bottom + 0.4; row++) {
    for (let x = left + (row % 2) * (TREES.across / 2); x <= right; x += TREES.across) {
      const spot = { x: x + random() * 0.5, y: Math.min(top + FIRST_ROW - 1 + row * TREES.down + (random() - 0.5) * 0.4, bottom) };

      if (random() >= TREES.missing && shaded({ x: Math.floor(spot.x + 0.5), y: Math.floor(spot.y + 0.5) })) {
        builder.placeOn(treeFor(style, random), spot);
      }
    }
  }

  for (let count = Math.round(inside.length / UNDERGROWTH.tilesPer); count > 0; count--) {
    const tile = pickOne(inside, random);

    // Clear of the hedge down either side, which a log would lie across.
    if (tile && open.has(keyOf({ x: tile.x - 1, y: tile.y })) && open.has(keyOf({ x: tile.x + 1, y: tile.y }))) {
      builder.placeOn(pickOne(UNDERGROWTH.plants, random) ?? "bush-a", { x: tile.x + (random() - 0.5) * 0.5, y: tile.y + (random() - 0.5) * 0.4 });
    }
  }

  return builder.build();
}
