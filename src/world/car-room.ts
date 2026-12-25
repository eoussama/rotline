import type { TCarPose } from "../core/driving";
import type { TAskew, TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TPropSpec, TTileRect } from "../core/props";
import type { TBox, TVec } from "../core/vec";
import type { TCar } from "./cars";

import { vehicleOf } from "../content/vehicles";
import { carCovers, carGround } from "../core/driving";
import { baseParts, baseSize, imageForBase, propBase } from "../core/props";
import { turnShown } from "../core/slant";
import { moveBox, scale } from "../core/vec";
import { SETTINGS } from "../settings";
import { spanTiles } from "./builder";
import { fireTiles } from "./burning";
import { CAR_PROPS } from "./cars";
import { coveredBy } from "./lots";



/**
 * How far a car stands from anything it's put down by, in tiles: no wall sticks out of its tiles any farther.
 */
const GAP = 0.12;

/**
 * How far a car is turned at most from the way it points in its picture, in radians: just under half of what's between
 * two of those it's driven with, so it never seems to turn as someone drives it off.
 */
export const MOST_TURN = 0.097;

/**
 * A car in a piece of town: which, where it's placed, and the ground it takes up standing straight, in tiles.
 */
export interface TParked {
  readonly car: TCar;
  readonly placement: TPropPlacement;
  readonly base: TTileRect;
}

/**
 * What stands in the way in a piece of town: the ground its props take up, the tiles anything else needs, and what no
 * car may hide, all in tiles.
 */
interface TTaken {
  /** The ground of props too large to give way, and tall enough to stop a car dead, and of all the others */
  readonly sturdy: readonly TTileRect[];
  readonly slight: readonly TTileRect[];
  readonly tiles: readonly TTile[];
  readonly shown: readonly TTile[];
}

/**
 * A piece of town beside another one: the cells it's on, and what stands near its edges, in tiles, its cars apart, as
 * slices of the ground each takes up.
 */
export interface TNeighbor extends Pick<TTaken, "sturdy" | "slight"> {
  readonly cells: readonly TTile[];
  readonly cars: readonly TTileRect[];
}

/**
 * How far in from the edge of a piece of town what stands there matters to what's put down outside, in tiles.
 */
const EDGE = 4;

/**
 * Lists the tiles a box reaches into.
 *
 * @param box The box, in tiles
 * @returns The tiles
 */
export function tilesIn(box: TTileRect): TTile[] {
  return spanTiles([Math.floor(box.left), Math.floor(box.top), Math.ceil(box.right) - 1, Math.ceil(box.bottom) - 1]);
}

/**
 * Widens a box by how far a car stands from it.
 *
 * @param box The box, in tiles
 * @returns The wider one
 */
export function widened(box: TTileRect): TTileRect {
  return { left: box.left - GAP, top: box.top - GAP, right: box.right + GAP, bottom: box.bottom + GAP };
}

/**
 * Scales a box in world units to tiles.
 *
 * @param box The box, in world units
 * @returns The box, in tiles
 */
function inTiles(box: TBox): TTileRect {
  const { left, top, right, bottom } = box;
  const { tileSize } = SETTINGS;

  return { left: left / tileSize, top: top / tileSize, right: right / tileSize, bottom: bottom / tileSize };
}

/**
 * Finds a car's pose in the world.
 *
 * @param car The car
 * @param at Where its middle is, in tiles
 * @param turn How far it's turned from the way it points in its picture, in radians
 * @returns Its pose
 */
function poseOf(car: TCar, at: TVec, turn: number): TCarPose {
  return { at: scale(at, SETTINGS.tileSize), heading: car.faces + turn };
}

/**
 * Finds the ground a car takes up turned a little from the way it points in its picture.
 *
 * @param car The car
 * @param at Where its middle is, in tiles
 * @param turn How far it's turned, over the ground, in radians
 * @returns The ground, in tiles
 */
export function groundTurned(car: TCar, at: TVec, turn: number): TTileRect[] {
  return carGround(poseOf(car, at, turn), vehicleOf(car).build.size).map(inTiles);
}

/**
 * Finds how a car stands turned a little from the way it points in its picture.
 *
 * @param car The car
 * @param at Where its middle is, in tiles
 * @param turn How far it's turned, over the ground, in radians
 * @returns How it stands
 */
export function turned(car: TCar, at: TVec, turn: number): TAskew {
  const pose = poseOf(car, at, turn);

  return { turn, shown: turnShown(car.faces, pose.heading), ground: groundTurned(car, at, turn), covers: carCovers(pose, vehicleOf(car).body).map(inTiles) };
}

/**
 * Moves a car as it stands, without turning it.
 *
 * @param askew How it stands
 * @param by How far, in tiles
 * @returns How it stands then
 */
export function slid(askew: TAskew, by: TVec): TAskew {
  const moved = (box: TTileRect): TTileRect => moveBox(box, by);

  return { ...askew, ground: askew.ground.map(moved), covers: askew.covers.map(moved) };
}

