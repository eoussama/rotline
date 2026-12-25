import type { TNullable } from "@eoussama/core";
import type { TAskew, TFragment, TPropPlacement } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TPropCatalog, TTileRect } from "../core/props";
import type { TParked } from "./car-room";

import { propBase, SOLID_COVER, tileCover } from "../core/props";
import { diceFor } from "../core/seed";
import { boxAroundAll, boxesOverlap, boxMiddle, inBox, moveBox } from "../core/vec";
import { spanTiles } from "./builder";
import { carsIn, groundOf, imageAbout, middleOf, MOST_TURN, slid, takenIn, tilesIn, turned, widened } from "./car-room";
import { turnedAbout } from "./cars";
import { keyOf } from "./lattice";
import { coveredBy } from "./lots";



/**
 * Sets the dice for how cars are left apart from the rest of the town's, which stays as it was for a seed.
 */
const ASKEW_SALT = 16;

/**
 * How cars are left: how many pointing the other way, how many dead straight, and how far the others are turned to
 * either side at least, in radians. Any less wouldn't show.
 */
const LEFT = { about: 0.5, straight: 0.15, least: 0.05 } as const;

/**
 * What's tried of a car's turn, one after another, until it has room, and for each, which way it's moved to make some,
 * by as much as it reaches farther now: not at all, and then away from a curb on either side, above or below.
 */
const TRIED = [1, -1, 0.6, -0.6] as const;
const MOVED = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }] as const;

/**
 * How many tiles around one a car takes up most of are left clear, and around one its corner only reaches into: enough
 * for the largest zombies to get by, or for anyone.
 */
const AROUND = { solid: 2, corner: 1 } as const;

/**
 * Finds a way to leave a car: turned as far as it's to be, or else less, wherever there's room for it.
 *
 * @param parked The car
 * @param turn How far it's to be turned, over the ground, in radians
 * @param fits Checks whether there's room for it to stand so
 * @returns Where it's placed and how it stands, or `null` when there's no room but to stand straight
 */
function wayToLeave(parked: TParked, turn: number, fits: (askew: TAskew) => boolean): TNullable<TPropPlacement> {
  const { car, placement, base } = parked;

  for (const share of TRIED) {
    const there = turned(car, boxMiddle(base), turn * share);
    const whole = boxAroundAll(there.ground);
    const [across, down] = [Math.max(0, base.left - whole.left), Math.max(0, base.top - whole.top)];

    for (const way of MOVED) {
      const by = { x: across * way.x, y: down * way.y };
      const askew = slid(there, by);

      if (fits(askew)) {
        return { ...placement, image: moveBox(placement.image, by), askew };
      }
    }
  }

  return null;
}

/**
 * Leaves the cars parked in a piece of town as people do, each its own way: some pointing the other way, most a little
 * askew, never into anything, over anything that must be seen, or so far that a way past it closes. Those there's no
 * room to turn stay straight, and those left some way already as they are.
 *
 * @param fragment The piece of town, with everything in it
 * @param catalog Every baked prop, by name
 * @param seed The town's seed
 * @param kept The tiles kept clear for what isn't there yet
 * @returns It, with its cars askew
 */
export function leaveAskew(fragment: TFragment, catalog: TPropCatalog, seed: number, kept: readonly TTile[] = []): TFragment {
  const cars = carsIn(fragment, catalog);

  if (cars.size === 0) {
    return fragment;
  }

  const { sturdy, slight, tiles, shown } = takenIn(fragment, catalog);
  const boxes = [...sturdy, ...slight];
  const taken = new Set([...kept, ...tiles, ...boxes.flatMap(tilesIn)].map(keyOf));
  const laid = coveredBy(fragment.ground.map(({ cell }) => cell));
  /** The ground each car takes up, once it's turned as it will be */
  const stands = new Map(Array.from(cars, ([placement, parked]) => [placement, groundOf(parked)]));

  const fits = (placement: TPropPlacement, base: TTileRect, askew: TAskew): boolean => {
    const { ground, covers } = askew;
    const others = [...stands].flatMap(([other, parts]) => other === placement ? [] : parts);
    const wide = ground.map(widened);

    if (wide.some(box => [...boxes, ...others].some(other => boxesOverlap(box, other))) || shown.some(({ x, y }) => covers.some(box => inBox({ x, y }, box)))) {
      return false;
    }

    // The ground it takes up already: all it reaches into, but for tiles left open that it would shut now.
    const before = new Set(tilesIn(base).filter(tile => tileCover([base], tile) >= SOLID_COVER || tileCover(ground, tile) < SOLID_COVER).map(keyOf));
    const beside = new Set(others.flatMap(tilesIn).map(keyOf));
    const reached = new Map(wide.flatMap(tilesIn).map(tile => [keyOf(tile), tile]));
    const open = (tile: TTile): boolean => {
      const key = keyOf(tile);

      return before.has(key) || (laid(tile.x, tile.y) && !taken.has(key) && !beside.has(key));
    };

    return [...reached].every(([key, tile]) => {
      const { x, y } = tile;
      const reach = tileCover(ground, tile) >= SOLID_COVER ? AROUND.solid : AROUND.corner;

      return before.has(key) || spanTiles([x - reach, y - reach, x + reach, y + reach]).every(open);
    });
  };

  const props = fragment.props.map((placement) => {
    const parked = cars.get(placement);

    if (!parked || placement.askew) {
      return placement;
    }

    const random = diceFor(seed, ASKEW_SALT, Math.floor(parked.base.left), Math.floor(parked.base.top));
    const turn = random() < LEFT.straight ? 0 : (LEFT.least + random() * (MOST_TURN - LEFT.least)) * (random() < 0.5 ? -1 : 1);
    const other = random() < LEFT.about ? turnedAbout(parked.car) : null;
    const spec = other && catalog.get(other.prop);
    const image = spec ? imageAbout(spec, middleOf(parked)) : placement.image;
    const faced: TParked = other && spec ? { car: other, placement: { ...placement, name: other.prop, image }, base: propBase(spec, image)! } : parked;
    const left = turn === 0 ? null : wayToLeave(faced, turn, askew => fits(placement, parked.base, askew));

    if (left?.askew) {
      stands.set(placement, left.askew.ground);
    }

    return left ?? faced.placement;
  });

  return { ...fragment, props };
}
