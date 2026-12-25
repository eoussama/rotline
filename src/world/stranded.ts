import type { TNullable } from "@eoussama/core";
import type { TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TNeighbor } from "./car-room";
import type { TCar } from "./cars";
import type { TNookGround } from "./nooks";

import { CELL_TILES } from "../core/grid";
import { SOLID_COVER, tileCover } from "../core/props";
import { pickOne } from "../core/random";
import { fromGround } from "../core/slant";
import { add, boxesOverlap, inBox, moveBox, normalize, scale, wayOf } from "../core/vec";
import { Ways } from "../core/ways";
import { carsIn, groundOf, groundTurned, imageAbout, MOST_TURN, slid, takenIn, tilesIn, turned, widened } from "./car-room";
import { CARS, waysOf } from "./cars";
import { beside, keyOf, runsDown, WAY_LIST } from "./lattice";
import { coveredBy } from "./lots";
import { leavesNook } from "./nooks";
import { wornByCrash } from "./worn-cars";



/**
 * How likely a car parked by a crossing was left badly instead, and how likely one was left there where none is parked.
 */
const CHANCES = { moved: 0.65, left: 0.35 } as const;

/**
 * How likely such a car ran into something, rather than being left out on the road.
 */
const CRASHED = 0.55;

/**
 * How likely it points aslant, rather than straight across the road or along it.
 */
const ASLANT = 0.75;

/**
 * How many places are tried for one, either way, before it stays parked.
 */
const TRIES = 14;

/**
 * How far one ran on into what it hit, at most, how far short of that it's stood, for it to stand clear of it whatever
 * sums are rounded, and how far from a cell's edge it's left out on the road, in tiles.
 */
const RAN = { most: 5, short: 0.001 } as const;
const OUT = 1.4;

/**
 * How wide a way must stay open past one, in tiles: for the largest car to be driven by, and for anyone on foot.
 */
const LANES = { car: 2.5, foot: 1 } as const;

/**
 * How far into whatever's beside a road the ways off it are looked at, in tiles: room for the largest car.
 */
const DEEP = 3;

/**
 * The room there is on a crossing's roads: the tiles nothing may be left on, and the pieces of town beside them.
 */
export interface TRoadRoom {
  readonly kept: ReadonlySet<string>;
  readonly around: readonly TNeighbor[];
}

/**
 * Lists the ways off some roads into what's beside them: for every gap in its walls, the ground right past it.
 *
 * @param cells The road cells
 * @param around The pieces of town beside them
 * @returns The tiles, those past one gap never beside those past another
 */
function waysOff(cells: readonly TTile[], around: readonly TNeighbor[]): TTile[] {
  const steps = Array.from({ length: CELL_TILES }, (_, index) => index);
  const besides = new Map(around.flatMap(piece => piece.cells.map(cell => [keyOf(cell), piece] as const)));

  return cells.flatMap(cell => WAY_LIST.flatMap((way) => {
    const next = beside(cell, way);
    const piece = besides.get(keyOf(next));

    if (!piece) {
      return [];
    }

    const { x, y } = { x: next.x * CELL_TILES, y: next.y * CELL_TILES };
    const far = CELL_TILES - 1;
    const past = (step: number, deep: number): TTile => runsDown(way) ? { x: x + step, y: y + (way === "south" ? deep : far - deep) } : { x: x + (way === "east" ? deep : far - deep), y: y + step };

    return steps.filter(step => tileCover(piece.sturdy, past(step, 0)) < SOLID_COVER).flatMap(step => steps.slice(0, DEEP).map(deep => past(step, deep)));
  }));
}

/**
 * Checks whether a car points neither along the screen nor down it.
 *
 * @param faces The way it points, over the ground, in radians
 * @returns Whether it does
 */
export function isAslant(faces: number): boolean {
  return Math.abs(Math.sin(faces * 2)) > 0.1;
}

/**
 * Finds when something starts and stops being level with something else, along one axis.
 *
 * @param from Its near edge
 * @param to Its far edge
 * @param otherFrom The other's near edge
 * @param otherTo The other's far edge
 * @param pace How fast it goes along the axis
 * @returns When, both infinite when it doesn't go along it at all
 */
function levelWith(from: number, to: number, otherFrom: number, otherTo: number, pace: number): readonly [number, number] {
  const [one, other] = [(otherFrom - to) / pace, (otherTo - from) / pace];

  return [Math.min(one, other), Math.max(one, other)];
}

/**
 * Finds how far something goes before it runs into something else.
 *
 * @param moving The ground it takes up, in tiles
 * @param way The way it goes, a unit vector
 * @param others What's in its way
 * @returns How far, in tiles, or infinity when it never does
 */
function runsInto(moving: readonly TTileRect[], way: TVec, others: readonly TTileRect[]): number {
  let least = Infinity;

  for (const box of moving) {
    for (const other of others) {
      const [fromX, toX] = levelWith(box.left, box.right, other.left, other.right, way.x);
      const [fromY, toY] = levelWith(box.top, box.bottom, other.top, other.bottom, way.y);
      const [from, to] = [Math.max(fromX, fromY), Math.min(toX, toY)];

      if (from < to && to > 0) {
        least = Math.min(least, Math.max(0, from));
      }
    }
  }

  return least;
}

