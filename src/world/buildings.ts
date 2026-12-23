import type { TFragment } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TFrontStep, TPropCatalog, TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TBuildingKind } from "./districts";
import type { TBuildingsLayout } from "./lots";

import { CELL_TILES } from "../core/grid";
import { ART_TILE_PIXELS, baseParts, baseSize, footprintTiles, tileCover } from "../core/props";
import { pickOne } from "../core/random";
import { FragmentBuilder } from "./builder";
import { byWeight, DISTRICTS } from "./districts";
import { keyOf } from "./lattice";
import { cellsBox, tilesOf } from "./lots";
import { PIECES } from "./pieces";



/**
 * Each kind of building's props, by how their names start: every variation of each comes along.
 */
const PREFIXES: Readonly<Record<TBuildingKind, string>> = { shops: "shop-", houses: "house-", factories: "factory-" };

/**
 * How far a building's image may reach past its block's top over the street behind, in tiles:
 * taller ones are left out, so no building hides much of that street from shots.
 */
const MOST_OVERHANG = 1.5;

/**
 * How much of a block's width may go unbuilt, in tiles, before another row of buildings is tried,
 * and how many rows are tried before the closest is kept.
 */
const MOST_LEFT = 2.5;
const TRIES = 24;

/**
 * How little of a tile a building may leave uncovered and still fill it.
 */
const SLIVER = 0.05;

/**
 * What's left in the gaps between buildings, by what the buildings are.
 */
const ALLEYS: Readonly<Record<TBuildingKind, readonly string[]>> = {
  shops: ["trash-bags", "trash-bag", "pallet-broken"],
  houses: ["bush-a", "bush-b", "bush-berries", "trash-bag"],
  factories: ["pallet", "cinder-block", "trash-bags"],
};

/**
 * The fences closing off the ground a block's buildings leave showing, a piece along the screen
 * and one down it, by what the buildings are: wooden round houses' yards, a low concrete wall elsewhere.
 */
const FENCES: Readonly<Record<TBuildingKind, { readonly along: string; readonly down: string }>> = {
  shops: { along: "low-wall-0", down: "low-wall-1" },
  houses: { along: "yard-fence-0", down: "yard-fence-1" },
  factories: { along: "low-wall-0", down: "low-wall-1" },
};

/**
 * Where in a tile its middle is, in tiles from its corner.
 */
const MIDDLE = 0.5;

/**
 * A building that could stand on a block: its prop, and how much ground it takes, in tiles.
 */
interface TBuilding {
  readonly name: string;
  readonly width: number;
  readonly depth: number;
  /** How far its image reaches up from its base's front edge */
  readonly reach: number;
}

/**
 * Lists the buildings of a kind the props were baked with.
 *
 * @param catalog Every baked prop, by name
 * @param kind What the buildings are
 * @returns The buildings
 */
function buildingsOf(catalog: TPropCatalog, kind: TBuildingKind): TBuilding[] {
  return [...catalog.values()]
    .filter(spec => spec.name.startsWith(PREFIXES[kind]))
    .map((spec) => {
      const { width, depth } = baseSize(spec);

      return { name: spec.name, width, depth, reach: ((spec.foot?.y ?? 0) + (spec.foot?.h ?? 0)) * spec.height / ART_TILE_PIXELS };
    })
    .filter(building => building.reach <= CELL_TILES + MOST_OVERHANG);
}

/**
 * Picks a row of buildings to stand side by side across a width: rows are tried a number of times,
 * each adding buildings that still fit until none does, and the one leaving the least ground is kept.
 *
 * @param buildings The buildings to choose from
 * @param width The width to fill, in tiles
 * @param random The dice
 * @returns The row, left to right
 */
function rowOf(buildings: readonly TBuilding[], width: number, random: TRandom): TBuilding[] {
  let best: TBuilding[] = [];
  let bestLeft = width;

  for (let attempt = 0; attempt < TRIES && bestLeft > MOST_LEFT; attempt++) {
    const row: TBuilding[] = [];
    let left = width;

    for (let next = pickOne(buildings.filter(building => building.width <= left), random); next; next = pickOne(buildings.filter(building => building.width <= left), random)) {
      row.push(next);
      left -= next.width;
    }

    if (left < bestLeft) {
      best = row;
      bestLeft = left;
    }
  }

  return best;
}

/**
 * Runs of tiles in a row or a column that pass a test, each as its first and last tile.
 *
 * @param from The first tile
 * @param to The last tile
 * @param passes Whether a tile passes
 * @returns The runs
 */
function runsOf(from: number, to: number, passes: (at: number) => boolean): { readonly first: number; readonly last: number }[] {
  const runs: { first: number; last: number }[] = [];

  for (let at = from; at <= to; at++) {
    const run = runs.at(-1);

    if (!passes(at)) {
      continue;
    }

    if (run && run.last === at - 1) {
      run.last = at;
    }
    else {
      runs.push({ first: at, last: at });
    }
  }

  return runs;
}

