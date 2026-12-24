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
  /** How much longer it stays, in seconds */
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
 * How tips take turns, in seconds: how long it takes to notice one and look back up from it, and to read
 * each letter with a game going on; how long each stays at the least; how long one stays once it's ticked;
 * and the rest between two, which is short for the basics and for what stands right in front of the player.
 */
const PACE = { notice: 3, letter: 0.09, least: 6, ticked: 2, rest: 6, soon: 1.5 } as const;

/**
 * The characters of Chinese, Japanese and Korean, each of which says and takes about as much as two letters.
 */
const DENSE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;

/**
 * No tips yet, and none learned.
 */
export const NO_TIPS: TTips = { up: null, rest: 0, learned: new Set() };

/**
 * Works out how long a tip takes to read at an easy pace, however the player's device has it worded.
 *
 * @param tip The tip
 * @param tip.text What it says
 * @param tip.touch What it says by touch
 * @param tip.pad What it says on a gamepad
 * @returns The seconds
 */
export function readingTime({ text, touch = "", pad = "" }: Pick<TTipSpec, "text" | "touch" | "pad">): number {
  const letters = Math.max(...[text, touch, pad].map(words => words.length + (words.match(DENSE)?.length ?? 0)));

  return Math.max(PACE.least, PACE.notice + PACE.letter * letters);
}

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
 * Lets time pass on the tips: one is up at a time, always for as long as it takes to read, whether the
 * player does what it asks at once or walks away from what it's about, with a rest before the next. While
 * something else has their attention, its time waits. Once it has been up that long it's learned, and never
 * shown again.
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

    return next ? { ...tips, up: { tip: next, left: readingTime(next), done: false }, rest: 0 } : { ...tips, rest };
  }

  const { tip } = up;
  const done = up.done || (tip.until !== undefined && did.has(tip.until));
  // Ticked right at its end, it stays a moment more, so the tick is seen.
  const left = Math.max(up.left - (gate.taken ? 0 : seconds), done && !up.done ? PACE.ticked : 0);

  return left > 0 ? { ...tips, up: { tip, left, done } } : { up: null, rest: PACE.rest, learned: new Set([...learned, tip.id]) };
}
