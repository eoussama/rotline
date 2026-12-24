import type { TNullable } from "@eoussama/core";
import type { TMeans } from "../content/versus";



/**
 * One line of the kill feed: whoever did it, by seat, or `null` for nobody, with what, and to whom.
 */
export interface TFeedLine {
  readonly id: number;
  readonly by: TNullable<number>;
  readonly seat: number;
  readonly means: TNullable<TMeans>;
  /** Seconds it's been up */
  readonly age: number;
}

/**
 * How many lines are up at most, how long each is, and how long before that it starts to leave, in seconds.
 */
export const FEED = { most: 4, seconds: 5.5, leaves: 0.4 } as const;

/**
 * Adds a line to the feed. The oldest make room for it.
 *
 * @param feed The feed, oldest first
 * @param fall Who fell, to whom, and how
 * @returns The feed with it
 */
export function addFall(feed: readonly TFeedLine[], fall: Pick<TFeedLine, "by" | "seat" | "means">): readonly TFeedLine[] {
  const { by, seat, means } = fall;

  return [...feed, { id: (feed.at(-1)?.id ?? 0) + 1, by, seat, means, age: 0 }].slice(-FEED.most);
}

/**
 * Moves the feed along: a line that's been up long enough goes.
 *
 * @param feed The feed
 * @param seconds The seconds that passed
 * @returns The feed after them
 */
export function stepFeed(feed: readonly TFeedLine[], seconds: number): readonly TFeedLine[] {
  return feed.length === 0 ? feed : feed.map(line => ({ ...line, age: line.age + seconds })).filter(({ age }) => age < FEED.seconds);
}