/**
 * Finds where a prop's image goes for the middle of its base to be at a point.
 *
 * @param spec The prop
 * @param middle The point, in tiles
 * @returns The image, in tiles
 */
export function imageAbout(spec: TPropSpec, middle: TVec): TTileRect {
  const { width, depth } = baseSize(spec);

  return imageForBase(spec, middle.x - width / 2, middle.y - depth / 2);
}

/**
 * Finds the cars in a piece of town, but for its wrecks.
 *
 * @param fragment The piece of town
 * @param catalog Every baked prop, by name
 * @returns The cars, by their place in it
 */
export function carsIn(fragment: TFragment, catalog: TPropCatalog): Map<TPropPlacement, TParked> {
  return new Map(fragment.props.flatMap((placement): [TPropPlacement, TParked][] => {
    const car = CAR_PROPS.get(placement.name);
    const base = car && propBase(catalog.get(placement.name)!, placement.image);

    return car && base ? [[placement, { car, placement, base }]] : [];
  }));
}

/**
 * Gets the ground a car takes up, in tiles.
 *
 * @param parked The car
 * @returns The boxes it's made of
 */
export function groundOf(parked: TParked): readonly TTileRect[] {
  return parked.placement.askew?.ground ?? [parked.base];
}

/**
 * Joins tiles side by side into boxes, one for each run along a row.
 *
 * @param tiles The tiles
 * @returns The boxes, in tiles
 */
function runsOf(tiles: readonly TTile[]): TTileRect[] {
  const runs: { left: number; top: number; right: number; bottom: number }[] = [];

  for (const { x, y } of tiles.toSorted((a, b) => a.y - b.y || a.x - b.x)) {
    const last = runs.at(-1);

    if (last?.top === y && last.right >= x) {
      last.right = x + 1;
    }
    else {
      runs.push({ left: x, top: y, right: x + 1, bottom: y + 1 });
    }
  }

  return runs;
}

/**
 * Finds what stands near the edges of a piece of town: its walls, what it's shut by, its cars and all else.
 *
 * @param fragment The piece of town
 * @param catalog Every baked prop, by name
 * @returns It, for what's put down beside it
 */
export function neighborOf(fragment: TFragment, catalog: TPropCatalog): TNeighbor {
  const cells = fragment.ground.map(({ cell }) => cell);
  const { sturdy, slight } = takenIn(fragment, catalog);
  const laid = coveredBy(cells);
  const outer = ({ left, top, right, bottom }: TTileRect): boolean => [left - EDGE, right + EDGE].some(x => [top - EDGE, bottom + EDGE].some(y => !laid(Math.floor(x), Math.floor(y))));

  return {
    cells,
    sturdy: [...sturdy, ...runsOf([...fragment.walls, ...fragment.shut ?? []])].filter(outer),
    slight: slight.filter(outer),
    cars: [...carsIn(fragment, catalog).values()].flatMap(groundOf).filter(outer),
  };
}

/**
 * Finds all that stands in a piece of town but its cars, or needs the ground it's on kept clear.
 *
 * @param fragment The piece of town
 * @param catalog Every baked prop, by name
 * @returns What's taken
 */
export function takenIn(fragment: TFragment, catalog: TPropCatalog): TTaken {
  const solid = fragment.props.flatMap((placement) => {
    const spec = catalog.get(placement.name);
    const base = spec?.solid && !CAR_PROPS.has(placement.name) ? propBase(spec, placement.image) : null;

    return spec && base ? [{ sturdy: !spec.low, parts: baseParts(spec, base) }] : [];
  });
  const openings = [...fragment.doors.flatMap(({ tiles, opens = [], windows = [] }) => [...tiles, ...opens, ...windows.flatMap(window => window.tiles)]), ...fragment.windows.flatMap(({ tiles }) => tiles)];
  const fires = fragment.fires ?? [];
  // Whatever's used against a wall is used from the tile before it.
  const used = [...fragment.stations.map(({ tile }) => tile), ...fragment.perks.map(({ tile }) => tile), ...fragment.boxes, ...fragment.terminals].flatMap(tile => [tile, { x: tile.x, y: tile.y + 1 }]);

  return {
    sturdy: solid.flatMap(({ sturdy, parts }) => sturdy ? parts : []),
    slight: solid.flatMap(({ sturdy, parts }) => sturdy ? [] : parts),
    tiles: [
      ...fragment.walls,
      ...fragment.shut ?? [],
      ...fragment.player ? [fragment.player] : [],
      ...fragment.spawns,
      ...fragment.traps.flatMap(({ tiles }) => tiles),
      ...fragment.barrels,
      ...fires.flatMap(fire => fireTiles(fire)),
      ...openings,
      ...used,
    ],
    shown: [...fragment.barrels.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })), ...fires],
  };
}