/**
 * Lays fence pieces end to end along a run of tiles in a row or a column, as many as fit, spread
 * evenly so the run is closed from end to end.
 *
 * @param builder The fragment
 * @param name The fence piece
 * @param run The run, from its first tile to its last
 * @param run.first Its first tile
 * @param run.last Its last tile
 * @param line The row along which, or the column down which, it runs
 * @param down Whether it runs down a column rather than along a row
 * @param far Whether it stands on the far edge of that row or column, its bottom or right one,
 * rather than its near one
 */
function fence(builder: FragmentBuilder, name: string, run: { readonly first: number; readonly last: number }, line: number, down: boolean, far: boolean): void {
  const { width, depth } = builder.baseOf(name);
  const piece = down ? depth : width;
  const length = run.last - run.first + 1;
  const count = Math.max(1, Math.round(length / piece));
  const step = length / count;

  for (let index = 0; index < count; index++) {
    const at = run.first + index * step + (step - piece) / 2;

    if (down) {
      builder.placeBase(name, line + (far ? 1 - width : 0), at);
    }
    else {
      builder.placeBase(name, at, line + (far ? 1 - depth : 0));
    }
  }
}

/**
 * Lists the tiles before the parts of a building that stand back from its front, all or some of each
 * open: its base blocks what it covers of them. A tile it only starts or ends on is left out, so no
 * one gets in beside it.
 *
 * @param steps Where its front stands back
 * @param base Its base, in tiles
 * @returns The tiles
 */
export function groundBefore(steps: readonly TFrontStep[], base: TTileRect): TTile[] {
  if (steps.length === 0) {
    return [];
  }

  const parts = baseParts({ steps }, base);

  return footprintTiles(base).filter(({ x, y }) => x >= base.left && x + 1 <= base.right && y >= base.top && tileCover(parts, { x, y }) < 1 - SLIVER);
}

/**
 * Builds a block of buildings standing side by side, fronting the street below: flush with the
 * block's ends, the ground left over spread between them as alleys. All along the block's edges
 * where no building stands, a fence on the very edge closes it off, so wherever its ground shows, in
 * an alley, past a low roof or behind a building, nothing looks walkable that isn't: wooden round
 * houses' yards, a low concrete wall elsewhere. The whole block is walled off, since no one walks among them.
 *
 * @param layout The block
 * @param catalog Every baked prop, by name
 * @param random The block's dice
 * @returns The fragment
 */
export function buildingsFragment(layout: TBuildingsLayout, catalog: TPropCatalog, random: TRandom): TFragment {
  const builder = new FragmentBuilder(catalog);
  const style = DISTRICTS[layout.district];
  const kind = byWeight(style.buildings, random());
  const { left, top, right, bottom } = cellsBox(layout.cells);
  const width = right - left;
  const row = rowOf(buildingsOf(catalog, kind), width, random);
  const total = row.reduce((sum, building) => sum + building.width, 0);
  const gap = row.length > 1 ? (width - total) / (row.length - 1) : 0;
  const bases: { readonly left: number; readonly right: number; readonly top: number }[] = [];

  for (const cell of layout.cells) {
    builder.ground(cell, kind === "houses" ? PIECES.grass : PIECES.lot);
  }

  let x = row.length > 1 ? left : left + (width - total) / 2;
  // The ground before the parts of a building that stand back from its front, which is open.
  const before = new Set<string>();

  for (const [index, building] of row.entries()) {
    builder.placeBase(building.name, x, bottom - building.depth);
    bases.push({ left: x, right: x + building.width, top: bottom - building.depth });

    for (const tile of groundBefore(catalog.get(building.name)?.steps ?? [], { left: x, top: bottom - building.depth, right: x + building.width, bottom })) {
      before.add(keyOf(tile));
    }

    // Something left in the alley beside it, behind the fences.
    if (index < row.length - 1 && gap >= 1) {
      builder.placeOn(pickOne(ALLEYS[kind], random) ?? "trash-bags", { x: Math.floor(x + building.width + gap / 2 - 0.5), y: bottom - 3 });
    }

    x += building.width + gap;
  }

  // Everyone's kept off the whole block, behind its buildings and fences.
  builder.wall(tilesOf(layout.cells).filter(tile => !before.has(keyOf(tile))));

  // Ground a building stands on. Everywhere else along the edges is fenced, even behind a roof:
  // the fence sorts behind the building, hidden where the roof stands and closing the ground off
  // where its outline dips.
  const hidden = (column: number, line: number): boolean => bases.some(base => base.left <= column + MIDDLE && column + MIDDLE <= base.right && base.top <= line + MIDDLE);
  const { along, down } = FENCES[kind];

  for (const line of [bottom - 1, top]) {
    for (const run of runsOf(left, right - 1, column => !hidden(column, line))) {
      fence(builder, along, run, line, false, line !== top);
    }
  }

  for (const column of [left, right - 1]) {
    for (const run of runsOf(top + 1, bottom - 2, line => !hidden(column, line))) {
      fence(builder, down, run, column, true, column !== left);
    }
  }

  return builder.build();
}
