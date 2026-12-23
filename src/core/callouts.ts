import type { TNullable } from "@eoussama/core";

import { isDefined } from "@eoussama/core";



/**
 * What a call is about, from what matters least up: hype for how the fight goes, such as a kill streak;
 * news of what's to come after the fight, such as something to unlock; word of the round, such as a goal
 * met; a reply to what the player just did, such as buying a perk; and an alarm, such as a life saved.
 */
export type TCallKind = "hype" | "news" | "word" | "reply" | "alarm";

/**
 * Something to call out in the middle of the screen.
 */
export interface TCall {
  readonly kind: TCallKind;
  readonly name: string;
  /** A line under it, if any */
  readonly detail: TNullable<string>;
  /** How big a moment it is, from 0 up */
  readonly tier: number;
  /** Its color, as CSS, or `null` for its tier's */
  readonly color: TNullable<string>;
  /** What it counts, such as a burst of kills: one that counts the same thing takes its place at once */
  readonly counts: TNullable<string>;
  /** Told as it comes on screen, to sound with it */
  readonly shown: TNullable<() => void>;
}

/**
 * A call in line: which one it is, and how long it has waited or been up.
 */
interface TPlaced {
  readonly id: number;
  readonly call: TCall;
  readonly seconds: number;
}

/**
 * The calls: the one on screen, those waiting their turn, and the rest before the next.
 */
export interface TCalls {
  readonly up: TNullable<TPlaced>;
  readonly waiting: readonly TPlaced[];
  readonly rest: number;
  /** How many there have been, which numbers each */
  readonly count: number;
  /** The last hype said: how big it was, and the seconds since */
  readonly hype: { readonly tier: number; readonly seconds: number };
}

/**
 * How the calls take turns.
 */
export interface TCallRules {
  /** Seconds every call stays up, and more for each letter there is to read, up to the most */
  readonly least: number;
  readonly letter: number;
  readonly most: number;
  /** Seconds hype stays up, which takes one look, and the least of them before what matters more takes over */
  readonly hype: number;
  readonly glance: number;
  /** Seconds of nothing between two calls */
  readonly rest: number;
  /** Seconds before hype that's no bigger than the last is said again */
  readonly repeat: number;
  /** Seconds each kind may wait before it's too late to say */
  readonly fresh: Readonly<Record<TCallKind, number>>;
}

/**
 * What keeps calls back.
 */
export interface TCallScene {
  /** Whether something else has the middle of the screen, such as a round's title */
  readonly taken: boolean;
  /** Whether the fight is too hot to read news in */
  readonly hot: boolean;
}

/**
 * The kinds of call, from what matters least up.
 */
const KINDS: readonly TCallKind[] = ["hype", "news", "word", "reply", "alarm"];

/**
 * No calls yet.
 */
export const NO_CALLS: TCalls = { up: null, waiting: [], rest: 0, count: 0, hype: { tier: -1, seconds: Infinity } };

/**
 * Works out how long a call stays up: long enough to read it.
 *
 * @param call The call
 * @param rules How calls take turns
 * @returns The seconds
 */
export function callSeconds(call: TCall, rules: TCallRules): number {
  return call.kind === "hype" ? rules.hype : Math.min(rules.most, rules.least + rules.letter * (call.name.length + (call.detail?.length ?? 0)));
}

/**
 * Tells whether hype is worth saying: it's bigger than the last, or the last was a while ago.
 *
 * @param calls The calls
 * @param tier How big it is
 * @param rules How calls take turns
 * @returns Whether to say it
 */
export function hypeDue(calls: TCalls, tier: number, rules: TCallRules): boolean {
  return tier > calls.hype.tier || calls.hype.seconds >= rules.repeat;
}

/**
 * Puts a call in line. One that counts what a call on screen or in line counts takes its place.
 *
 * @param calls The calls
 * @param call The new one
 * @returns The calls with it
 */
export function addCall(calls: TCalls, call: TCall): TCalls {
  const placed = { id: calls.count + 1, call, seconds: 0 };
  const same = (other: TNullable<TPlaced>): boolean => isDefined(call.counts) && other?.call.counts === call.counts;
  const next = { ...calls, count: placed.id, hype: call.kind === "hype" ? { tier: call.tier, seconds: 0 } : calls.hype };

  if (same(calls.up)) {
    call.shown?.();

    return { ...next, up: placed };
  }

  return { ...next, waiting: [...calls.waiting.filter(other => !same(other)), placed] };
}

/**
 * Finds the call to say next: what matters most, and of those the one that has waited longest.
 *
 * @param waiting The calls in line, oldest first
 * @param scene What keeps calls back
 * @returns The call, or `null`
 */
function nextCall(waiting: readonly TPlaced[], scene: TCallScene): TNullable<TPlaced> {
  return waiting
    .filter(({ call }) => !(scene.hot && call.kind === "news"))
    .reduce<TNullable<TPlaced>>((best, other) => !best || KINDS.indexOf(other.call.kind) > KINDS.indexOf(best.call.kind) ? other : best, null);
}

/**
 * Lets time pass on the calls: one is up at a time, long enough to read, with a rest before the next.
 * What waited too long goes unsaid. An alarm cuts in, as does what takes the middle of the screen, and
 * a call cut off before it could be read waits to be said again.
 *
 * @param calls The calls
 * @param seconds The time passed
 * @param scene What keeps calls back
 * @param rules How calls take turns
 * @returns The calls after it
 */
export function stepCalls(calls: TCalls, seconds: number, scene: TCallScene, rules: TCallRules): TCalls {
  const waiting = calls.waiting
    .map(placed => ({ ...placed, seconds: placed.seconds + seconds }))
    .filter(({ call, seconds: waited }) => waited <= rules.fresh[call.kind]);
  const hype = { ...calls.hype, seconds: calls.hype.seconds + seconds };
  const up = calls.up ? { ...calls.up, seconds: calls.up.seconds + seconds } : null;
  const next = scene.taken ? null : nextCall(waiting, scene);

  if (up) {
    const length = callSeconds(up.call, rules);
    const alarmed = next?.call.kind === "alarm" && up.call.kind !== "alarm";
    // Hype gives way to anything that matters more, once it's been seen.
    const outdone = up.call.kind === "hype" && isDefined(next) && next.call.kind !== "hype" && up.seconds >= rules.glance;

    if (!scene.taken && !alarmed && !outdone && up.seconds < length) {
      return { ...calls, up, waiting, hype };
    }

    const cut = up.call.kind !== "hype" && up.seconds < length / 2;

    return { ...calls, up: null, waiting: cut ? [{ ...up, call: { ...up.call, shown: null }, seconds: 0 }, ...waiting] : waiting, rest: alarmed ? 0 : rules.rest, hype };
  }

  const rest = Math.max(0, calls.rest - seconds);

  if (rest > 0 || !next) {
    return { ...calls, waiting, rest, hype };
  }

  next.call.shown?.();

  return { ...calls, up: { ...next, seconds: 0 }, waiting: waiting.filter(other => other !== next), rest, hype };
}
