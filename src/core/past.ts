import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";



/**
 * How long where everything stood is remembered, in milliseconds.
 */
const REMEMBERED = 450;

/**
 * Something that moves and can be put back where it was.
 */
export interface TMoving {
  /** What tells it from the others, for as long as it's the same one */
  readonly tag: number;
  readonly pos: TVec & { readonly setTo: (x: number, y: number) => void };
}

/**
 * Where everything stood at one moment, by what tells each from the others.
 */
interface TMoment {
  readonly time: number;
  readonly spots: ReadonlyMap<number, TVec>;
}

/**
 * Where things stood over the last moments, for the shots of those who see them late: over a network everything is
 * seen a moment after it was so, and what's hit on a player's screen has to count.
 */
export class Past {
  /** The moments, newest last */
  #moments: readonly TMoment[] = [];

  /**
   * Remembers where things stand now.
   *
   * @param things The things
   * @param now The time, in milliseconds
   */
  remember(things: readonly TMoving[], now = performance.now()): void {
    const spots = new Map(things.map(({ tag, pos: { x, y } }) => [tag, { x, y }]));

    this.#moments = [...this.#moments.filter(({ time }) => now - time < REMEMBERED), { time: now, spots }];
  }

  /**
   * Forgets it all, for a new run.
   */
  forget(): void {
    this.#moments = [];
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
    const moment = lag > 0 ? this.#moments.findLast(({ time }) => time <= now - lag) ?? this.#moments[0] : null;

    if (!moment) {
      return null;
    }

    const moved = things.flatMap((thing) => {
      const { tag, pos } = thing;
      const then = moment.spots.get(tag);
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
