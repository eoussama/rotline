import type { TCompanion } from "../content/companions";
import type { TVec } from "./vec";

import { add, distance, length, normalize, offset, scale, sub, wayOf, ZERO } from "./vec";



/**
 * Something standing or lying somewhere.
 */
interface TPlaced {
  readonly pos: TVec;
}

/**
 * What a companion sees when it makes up its mind.
 */
export interface TCompanionView<Z extends TPlaced, D extends TPlaced> {
  /** Where it is, where its owner is, and where by them its own place is */
  readonly at: TVec;
  readonly owner: TVec;
  readonly post: TVec;
  /** Whether it's settled by its owner already */
  readonly settled: boolean;
  /** The zombies it could bite: none while it has only just bitten one, or stays out of trouble */
  readonly zombies: readonly Z[];
  /** What lies about for it to bring */
  readonly drops: readonly D[];
  /** Whether nothing's in the way from where it is to a position */
  readonly clear: (to: TVec) => boolean;
}

/**
 * What a companion does next: bite a zombie, bring a drop, come along with its owner, settle by
 * them, or turn up at their side when it's been left behind.
 */
export type TErrand<Z extends TPlaced, D extends TPlaced>
  = | { readonly kind: "bite"; readonly target: Z }
    | { readonly kind: "fetch"; readonly target: D }
    | { readonly kind: "heel" }
    | { readonly kind: "settle" }
    | { readonly kind: "lost" };

/**
 * Finds the thing nearest to a companion that it has a clear way to, among those close enough to
 * its owner.
 *
 * @param things The things
 * @param view What it sees
 * @param reach How far from its owner still counts
 * @returns The thing, if there's one
 */
function nearestClear<T extends TPlaced>(things: readonly T[], view: Pick<TCompanionView<TPlaced, TPlaced>, "at" | "owner" | "clear">, reach: number): T | undefined {
  return things
    .filter(thing => distance(thing.pos, view.owner) <= reach)
    .sort((a, b) => distance(a.pos, view.at) - distance(b.pos, view.at))
    .find(thing => view.clear(thing.pos));
}

/**
 * Decides what a companion does next. A zombie near its owner comes first, then what lies about
 * for it to bring, and with nothing to do it stays by its owner.
 *
 * @param companion The companion
 * @param view What it sees
 * @returns Its errand
 */
export function errandOf<Z extends TPlaced, D extends TPlaced>(companion: TCompanion, view: TCompanionView<Z, D>): TErrand<Z, D> {
  if (distance(view.at, view.owner) > companion.lost) {
    return { kind: "lost" };
  }

  const zombie = nearestClear(view.zombies, view, companion.bite.guard);

  if (zombie) {
    return { kind: "bite", target: zombie };
  }

  const drop = nearestClear(view.drops, view, companion.fetch);

  if (drop) {
    return { kind: "fetch", target: drop };
  }

  return { kind: distance(view.at, view.post) > (view.settled ? companion.heel.far : companion.heel.near) ? "heel" : "settle" };
}

/**
 * How far from its owner each one of a pack past the first has its place, in world units, and how far round from the
 * last one's.
 */
const POST = { gap: 34, turn: Math.PI * 0.62, from: Math.PI * 0.8 } as const;

/**
 * Finds the side of its owner one of a pack is on.
 *
 * @param slot Which it is, from 0
 * @returns The way there from them, in radians
 */
export function sideOf(slot: number): number {
  return POST.from + slot * POST.turn;
}

/**
 * Finds where one of a pack has its place by its owner: the first one right by them, the rest around them.
 *
 * @param slot Which it is, from 0
 * @returns How far off them, and which way
 */
export function postOf(slot: number): TVec {
  return slot === 0 ? ZERO : offset(ZERO, sideOf(slot), POST.gap);
}

/**
 * Checks whether a companion stays out of trouble: from when it has little left, till it's had time to get over that.
 *
 * @param companion The companion
 * @param share How much it has left, from 0 to 1
 * @param wary Whether it did till now
 * @returns Whether it does
 */
export function isWary(companion: Pick<TCompanion, "wary">, share: number, wary: boolean): boolean {
  const { from, to } = companion.wary;

  return share < (wary ? to : from);
}

/**
 * Finds which way one of a pack shifts off the others it stands in, so each has ground of its own.
 *
 * @param slot Which it is, from 0
 * @param at Where it is
 * @param others Where the others of its pack are
 * @param gap How far apart they keep
 * @returns How far it shifts, half the way each
 */
export function makeRoom(slot: number, at: TVec, others: readonly TVec[], gap: number): TVec {
  return others.reduce((sum, other) => {
    const away = sub(at, other);
    const near = length(away);

    // Right on top of each other, each goes its own way.
    return near >= gap ? sum : add(sum, scale(near > 0 ? normalize(away) : wayOf(slot * POST.turn), (gap - near) / 2));
  }, ZERO);
}

/**
 * Works out how fast a companion goes: flat out on an errand, and easing off as it comes up to its
 * place, so it settles by its owner rather than running into them.
 *
 * @param companion The companion
 * @param errand What it's doing
 * @param away How far it is from its place by its owner
 * @returns Its pace, in pixels a second
 */
export function paceOf(companion: TCompanion, errand: TErrand<TPlaced, TPlaced>["kind"], away: number): number {
  const { pace, heel } = companion;

  switch (errand) {
    case "bite":

    case "fetch":
      return pace.run;

    case "heel":
      return Math.min(pace.run, Math.max(pace.trot, (away - heel.near) * 4));

    case "settle":

    case "lost":
      return 0;
  }
}
