import type { TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TDistrict } from "./districts";

import { CELL_TILES } from "../core/grid";
import { propBase } from "../core/props";
import { boxesOverlap } from "../core/vec";
import { spanTiles } from "./builder";
import { carsIn, groundOf, imageAbout, takenIn, tilesIn } from "./car-room";
import { HIDDEN_ROWS } from "./insides";
import { keyOf } from "./lattice";



/**
 * What's left about town for cars that are missing it. Their wheels lie about anyway.
 */
const SUPPLIES = ["gas", "engine"] as const;

/**
 * The prop an engine lies about as.
 */
const ENGINE = "car-engine";

/**
 * How likely a can of gas and an engine are to have been left at a crossing, in a lot or on a square, by what part of
 * town it's in: engines lie where things are taken apart, and gas wherever people drove.
 */
const LEFT: Readonly<Record<TDistrict, Readonly<Record<(typeof SUPPLIES)[number], number>>>> = {
  downtown: { gas: 0.18, engine: 0.06 },
  suburb: { gas: 0.2, engine: 0.09 },
  park: { gas: 0.06, engine: 0 },
  roadworks: { gas: 0.26, engine: 0.13 },
  wreck: { gas: 0.24, engine: 0.18 },
  slum: { gas: 0.2, engine: 0.11 },
  industrial: { gas: 0.26, engine: 0.2 },
  docks: { gas: 0.22, engine: 0.14 },
};

/**
 * How far from something that stands there a supply is left rather than out in the open, in tiles.
 */
const BESIDE = 2;

/**
 * Lists the tiles around one, itself among them.
 *
 * @param tile The tile
 * @param reach How far around it
 * @returns The tiles
 */
function around(tile: TTile, reach: number): TTile[] {
  const { x, y } = tile;

  return spanTiles([x - reach, y - reach, x + reach, y + reach]);
}

/**
 * Lists what tall props in a piece of town hide behind them.
 *
 * @param fragment The piece of town
 * @param catalog Every baked prop, by name
 * @returns The boxes, in tiles
 */
function hiddenIn(fragment: TFragment, catalog: TPropCatalog): TTileRect[] {
  return fragment.props.flatMap(({ name, image, askew }) => {
    const spec = catalog.get(name);
    const base = spec?.solid && !spec.low ? propBase(spec, image) : null;

    return base ? askew?.covers ?? [{ ...image, bottom: base.top }] : [];
  });
}

/**
 * Lists the tiles of a cell of the town.
 *
 * @param cell The cell
 * @returns The tiles
 */
function tilesOf(cell: TTile): TTile[] {
  return spanTiles([cell.x * CELL_TILES, cell.y * CELL_TILES, (cell.x + 1) * CELL_TILES - 1, (cell.y + 1) * CELL_TILES - 1]);
}

/**
 * Leaves what cars about town may be missing in a piece of it: a can of gas, an engine, both or neither. Each lies in
 * plain sight, by something rather than out in the middle of nowhere, with room to walk all the way round it.
 *
 * @param fragment The piece of town
 * @param catalog Every baked prop, by name
 * @param district What part of town it's in
 * @param random Its dice
 * @param kept Tiles to leave clear, by their keys
 * @returns It, with what was left there
 */
export function leaveSupplies(fragment: TFragment, catalog: TPropCatalog, district: TDistrict, random: TRandom, kept: ReadonlySet<string> = new Set()): TFragment {
  // Every one rolls, whether or not it's left, so that how likely one is changes nothing about the other.
  const left = SUPPLIES.map(supply => ({ supply, lies: random() < LEFT[district][supply], spot: random() })).filter(({ lies }) => lies);

  if (left.length === 0) {
    return fragment;
  }

  const { sturdy, slight, tiles } = takenIn(fragment, catalog);
  const cars = [...carsIn(fragment, catalog).values()].flatMap(groundOf);
  // Even what can be walked through, such as a trash bag, would lie under it.
  const lying = fragment.props.flatMap(({ name, image }) => propBase(catalog.get(name)!, image) ?? []);
  const standing = new Set([...tiles, ...sturdy.flatMap(tilesIn)].map(keyOf));
  const taken = new Set([...standing, ...kept, ...[...slight, ...cars, ...lying].flatMap(tilesIn).map(keyOf)]);
  const hidden = hiddenIn(fragment, catalog);
  const tilesHere = fragment.ground.flatMap(({ cell }) => tilesOf(cell));
  const ground = new Set(tilesHere.map(keyOf));
  // Whatever stands just past this piece of town may be tall too.
  const open = tilesHere.filter(({ x, y }) => ground.has(keyOf({ x, y: y + HIDDEN_ROWS })) && !hidden.some(box => boxesOverlap(box, { left: x, top: y, right: x + 1, bottom: y + 1 })));
  const props: TPropPlacement[] = [];
  const barrels: TFragment["barrels"][number][] = [];

  for (const { supply, spot } of left) {
    const free = open.filter(tile => around(tile, 1).map(keyOf).every(near => ground.has(near) && !taken.has(near)));
    const beside = free.filter(tile => around(tile, BESIDE).some(near => standing.has(keyOf(near))));
    const spots = beside.length > 0 ? beside : free;
    const { [Math.floor(spot * spots.length)]: tile } = spots;

    if (!tile) {
      break;
    }

    taken.add(keyOf(tile));

    if (supply === "gas") {
      barrels.push({ ...tile, kind: "gas" });
    }
    else {
      props.push({ name: ENGINE, image: imageAbout(catalog.get(ENGINE)!, { x: tile.x + 0.5, y: tile.y + 0.5 }) });
    }
  }

  return { ...fragment, props: [...fragment.props, ...props], barrels: [...fragment.barrels, ...barrels] };
}
