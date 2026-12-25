import type { TNullable } from "@eoussama/core";
import type { TCarSpot } from "../content/vehicles";
import type { TCarBuild } from "./driving";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { pickOne, seededRandom } from "./random";
import { fromGround, UPRIGHT } from "./slant";
import { closest, distance, rotate, scale, sub } from "./vec";



/**
 * The sides of a car, its top among them, as whoever sits at its wheel has them.
 */
export const CAR_FACES = ["top", "right", "left", "front", "back"] as const;

/**
 * A side of a car.
 */
export type TCarFace = typeof CAR_FACES[number];

/**
 * A spot on a car's outside that a mark can go on, in world units, and how far one there may reach from its middle.
 */
export interface TMarkSpot extends TCarSpot {
  readonly face: TCarFace;
  readonly room: number;
}

/**
 * A spot as the sprite baker saves it: which side it's on, where, and how much room there is.
 */
export type TSpotRow = [face: number, x: number, y: number, up: number, room: number];

/**
 * What a car is marked with, in the order it's drawn: panels stove in and soot as it wears, whatever wears it, and a
 * hole for each bullet that went into it.
 */
export type TMarkKind = "dent" | "soot" | "hole";

/**
 * A mark on a car's body.
 */
export interface TCarMark {
  readonly kind: TMarkKind;
  /** Where on the car it is: over the ground from its middle, with its front along x, and how high up */
  readonly at: TVec;
  readonly up: number;
  /** Which way the side it's on faces, or `null` for the top */
  readonly out: TNullable<TVec>;
  /** How far it reaches from its middle, in world units */
  readonly reach: number;
  /** Which of its kind's shapes it has, from 0 up to 1 */
  readonly shape: number;
}

/**
 * A bullet that a car stopped.
 */
export interface TBulletIn {
  /** Where it was stopped, which is a little way in */
  readonly at: TVec;
  /** The way it flew */
  readonly way: TVec;
}

/**
 * A mark that comes with wear, and from which stage of it on it's there, from 1.
 */
export interface TWearMark extends TCarMark {
  readonly stage: number;
}

/**
 * Where a mark shows on the screen, from the car's middle on the ground, in world units, and how much of it does: its
 * width, as a side turns away, and how solid it is as it's about to turn out of sight.
 */
export interface TMarkShown {
  readonly at: TVec;
  readonly width: number;
  readonly opacity: number;
}

/**
 * How many marks of each kind every stage of wear from some stage on adds to each side of a car, those drawn first
 * ahead. Soot only spreads from the second on.
 */
const EACH: readonly { readonly kind: "dent" | "soot"; readonly from: number; readonly sides: Readonly<Record<TCarFace, number>> }[] = [
  { kind: "dent", from: 1, sides: { top: 3, right: 2, left: 2, front: 1, back: 1 } },
  { kind: "soot", from: 2, sides: { top: 2, right: 1, left: 1, front: 1, back: 1 } },
];

/**
 * How far a mark of each kind reaches from its middle, in world units, and how much flatter than wide it's drawn.
 */
export const MARK_REACH: Readonly<Record<TMarkKind, { readonly least: number; readonly most: number; readonly flat: number }>> = {
  dent: { least: 4.5, most: 8, flat: 0.72 },
  soot: { least: 6, most: 17, flat: 0.62 },
  hole: { least: 1.4, most: 1.8, flat: 1 },
};

/**
 * How far from its spot a hole may be at most, in world units, so that no two cars are shot through alike.
 */
const STRAYS = 2.5;

/**
 * How much of a side must face the viewer for what's on it to show, and for it to be solid, and the least of a mark's
 * width that's left of it.
 */
const FACING = { least: 0.12, solid: 0.45, width: 0.35 } as const;

/**
 * Which way each side of a car faces, over the ground, or `null` for its top.
 */
const OUT: Readonly<Record<TCarFace, TNullable<TVec>>> = { top: null, right: { x: 0, y: 1 }, left: { x: 0, y: -1 }, front: { x: 1, y: 0 }, back: { x: -1, y: 0 } };

/**
 * How many holes in a row go into the side of a car that shows best before one goes into the other, of the side that
 * was shot and its top.
 */
const IN_A_ROW = 2;

/**
 * Puts a mark on a car, on or about a spot, never past the room there is around that.
 *
 * @param spot The spot
 * @param kind What kind it is
 * @param random The dice
 * @param strays How far from the spot it may be at most
 * @returns The mark
 */
function markOn(spot: TMarkSpot, kind: TMarkKind, random: TRandom, strays = Infinity): TCarMark {
  const { face, x, y, up, room } = spot;
  const { least, most } = MARK_REACH[kind];
  const reach = Math.min(room, least + random() * (most - least));
  const off = rotate({ x: Math.sqrt(random()) * Math.min(strays, room - reach), y: 0 }, random() * Math.PI * 2);
  const out = OUT[face];
  // Across its side one way, and on top the other way over the ground, or else up and down.
  const at = !out ? { x: x + off.x, y: y + off.y } : out.x === 0 ? { x: x + off.x, y } : { x, y: y + off.x };

  return { kind, at, up: out ? up + off.y : up, out, reach, shape: random() };
}

