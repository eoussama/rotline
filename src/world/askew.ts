import type { TNullable } from "@eoussama/core";
import type { TAskew, TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TVec } from "../core/vec";
import type { TCar } from "./cars";

import { vehicleOf } from "../content/vehicles";
import { carCovers, carGround } from "../core/driving";
import { CELL_TILES } from "../core/grid";
import { baseParts, propBase, SOLID_COVER, tileCover } from "../core/props";
import { diceFor } from "../core/seed";
import { turnShown } from "../core/slant";
import { add, boxAroundAll, boxesOverlap, boxMiddle, inBox, moveBox } from "../core/vec";
import { SETTINGS } from "../settings";
import { fireTiles } from "./burning";
import { CAR_PROPS, HEADINGS } from "./cars";
import { keyOf } from "./lattice";



/**
 * Sets the dice for how cars are left apart from the rest of the town's, which stays as it was for a seed.
 */
const ASKEW_SALT = 16;

/**
 * How cars are left: how many dead straight, and how far the others are turned to either side, at least and at most, in
 * radians. Any less wouldn't show, and any more, and a picture of one standing straight wouldn't pass for one that doesn't.
 */
const LEFT = { straight: 0.15, least: 0.05, most: 0.097 } as const;

/**
 * What's tried of a car's turn, one after another, until it has room, and for each, which way it's moved to make some,
 * by as much as it reaches farther now: not at all, and then away from a curb on either side, above or below.
 */
const TRIED = [1, -1, 0.6, -0.6] as const;
const MOVED = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }] as const;

/**
 * How far a car stays from anything else as it's turned, in tiles.
 */
const GAP = 0.1;

/**
 * How many tiles around one a car takes up most of are left clear, and around one its corner only reaches into: enough
 * for the largest zombies to get by, or for anyone.
 */
const AROUND = { solid: 2, corner: 1 } as const;

/**
 * A car in a piece of town: which, where it's placed, and the ground it takes up standing straight, in tiles.
 */
interface TParked {
  readonly car: TCar;
  readonly placement: TPropPlacement;
  readonly base: TTileRect;
}

/**
 * What stands in the way in a piece of town: the tiles taken, the ground its solid props take up, and what no car may
 * hide, both in tiles.
 */
interface TTaken {
  readonly tiles: ReadonlySet<string>;
  readonly boxes: readonly TTileRect[];
  readonly shown: readonly TTile[];
}

/**
 * Lists the tiles a box reaches into.
 *
 * @param box The box, in tiles
 * @returns The tiles
 */
function tilesIn(box: TTileRect): TTile[] {
  const [left, top] = [Math.floor(box.left), Math.floor(box.top)];
  const [columns, rows] = [Math.ceil(box.right) - left, Math.ceil(box.bottom) - top];

  return Array.from({ length: columns * rows }, (_, index) => ({ x: left + (index % columns), y: top + Math.floor(index / columns) }));
}

/**
 * Lists the tiles around one.
 *
 * @param tile The tile
 * @param reach How far around it
 * @returns The tiles, itself too
 */
function tilesAround(tile: TTile, reach: number): TTile[] {
  return tilesIn({ left: tile.x - reach, top: tile.y - reach, right: tile.x + reach + 1, bottom: tile.y + reach + 1 });
}

/**
 * Widens a box a little on every side.
 *
 * @param box The box, in tiles
 * @returns The wider one
 */
function widened(box: TTileRect): TTileRect {
  return { left: box.left - GAP, top: box.top - GAP, right: box.right + GAP, bottom: box.bottom + GAP };
}

/**
 * Finds how a car stands turned a little.
 *
 * @param car The car
 * @param at Where its middle is, in tiles
 * @param turn How far it's turned, over the ground, in radians
 * @returns How it stands
 */
function turned(car: TCar, at: TVec, turn: number): TAskew {
  const { tileSize } = SETTINGS;
  const faces = HEADINGS[car.lies];
  const { build, body } = vehicleOf(car);
  const pose = { at: { x: at.x * tileSize, y: at.y * tileSize }, heading: faces + turn };
  const inTiles = ({ left, top, right, bottom }: TTileRect): TTileRect => ({ left: left / tileSize, top: top / tileSize, right: right / tileSize, bottom: bottom / tileSize });

  return { turn, shown: turnShown(faces, pose.heading), ground: carGround(pose, build.size).map(inTiles), covers: carCovers(pose, body).map(inTiles) };
}

/**
 * Finds a way to leave a car: turned as far as it's to be, or else less, wherever there's room for it.
 *
 * @param parked The car
 * @param turn How far it's to be turned, over the ground, in radians
 * @param fits Checks whether there's room for it to stand so
 * @returns Where it's placed and how it stands, or `null` when there's no room but to stand straight
 */
function wayToLeave(parked: TParked, turn: number, fits: (askew: TAskew) => boolean): TNullable<TPropPlacement> {
  const { car, placement: { name, image }, base } = parked;

  for (const share of TRIED) {
    const whole = boxAroundAll(turned(car, boxMiddle(base), turn * share).ground);
    const [across, down] = [Math.max(0, base.left - whole.left), Math.max(0, base.top - whole.top)];

    for (const way of MOVED) {
      const by = { x: across * way.x, y: down * way.y };
      const askew = turned(car, add(boxMiddle(base), by), turn * share);

      if (fits(askew)) {
        return { name, image: moveBox(image, by), askew };
      }
    }
  }

  return null;
}

