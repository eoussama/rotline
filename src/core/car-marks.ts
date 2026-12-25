import type { TNullable } from "@eoussama/core";
import type { TCarBody, TCarPanel } from "../content/vehicles";
import type { TCarBuild } from "./driving";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { pickOne, seededRandom } from "./random";
import { fromGround, UPRIGHT } from "./slant";
import { rotate } from "./vec";



/**
 * What a battered car is marked with: panels stove in, soot, and holes shot through it, in the order they're drawn.
 */
const KINDS = ["dent", "soot", "hole"] as const;

/**
 * A kind of mark.
 */
export type TMarkKind = typeof KINDS[number];

/**
 * A mark on a car's body.
 */
export interface TCarMark {
  readonly kind: TMarkKind;
  /** From which stage of wear on it's there, from 1 */
  readonly stage: number;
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
 * Where a mark shows on the screen, from the car's middle on the ground, in world units, and how much of it does: its
 * width, as a side turns away, and how solid it is as it's about to turn out of sight.
 */
export interface TMarkShown {
  readonly at: TVec;
  readonly width: number;
  readonly opacity: number;
}

/**
 * How many marks of each kind every stage of wear adds: on top of the car, on either side of it, and on its nose and
 * tail. Soot only spreads from the second stage on.
 */
const EACH: Readonly<Record<"top" | "side" | "end", Readonly<Record<TMarkKind, number>>>> = {
  top: { dent: 3, soot: 2, hole: 4 },
  side: { dent: 2, soot: 2, hole: 4 },
  end: { dent: 1, soot: 1, hole: 2 },
};
const SOOT_FROM = 2;

/**
 * How far a mark of each kind reaches from its middle, in world units, and how much flatter than wide it is.
 */
export const MARK_REACH: Readonly<Record<TMarkKind, { readonly least: number; readonly most: number; readonly flat: number }>> = {
  dent: { least: 5, most: 8, flat: 0.72 },
  soot: { least: 11, most: 17, flat: 0.62 },
  hole: { least: 1.4, most: 1.8, flat: 1 },
};

/**
 * How much of a side must face the viewer for what's on it to show, and for it to be solid, and the least of a mark's
 * width that's left of it.
 */
const FACES = { least: 0.12, solid: 0.45, width: 0.35 } as const;

/**
 * Picks a number between two, and far enough from either for what goes there, or right between them where there's no
 * room for it.
 *
 * @param random The dice
 * @param from The least
 * @param to The most
 * @param room How far from either to stay
 * @returns The number
 */
function within(random: TRandom, from: number, to: number, room: number): number {
  const share = random();

  return to - from <= room * 2 ? (from + to) / 2 : from + room + share * (to - from - room * 2);
}

/**
 * Works out every mark a car gets as it wears down, each stage's on top of those before. The same dice make the same
 * marks. None reaches past the panel it's on, or as little as can be, so none is drawn beside the car.
 *
 * @param body The car's body
 * @param size How long and wide it is
 * @param stages How many stages of wear there are
 * @param seed Its dice
 * @returns The marks, those drawn first ahead
 */
export function carMarks(body: TCarBody, size: TCarBuild["size"], stages: number, seed: number): TCarMark[] {
  const random = seededRandom(seed);
  const { tops, side, engine } = body;
  const marks: TCarMark[] = [];

  const add = (stage: number, where: keyof typeof EACH, place: (reach: number, tall: number) => Pick<TCarMark, "at" | "up" | "out">): void => {
    for (const kind of KINDS) {
      const { least, most, flat } = MARK_REACH[kind];

      for (let count = 0; count < (kind === "soot" && stage < SOOT_FROM ? 0 : EACH[where][kind]); count++) {
        const reach = within(random, least, most, 0);

        marks.push({ kind, stage, ...place(reach, (reach * flat) / UPRIGHT), reach, shape: random() });
      }
    }
  };

  for (let stage = 1; stage <= stages; stage++) {
    add(stage, "top", (reach) => {
      const { from, to, aside, low, high } = pickOne(tops, random) ?? side;

      return { at: { x: within(random, from, to, reach), y: within(random, -aside, aside, reach) }, up: (low + high) / 2, out: null };
    });

    for (const way of [-1, 1] as const) {
      const { from, to, aside, low, high }: TCarPanel = side;

      add(stage, "side", (reach, tall) => ({ at: { x: within(random, from, to, reach), y: aside * way }, up: within(random, low, high, tall), out: { x: 0, y: way } }));
      // As high as its hood, whichever end: a tail may be higher, but never lower.
      add(stage, "end", (reach, tall) => ({ at: { x: (size.length / 2) * way, y: within(random, -aside, aside, reach) }, up: within(random, low, Math.min(high, engine.up), tall), out: { x: way, y: 0 } }));
    }
  }

  return marks.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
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
  // What faces the viewer faces down the screen.
  const facing = out ? rotate(out, heading).y : 1;

  if (facing < FACES.least) {
    return null;
  }

  const { x, y } = fromGround(rotate(at, heading));

  return { at: { x, y: y - up * UPRIGHT }, width: Math.max(FACES.width, facing), opacity: Math.min(1, (facing - FACES.least) / (FACES.solid - FACES.least)) };
}
