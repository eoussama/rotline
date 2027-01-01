import type { TNullable } from "@eoussama/core";
import type { TGround } from "../core/fragment";
import type { TStreets } from "./atlas";
import type { TPixels } from "./canvas";

import { tryCatchSync } from "@eoussama/core";

import { shelf } from "../fx/shelf";



/**
 * Where the worker finds the street pieces' image, and how its tiles are laid out.
 */
export interface TPiecesAt extends Omit<TStreets, "image"> {
  readonly url: string;
}

/**
 * A cell's ground for the worker to paint, and the street pieces to paint it with.
 */
export interface TGroundAsked {
  readonly id: number;
  readonly ground: TGround;
  readonly pieces: TPiecesAt;
}

/**
 * What the worker has to show for it: its pixels, or `null` if it couldn't paint it.
 */
export interface TGroundPainted {
  readonly id: number;
  readonly pixels: TNullable<TPixels>;
}

/**
 * How many cells the worker is asked for at once: enough to never wait for the next, and few enough that what's wanted
 * most doesn't wait behind the rest.
 */
const AT_ONCE = 3;

/**
 * Paints ground away from the page, in a worker, so the game goes on meanwhile: a cell takes a good part of a frame,
 * and a town that grows a few dozen of them.
 */
class SidePainter {
  #worker: TNullable<Worker> = null;
  /** Whether it has failed, after which everything's painted on the page */
  #failed = false;
  /** Who waits for each cell it was asked for */
  readonly #waiting = new Map<number, (pixels: TNullable<TPixels>) => void>();
  #asked = 0;

  /**
   * Whether anything can be painted away from the page here at all.
   *
   * @returns Whether it can
   */
  get works(): boolean {
    return !this.#failed && "Worker" in globalThis && "OffscreenCanvas" in globalThis && shelf.hangs;
  }

  /**
   * Whether it has its hands full.
   *
   * @returns Whether it has
   */
  get busy(): boolean {
    return this.#waiting.size >= AT_ONCE;
  }

  /**
   * Paints a cell's ground.
   *
   * @param ground The cell's ground
   * @param streets The streets tileset
   * @returns Its pixels, or `null` if it couldn't
   */
  async paint(ground: TGround, streets: TStreets): Promise<TNullable<TPixels>> {
    // Some pages aren't let have a worker, such as one shown inside another's.
    const [, worker] = tryCatchSync(() => this.#worker ??= this.#start());

    if (!worker) {
      this.#stop();

      return null;
    }

    const { image, tile, columns } = streets;
    const asked: TGroundAsked = { id: this.#asked++, ground, pieces: { url: image.src, tile, columns } };

    return new Promise((resolve) => {
      this.#waiting.set(asked.id, resolve);
      worker.postMessage(asked);
    });
  }

  /**
   * Starts the worker.
   *
   * @returns It
   */
  #start(): Worker {
    const worker = new Worker(new URL("./ground-worker.ts", import.meta.url), { type: "module" });

    worker.addEventListener("message", ({ data: { id, pixels } }: MessageEvent<TGroundPainted>) => {
      const done = this.#waiting.get(id);

      this.#waiting.delete(id);
      done?.(pixels);

      if (!pixels) {
        this.#stop();
      }
    });
    worker.addEventListener("error", () => this.#stop());

    return worker;
  }

  /**
   * Gives up on the worker, and tells everyone who waits.
   */
  #stop(): void {
    const waiting = [...this.#waiting.values()];

    this.#failed = true;
    this.#worker?.terminate();
    this.#worker = null;
    this.#waiting.clear();
    waiting.forEach(done => done(null));
  }
}

/**
 * Who paints the ground away from the page.
 */
export const sidePainter = new SidePainter();