/**
 * Leaves a car badly by some crossings: across the road or out in the middle of it, or run into a wall, a lamp post or
 * another car. It never closes a way, not even for a car, never leaves a nook by it where nothing gets at whoever hides
 * there, and never stands where something's kept clear. One that's parked there is moved, or else one is left there.
 *
 * @param fragment The crossing, with everything on it
 * @param catalog Every baked prop, by name
 * @param random The dice
 * @param room The room there is
 * @returns The crossing, with the car
 */
export function leaveBadly(fragment: TFragment, catalog: TPropCatalog, random: TRandom, room: TRoadRoom): TFragment {
  const parked = [...carsIn(fragment, catalog).values()];
  const moved = pickOne(parked, random);
  const car = moved?.car ?? pickOne(CARS.across, random)!;

  if (random() >= (moved ? CHANCES.moved : CHANCES.left)) {
    return fragment;
  }

  const { around } = room;
  const cells = fragment.ground.map(({ cell }) => cell);
  const [laid, built] = [coveredBy(cells), coveredBy(around.flatMap(piece => piece.cells))];
  // Whether the road goes on there, where another crossing leaves what it may.
  const goesOn = (x: number, y: number): boolean => !laid(x, y) && !built(x, y);
  const { sturdy, slight, tiles, shown } = takenIn(fragment, catalog);
  const others = parked.filter(other => other !== moved).flatMap(groundOf);
  const [firm, loose, cars] = [[...sturdy, ...around.flatMap(piece => piece.sturdy)], [...slight, ...around.flatMap(piece => piece.slight)], [...others, ...around.flatMap(piece => piece.cars)]];
  const hard = [...firm, ...cars].map(widened);
  const inWay = [...hard, ...loose.map(widened)];
  const needed = new Set(tiles.map(keyOf));
  const [aslant, square] = [true, false].map(so => waysOf(car.model).filter(({ faces }) => isAslant(faces) === so)) as [TCar[], TCar[]];
  /** The ways past, and the ground a nook could be on, worked out once there's a spot to look at */
  let ground: TNullable<{ readonly ways: readonly Ways[]; readonly about: TNookGround }> = null;

  const lookAbout = (): { readonly ways: readonly Ways[]; readonly about: TNookGround } => {
    const off = waysOff(cells, around);
    const open = new Set(off.map(keyOf));

    return {
      // The road stays open by itself, whatever ways there are round through what's beside it.
      ways: [new Ways(cells, [...sturdy, ...others], LANES.car), new Ways(cells, [...sturdy, ...others, ...slight], LANES.foot), ...off.length > 0 ? [new Ways(cells, [...firm, ...cars], LANES.car, off)] : []],
      about: { props: [...firm, ...loose], cars, isOpen: tile => laid(tile.x, tile.y) || !built(tile.x, tile.y) || open.has(keyOf(tile)) },
    };
  };

  const fits = (parts: readonly TTileRect[]): boolean => {
    if (parts.some(box => inWay.some(other => boxesOverlap(box, other)))) {
      return false;
    }

    const clear = parts.flatMap(tilesIn).every((tile) => {
      const key = keyOf(tile);

      return laid(tile.x, tile.y) && !room.kept.has(key) && !needed.has(key) && ![-1, 1].some(by => goesOn(tile.x + by, tile.y) || goesOn(tile.x, tile.y + by));
    });

    if (!clear) {
      return false;
    }

    ground ??= lookAbout();

    return ground.ways.every(way => way.leftOpen(parts)) && !leavesNook(parts, ground.about);
  };

  const place = (crashed: boolean): TNullable<TPropPlacement> => {
    const cell = pickOne(cells, random)!;
    const as = pickOne(random() < ASLANT ? aslant : square, random)!;
    const along = (): number => OUT + random() * (CELL_TILES - OUT * 2);
    const at = { x: cell.x * CELL_TILES + along(), y: cell.y * CELL_TILES + along() };
    const turn = (random() * 2 - 1) * MOST_TURN;
    const parts = groundTurned(as, at, turn);
    const way = normalize(fromGround(wayOf(as.faces + turn)));
    const far = crashed ? Math.max(0, runsInto(parts, way, hard) - RAN.short) : 0;

    if (far > RAN.most) {
      return null;
    }

    const by = scale(way, far);

    if (!fits(parts.map(box => moveBox(box, by)))) {
      return null;
    }

    const askew = slid(turned(as, at, turn), by);

    if (shown.some(spot => askew.covers.some(box => inBox(spot, box)))) {
      return null;
    }

    const left = { name: as.prop, image: imageAbout(catalog.get(as.prop)!, add(at, by)), askew };

    return crashed ? { ...left, worn: wornByCrash(random) } : left;
  };

  const first = random() < CRASHED;

  for (const crashed of [first, !first]) {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const placed = place(crashed);

      if (placed) {
        return { ...fragment, props: [...fragment.props.filter(prop => prop !== moved?.placement), placed] };
      }
    }
  }

  return fragment;
}