/**
 * Works out every dent and all the soot a car gets as it wears down, each stage's on top of those before. The same dice
 * make the same marks.
 *
 * @param spots The spots on it that marks go on
 * @param stages How many stages of wear there are
 * @param seed Its dice
 * @returns The marks, those drawn first ahead
 */
export function wearMarks(spots: readonly TMarkSpot[], stages: number, seed: number): TWearMark[] {
  const random = seededRandom(seed);

  const marks: TWearMark[] = [];

  for (const { kind, from, sides } of EACH) {
    for (let stage = from; stage <= stages; stage++) {
      for (const face of CAR_FACES) {
        const fit = spots.filter(spot => spot.face === face && spot.room >= MARK_REACH[kind].least);

        for (let count = 0; count < sides[face]; count++) {
          const spot = pickOne(fit, random);

          if (spot) {
            marks.push({ ...markOn(spot, kind, random), stage });
          }
        }
      }
    }
  }

  return marks;
}

/**
 * Works out every hole that can be shot through a car, one about each spot. The same dice make the same holes.
 *
 * @param spots The spots on it that marks go on
 * @param seed Its dice
 * @returns The holes, one for each spot
 */
export function holeMarks(spots: readonly TMarkSpot[], seed: number): TCarMark[] {
  const random = seededRandom(seed);

  return spots.map(spot => markOn(spot, "hole", random, STRAYS));
}

/**
 * Tells which of the holes that can be shot through a car are there.
 *
 * @param holes Those there are, the first counted as 1, the next as 2, then 4 and so on
 * @param index Which one
 * @returns Whether it's there
 */
export function isShot(holes: number, index: number): boolean {
  return Math.floor(holes / 2 ** index) % 2 === 1;
}

/**
 * Finds how squarely something on a car faces the viewer.
 *
 * @param out Which way it faces, over the ground, as whoever sits in the car has it, or `null` for up
 * @param heading The way the car points, over the ground, in radians
 * @returns How squarely, from 1, straight at them, to -1, straight away
 */
function facingOf(out: TNullable<TVec>, heading: number): number {
  // What faces the viewer faces down the screen.
  return out ? rotate(out, heading).y : 1;
}

/**
 * Finds where a bullet came into a car, back along the way it flew.
 *
 * @param bullet The bullet, over the ground from the car's middle, with its front along x
 * @param size How long and wide the car is
 * @returns The side it came through, and where
 */
function cameIn(bullet: TBulletIn, size: TCarBuild["size"]): { readonly face: TCarFace; readonly at: TVec } {
  const { at, way } = bullet;
  // How far back it crossed the line of either of the sides it could have come through: the nearer one is where it came in.
  const along = (at.x * Math.sign(way.x) + size.length / 2) / Math.abs(way.x);
  const across = (at.y * Math.sign(way.y) + size.width / 2) / Math.abs(way.y);
  const face = along < across ? (way.x > 0 ? "back" : "front") : way.y > 0 ? "left" : "right";

  return { face, at: sub(at, scale(way, Math.min(along, across))) };
}

/**
 * Has a bullet that went into a car leave a hole: in the side it came from, or on top, as near to where it hit as there's
 * still a spot for one. Most go where they show, so few go into a side that faces away.
 *
 * @param spots The spots on it that marks go on
 * @param holes The holes there are
 * @param bullet The bullet, over the ground from the car's middle, with its front along x
 * @param size How long and wide the car is
 * @param heading The way it points, over the ground, in radians
 * @returns The holes there are then, the same once it's riddled there
 */
export function shotThrough(spots: readonly TMarkSpot[], holes: number, bullet: TBulletIn, size: TCarBuild["size"], heading: number): number {
  const { face, at } = cameIn(bullet, size);
  const made = spots.filter((_, index) => isShot(holes, index)).length;
  const shows = facingOf(OUT[face], heading) >= FACING.least;
  const either = made % (IN_A_ROW + 1) === IN_A_ROW;
  const on = shows !== either ? [face, "top"] : ["top", face];

  for (const side of on) {
    const free = spots.map((spot, index) => ({ spot, index })).filter(({ spot, index }) => spot.face === side && !isShot(holes, index));
    const nearest = closest(free, ({ spot }) => distance(spot, at), Infinity);

    if (nearest) {
      return holes + 2 ** nearest.item.index;
    }
  }

  return holes;
}

/**
 * Finds where a mark shows as its car points some way.
 *
 * @param mark The mark
 * @param heading The way the car points, over the ground, in radians
 * @returns Where, or `null` while it's on a side that faces away
 */
export function showMark(mark: TCarMark, heading: number): TNullable<TMarkShown> {
  const { at, up, out } = mark;
  const facing = facingOf(out, heading);

  if (facing < FACING.least) {
    return null;
  }

  const { x, y } = fromGround(rotate(at, heading));

  return { at: { x, y: y - up * UPRIGHT }, width: Math.max(FACING.width, facing), opacity: Math.min(1, (facing - FACING.least) / (FACING.solid - FACING.least)) };
}
