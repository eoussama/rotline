import type { TNullable } from "@eoussama/core";
import type { TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TCar } from "./cars";

import { CELL_TILES } from "../core/grid";
import { pickOne } from "../core/random";
import { fromGround } from "../core/slant";
import { add, boxesOverlap, inBox, moveBox, normalize, scale, wayOf } from "../core/vec";
import { Ways } from "../core/ways";
import { carsIn, groundOf, groundTurned, imageAbout, MOST_TURN, slid, takenIn, tilesIn, turned, widened } from "./car-room";
import { CARS, waysOf } from "./cars";
import { keyOf } from "./lattice";
import { coveredBy } from "./lots";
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
 * The room there is on a crossing's roads: the tiles nothing may be left on, and the walls along them.
 */
export interface TRoadRoom {
  readonly kept: ReadonlySet<string>;
  readonly walls: () => readonly TTile[];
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
 * another car. It never closes a way, not even for a car, and never stands where something's kept clear. One that's
 * parked there is moved, or else one is left there.
 *
 * @param fragment The crossing, with everything on it
 * @param catalog Every baked prop, by name
 * @param random The dice
 * @param room The room there is
 * @returns The crossing, with the car
 */
export function leaveBadly(fragment: TFragment, catalog: TPropCatalog, random: TRandom, room: TRoadRoom): TFragment {
  const cars = carsIn(fragment, catalog);
  const moved = pickOne([...cars.values()], random);
  const car = moved?.car ?? pickOne(CARS.across, random)!;

  if (random() >= (moved ? CHANCES.moved : CHANCES.left)) {
    return fragment;
  }

  const cells = fragment.ground.map(({ cell }) => cell);
  const laid = coveredBy(cells);
  const { sturdy, slight, tiles, shown } = takenIn(fragment, catalog);
  const others = [...cars.values()].filter(other => other !== moved).flatMap(groundOf);
  const walls = room.walls().map(({ x, y }): TTileRect => ({ left: x, top: y, right: x + 1, bottom: y + 1 }));
  const hard = [...sturdy, ...others, ...walls].map(widened);
  const inWay = [...hard, ...slight.map(widened)];
  const needed = new Set(tiles.map(keyOf));
  const [aslant, square] = [true, false].map(so => waysOf(car.model).filter(({ faces }) => isAslant(faces) === so)) as [TCar[], TCar[]];
  let ways: TNullable<readonly Ways[]> = null;

  const fits = (ground: readonly TTileRect[]): boolean => {
    if (ground.some(box => inWay.some(other => boxesOverlap(box, other)))) {
      return false;
    }

    const clear = ground.flatMap(tilesIn).every((tile) => {
      const key = keyOf(tile);

      return laid(tile.x, tile.y) && !room.kept.has(key) && !needed.has(key);
    });

    if (!clear) {
      return false;
    }

    ways ??= [new Ways(cells, [...sturdy, ...others], LANES.car), new Ways(cells, [...sturdy, ...others, ...slight], LANES.foot)];

    return ways.every(way => way.leftOpen(ground));
  };

  const place = (crashed: boolean): TNullable<TPropPlacement> => {
    const cell = pickOne(cells, random)!;
    const as = pickOne(random() < ASLANT ? aslant : square, random)!;
    const along = (): number => OUT + random() * (CELL_TILES - OUT * 2);
    const at = { x: cell.x * CELL_TILES + along(), y: cell.y * CELL_TILES + along() };
    const turn = (random() * 2 - 1) * MOST_TURN;
    const ground = groundTurned(as, at, turn);
    const way = normalize(fromGround(wayOf(as.faces + turn)));
    const far = crashed ? Math.max(0, runsInto(ground, way, hard) - RAN.short) : 0;

    if (far > RAN.most) {
      return null;
    }

    const by = scale(way, far);

    if (!fits(ground.map(box => moveBox(box, by)))) {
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
