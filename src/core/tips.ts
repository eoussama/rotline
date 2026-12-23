import type { TNullable } from "@eoussama/core";
import type { TDeed, TTipId, TTipScene, TTipSpec } from "../content/tips";

import { TIPS } from "../content/tips";



/**
 * The tips: the one up, the rest before the next, and those the player has learned.
 */
export interface TTips {
  readonly up: TNullable<TTipUp>;
  readonly rest: number;
  readonly learned: ReadonlySet<TTipId>;
}

/**
 * The tip that's up.
 */
export interface TTipUp {
  readonly tip: TTipSpec;
  /** How long it has been up, and how much longer it stays, in seconds */
  readonly seconds: number;
  readonly left: number;
  /** Whether the player did what it asks */
  readonly done: boolean;
}

/**
 * What keeps tips back.
 */
export interface TTipGate {
  /** Whether something else has the player's attention, such as a title or a call */
  readonly taken: boolean;
  /** Whether the fight is too hot to read in */
  readonly hot: boolean;
}

/**
 * How tips take turns, in seconds: how long each stays, at the least and more for each letter of it; how
 * long one is up at the least before doing what it asks ends it; how long it then stays with its tick;
 * how long one that no longer matters stays; and the rest between two, which is short for the basics and for
 * what stands right in front of the player.
 */
const PACE = { least: 4, letter: 0.06, glance: 1.2, ticked: 1, fading: 0.6, rest: 6, soon: 1.5 } as const;

/**
 * No tips yet, and none learned.
 */
export const NO_TIPS: TTips = { up: null, rest: 0, learned: new Set() };

/**
 * Finds the tip to show next: the first that matters now and hasn't been learned, the basics before any other.
 *
 * @param tips The tips
 * @param tips.learned Those learned
 * @param tips.rest The rest left before the next
 * @param scene What goes on around the player
 * @param hot Whether the fight is too hot to read in, but for what helps in it
 * @returns The tip, or `undefined` with none
 */
function nextTip({ learned, rest }: TTips, scene: TTipScene, hot: boolean): TTipSpec | undefined {
  const left = TIPS.filter(tip => !learned.has(tip.id));
  const basics = left.filter(tip => tip.basic);

  return (basics.length > 0 ? basics : left).find(({ basic = false, nearby = false, urgent = false, when }) => {
    const waited = rest <= (basic || nearby ? PACE.rest - PACE.soon : 0);

    return waited && (basic || urgent || !hot) && when(scene);
  });
}

/**
 * Lets time pass on the tips: one is up at a time, long enough to read, until the player does what it
 * asks or what it's about is behind them, with a rest before the next. One seen long enough to read is
 * learned, and never shown again.
 *
 * @param tips The tips
 * @param scene What goes on around the player
 * @param did What the player did just now
 * @param seconds The time passed
 * @param gate What keeps tips back
 * @returns The tips after it
 */
export function stepTips(tips: TTips, scene: TTipScene, did: ReadonlySet<TDeed>, seconds: number, gate: TTipGate): TTips {
  const { up, learned } = tips;

  if (!up) {
    const rest = Math.max(0, tips.rest - seconds);
    const next = gate.taken ? undefined : nextTip({ ...tips, rest }, scene, gate.hot);

    return next ? { ...tips, up: { tip: next, seconds: 0, left: PACE.least + PACE.letter * next.text.length, done: false }, rest: 0 } : { ...tips, rest };
  }

  const { tip } = up;
  const shown = up.seconds + seconds;
  const done = up.done || (tip.until !== undefined && did.has(tip.until));
  // What it asks for done, it stays a moment with its tick; what it's about left behind, it goes.
  const gone = tip.nearby === true && !done && !tip.when(scene);
  const ending = done && !up.done ? Math.max(PACE.glance - shown, 0) + PACE.ticked : gone ? PACE.fading : Infinity;
  const left = Math.min(up.left - seconds, ending);

  if (left > 0) {
    return { ...tips, up: { tip, seconds: shown, left, done } };
  }

  const read = done || shown >= PACE.least / 2;

  return { up: null, rest: PACE.rest, learned: read ? new Set([...learned, tip.id]) : learned };
}
