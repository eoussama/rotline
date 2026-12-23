import type { TWeatherId } from "../content/weather";
import type { TRandom } from "./random";

import { WEATHERS } from "../content/weather";
import { pickBy } from "./random";
import { diceFor } from "./seed";



/**
 * Sets the weather's dice apart from the town's and the run's, so it changes neither.
 */
const WEATHER_SALT = 11;

/**
 * Finds a town's weather: always the same for a seed.
 *
 * @param seed The town's seed
 * @returns The weather
 */
export function weatherOf(seed: number): TWeatherId {
  return pickBy(Object.values(WEATHERS), ({ weight }) => weight, diceFor(seed, WEATHER_SALT))?.id ?? "clear";
}

/**
 * How lightning stands.
 */
export interface TLightning {
  /** Seconds since the last bolt */
  readonly since: number;
  /** Seconds until the next */
  readonly next: number;
}

/**
 * Lightning yet to strike: the first waits a moment, so a run doesn't open on it.
 */
export const NO_LIGHTNING: TLightning = { since: Infinity, next: 6 };

/**
 * A bolt's two flashes: when each starts, in seconds, how bright it is and how fast it fades.
 */
const FLASHES = [{ at: 0, glow: 1, fade: 7 }, { at: 0.17, glow: 0.8, fade: 2.2 }] as const;

/**
 * Finds how bright a bolt lights the town: a flash, a flicker right after it, then dark.
 *
 * @param since Seconds since it struck
 * @returns How bright, from 0 to 1
 */
export function boltGlow(since: number): number {
  return Math.max(0, ...FLASHES.map(({ at, glow, fade }) => (since >= at ? glow - (since - at) * fade : 0)));
}

/**
 * Moves lightning on by a frame.
 *
 * @param lightning How it stands
 * @param every Seconds between bolts, at random up to twice this
 * @param seconds The time passed
 * @param random The random generator
 * @returns How it stands now: struck just now with nothing gone by since
 */
export function stepLightning(lightning: TLightning, every: number, seconds: number, random: TRandom): TLightning {
  return lightning.next <= seconds
    ? { since: 0, next: every * (1 + random()) }
    : { since: lightning.since + seconds, next: lightning.next - seconds };
}
