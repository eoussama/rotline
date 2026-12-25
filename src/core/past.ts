import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";



/**
 * How long where everything stood is remembered, in milliseconds.
 */
const REMEMBERED = 450;

/**
 * How things were at one moment, by what tells each from the others.
 */
interface TMoment<T> {
  readonly time: number;
  readonly things: ReadonlyMap<number, T>;
}

/**
 * How things were over the last moments, for what those do who see them late: over a network everything is seen a
 * moment after it was so.
 */
export class Moments<T> {
  /** The moments, newest last */
  readonly #moments: TMoment<T>[] = [];

  /**
   * Remembers how things are now.
   *
   * @param things How each is, by what tells it from the others
   * @param now The time, in milliseconds
   */
  remember(things: ReadonlyMap<number, T>, now = performance.now()): void {
    while (this.#moments[0] && now - this.#moments[0].time >= REMEMBERED) {
      this.#moments.shift();
    }

    this.#moments.push({ time: now, things });
  }

  /**
   * Forgets it all.
   */
  forget(): void {
    this.#moments.length = 0;
  }

  /**
   * Finds how things were a while ago, or as long ago as is remembered.
   *
   * @param lag How long ago, in milliseconds
   * @param now The time, in milliseconds
   * @returns How each was, or `null` with nothing to go back to
   */
  at(lag: number, now = performance.now()): TNullable<ReadonlyMap<number, T>> {
    const moment = lag > 0 ? this.#moments.findLast(({ time }) => time <= now - lag) ?? this.#moments[0] : null;

    return moment?.things ?? null;
  }
}

/**
 * Something that moves and can be put back where it was.
 */
export interface TMoving {
  /** What tells it from the others, for as long as it's the same one */
  readonly tag: number;
  readonly pos: TVec & { readonly setTo: (x: number, y: number) => void };
}

/**
 * Where things stood over the last moments, for the shots of those who see them late: what's hit on a player's screen
 * has to count.
 */
export class Past {
  readonly #moments = new Moments<TVec>();

  /**
   * Remembers where things stand now.
   *
   * @param things The things
   * @param now The time, in milliseconds
   */
  remember(things: readonly TMoving[], now = performance.now()): void {
    this.#moments.remember(new Map(things.map(({ tag, pos: { x, y } }) => [tag, { x, y }])), now);
  }

  /**
   * Forgets it all, for a new run.
   */
  forget(): void {
    this.#moments.forget();
  }

  /**
   * Puts things back where they stood a while ago, or as long ago as is remembered.
   *
   * @param lag How long ago, in milliseconds
   * @param things The things, of which those that weren't there yet stay put
   * @param now The time, in milliseconds
   * @returns What puts them where they really are again, or `null` when they were never moved
   */
  goBack(lag: number, things: readonly TMoving[], now = performance.now()): TNullable<() => void> {
    const spots = this.#moments.at(lag, now);

    if (!spots) {
      return null;
    }

    const moved = things.flatMap((thing) => {
      const { tag, pos } = thing;
      const then = spots.get(tag);
      const real = { x: pos.x, y: pos.y };

      if (!then) {
        return [];
      }

      pos.setTo(then.x, then.y);

      return [{ thing, tag, real, then }];
    });

    return () => {
      for (const { thing, tag, real, then } of moved) {
        const { pos } = thing;

        // Whatever moved it meanwhile moves it from where it really is, unless it's become another since.
        if (thing.tag === tag) {
          pos.setTo(real.x + pos.x - then.x, real.y + pos.y - then.y);
        }
      }
    };
  }
}
