import type { TNullable } from "@eoussama/core";
import type { Engine, TestClock } from "excalibur";

import { tryCatchSync } from "@eoussama/core";



/**
 * How often the game goes on while its page is hidden, in milliseconds. Browsers draw nothing then, and slow a
 * page's own timers down to one a second, but leave a worker's as they are.
 */
const BEAT = 33;

/**
 * The most a step makes up for, in milliseconds, when the page was held up for longer.
 */
const MOST = 100;

/**
 * All the worker does: says when it's time for another step, for as long as it's there.
 */
const METRONOME = `setInterval(() => postMessage(0), ${BEAT});`;

/**
 * Keeps the game going while its page is hidden, for the others who play in it: browsers stop drawing hidden pages,
 * which is what drives the game otherwise.
 */
export class Backstage {
  readonly #engine: Engine;
  /** Whether it still has to go on, asked before each step */
  readonly #wanted: () => boolean;
  #metronome: TNullable<Worker> = null;

  /**
   * Readies it for a game.
   *
   * @param engine The engine object
   * @param wanted Whether the game has to go on out of sight, asked before each step
   */
  constructor(engine: Engine, wanted: () => boolean) {
    this.#engine = engine;
    this.#wanted = wanted;
  }

  /**
   * Has the game go on out of sight from now on if it has to, or go back to going on as it's drawn.
   */
  check(): void {
    const wanted = this.#wanted();

    if (wanted && !this.#metronome) {
      this.#start();
    }
    else if (!wanted && this.#metronome) {
      this.#metronome.terminate();
      this.#metronome = null;
      this.#engine.debug.useStandardClock();
    }
  }

  /**
   * Takes the clock over, a step for each beat of the worker.
   */
  #start(): void {
    const source = URL.createObjectURL(new Blob([METRONOME], { type: "text/javascript" }));
    // Without a worker the game stands still, and someone else takes it over.
    const [, metronome] = tryCatchSync(() => new Worker(source));

    URL.revokeObjectURL(source);

    if (!metronome) {
      return;
    }

    const clock: TestClock = this.#engine.debug.useTestClock();
    let last = performance.now();

    this.#metronome = metronome;
    metronome.addEventListener("message", () => {
      const now = performance.now();

      this.check();

      if (this.#metronome === metronome) {
        clock.step(Math.min(MOST, Math.max(1, now - last)));
        last = now;
      }
    });
  }
}