/**
 * Finds all that stands in a piece of town but its cars, or needs the ground it's on kept clear.
 *
 * @param fragment The piece of town
 * @param cars The cars
 * @param catalog Every baked prop, by name
 * @param kept The tiles kept clear for what isn't there yet
 * @returns What's taken
 */
function takenIn(fragment: TFragment, cars: ReadonlySet<TPropPlacement>, catalog: TPropCatalog, kept: readonly TTile[]): TTaken {
  const boxes = fragment.props.flatMap((placement) => {
    const spec = catalog.get(placement.name);
    const base = spec?.solid && !cars.has(placement) ? propBase(spec, placement.image) : null;

    return spec && base ? baseParts(spec, base) : [];
  });
  const openings = [...fragment.doors.flatMap(({ tiles, opens = [], windows = [] }) => [...tiles, ...opens, ...windows.flatMap(window => window.tiles)]), ...fragment.windows.flatMap(({ tiles }) => tiles)];
  const fires = fragment.fires ?? [];
  // Whatever's used against a wall is used from the tile before it.
  const used = [...fragment.stations.map(({ tile }) => tile), ...fragment.perks.map(({ tile }) => tile), ...fragment.boxes, ...fragment.terminals].flatMap(tile => [tile, { x: tile.x, y: tile.y + 1 }]);
  const taken = [
    ...kept,
    ...fragment.walls,
    ...fragment.shut ?? [],
    ...fragment.player ? [fragment.player] : [],
    ...fragment.spawns,
    ...fragment.traps.flatMap(({ tiles }) => tiles),
    ...fragment.barrels.map(({ x, y }) => ({ x, y })),
    ...fires.flatMap(fire => fireTiles(fire)),
    ...boxes.flatMap(tilesIn),
    ...openings,
    ...used,
  ];

  return { tiles: new Set(taken.map(keyOf)), boxes, shown: [...fragment.barrels.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })), ...fires] };
}

/**
 * Leaves the cars parked in a piece of town a little askew, as people do, each its own way: never into anything, over
 * anything that must be seen, or so far that a way past it closes. Those there's no room to turn stay straight.
 *
 * @param fragment The piece of town, with everything in it
 * @param catalog Every baked prop, by name
 * @param seed The town's seed
 * @param kept The tiles kept clear for what isn't there yet
 * @returns It, with its cars askew
 */
export function leaveAskew(fragment: TFragment, catalog: TPropCatalog, seed: number, kept: readonly TTile[] = []): TFragment {
  const cars = new Map(fragment.props.flatMap((placement): [TPropPlacement, TParked][] => {
    const car = CAR_PROPS.get(placement.name);
    const base = car && propBase(catalog.get(placement.name)!, placement.image);

    return car && base ? [[placement, { car, placement, base }]] : [];
  }));

  if (cars.size === 0) {
    return fragment;
  }

  const taken = takenIn(fragment, new Set(cars.keys()), catalog, kept);
  const laid = new Set(fragment.ground.map(({ cell }) => keyOf(cell)));
  /** The ground each car takes up, once it's turned as it will be */
  const stands = new Map([...cars].map(([placement, { base }]) => [placement, [base] as readonly TTileRect[]]));

  const fits = (placement: TPropPlacement, base: TTileRect, askew: TAskew): boolean => {
    const { ground, covers } = askew;
    const others = [...stands].flatMap(([other, boxes]) => other === placement ? [] : boxes);
    const wide = ground.map(widened);

    if (wide.some(box => [...taken.boxes, ...others].some(other => boxesOverlap(box, other))) || taken.shown.some(({ x, y }) => covers.some(box => inBox({ x, y }, box)))) {
      return false;
    }

    const before = new Set(tilesIn(base).map(keyOf));
    const beside = new Set(others.flatMap(tilesIn).map(keyOf));
    const reached = new Map(wide.flatMap(tilesIn).map(tile => [keyOf(tile), tile]));
    const open = (tile: TTile): boolean => {
      const key = keyOf(tile);

      return before.has(key) || (laid.has(keyOf({ x: Math.floor(tile.x / CELL_TILES), y: Math.floor(tile.y / CELL_TILES) })) && !taken.tiles.has(key) && !beside.has(key));
    };

    return [...reached].every(([key, tile]) => before.has(key) || tilesAround(tile, tileCover(ground, tile) >= SOLID_COVER ? AROUND.solid : AROUND.corner).every(open));
  };

  const props = fragment.props.map((placement) => {
    const parked = cars.get(placement);

    if (!parked) {
      return placement;
    }

    const random = diceFor(seed, ASKEW_SALT, Math.floor(parked.base.left), Math.floor(parked.base.top));
    const turn = random() < LEFT.straight ? 0 : (LEFT.least + random() * (LEFT.most - LEFT.least)) * (random() < 0.5 ? -1 : 1);
    const left = turn === 0 ? null : wayToLeave(parked, turn, askew => fits(placement, parked.base, askew));

    if (left?.askew) {
      stands.set(placement, left.askew.ground);
    }

    return left ?? placement;
  });

  return { ...fragment, props };
}
