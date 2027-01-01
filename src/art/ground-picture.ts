import type { TNullable } from "@eoussama/core";
import type { Actor, ExcaliburGraphicsContext } from "excalibur";
import type { TPixels } from "./canvas";

import { Canvas } from "excalibur";

import { closest } from "../core/vec";
import { shelf } from "../fx/shelf";
import { sidePainter } from "./side-painter";
import { inScene } from "./stage";



/**
 * How many cells' ground stays painted, this town's and earlier ones': more than any screen shows at once, and no more
 * than a phone has room for.
 */
const PAINTED_KEPT = 192;

/**
 * How long ago a cell's ground was last drawn before its picture can go, in milliseconds: none that's on screen does.
 */
const OUT_OF_SIGHT = 1000;

/**
 * The cells' ground that's painted, by cell and piece.
 */
const PAINTED = new Map<string, GroundPicture>();

/**
 * The ground that's wanted and not painted yet, in the order it was asked for.
 */
const UNPAINTED = new Set<GroundPicture>();

/**
 * How many towns were left, to tell whether ground that comes back painted is still wanted.
 */
let left = 0;

/**
 * A cell's ground, painted once and kept until too many others are, if it's out of sight by then. It's painted again
 * once it's wanted again.
 */
export class GroundPicture extends Canvas {
  /** Who shows it in the town there is now */
  shownBy: TNullable<Actor> = null;
  readonly #key: string;
  readonly #aside: () => Promise<TNullable<TPixels>>;
  /** When it was last wanted, painted or drawn, in milliseconds */
  #seen = 0;
  /** Whether it's being painted away from the page */
  #coming = false;

  /**
   * Lays a cell's ground, not painted yet.
   *
   * @param key What tells it from any other ground
   * @param size How wide and tall it is, in pixels
   * @param draw Paints it on the page
   * @param aside Paints it away from the page
   */
  constructor(key: string, size: number, draw: (context: CanvasRenderingContext2D) => void, aside: () => Promise<TNullable<TPixels>>) {
    super({ width: size, height: size, cache: true, draw });
    this.#key = key;
    this.#aside = aside;
  }

  /**
   * Whether it's in the scene, in view or just past it. It can't go then: it's only wanted again as it comes into the
   * scene, so it would be painted the moment it's seen.
   *
   * @returns Whether it is
   */
  get #near(): boolean {
    return this.shownBy !== null && inScene(this.shownBy);
  }

  /**
   * Keeps it from going while it's about to be seen, and has it painted before long if it isn't.
   */
  want(): void {
    this.#seen = performance.now();

    if (this.dirty && !this.#coming) {
      UNPAINTED.add(this);
    }
  }

  /**
   * Has it painted away from the page, unless it has to be painted on it before that's done.
   *
   * @returns When it is, or couldn't be
   */
  async paintAside(): Promise<void> {
    const town = left;

    this.#coming = true;

    const pixels = await this.#aside();

    this.#coming = false;

    // The next town may have a picture of its own of the same ground.
    if (!this.dirty || town !== left) {
      return;
    }

    if (pixels && shelf.hang(this._bitmap, pixels, this.width)) {
      // As good as painted, though its own canvas stays blank. The engine keeps that to itself.
      Object.assign(this, { _dirty: false });
      this.#keep();
    }
    else {
      UNPAINTED.add(this);
    }
  }

  /**
   * Paints it right away.
   */
  override rasterize(): void {
    super.rasterize();
    this.#keep();
  }

  /**
   * Counts it among those painted, and lets go of whichever have been out of sight the longest to make room for it.
   */
  #keep(): void {
    this.#seen = performance.now();
    PAINTED.set(this.#key, this);

    while (PAINTED.size > PAINTED_KEPT) {
      const oldest = closest(PAINTED.values(), painted => painted.#near ? Infinity : painted.#seen, this.#seen - OUT_OF_SIGHT)?.item;

      if (!oldest) {
        break;
      }

      oldest.#clear();
    }
  }

  /**
   * Draws it, painting it first if it isn't.
   *
   * @param context The graphics context
   * @param x Its left edge
   * @param y Its top edge
   */
  protected override _drawImage(context: ExcaliburGraphicsContext, x: number, y: number): void {
    super._drawImage(context, x, y);
    this.#seen = performance.now();
  }

  /**
   * Lets go of its picture, here and on the graphics card. It keeps its size.
   */
  #clear(): void {
    PAINTED.delete(this.#key);
    shelf.forget(this._bitmap);
    this._bitmap.width = 0;
    this._bitmap.height = 0;
    this.flagDirty();
  }
}

/**
 * Finds ground that's painted already, such as for an earlier town: the same ground on the same cell always looks the
 * same.
 *
 * @param key What tells it from any other
 * @returns It, if it's there
 */
export function paintedAlready(key: string): GroundPicture | undefined {
  return PAINTED.get(key);
}

/**
 * Has no more of the ground that's waiting painted, as its town is gone, nor keeps what's on its way.
 */
export function leaveUnpainted(): void {
  UNPAINTED.clear();
  left++;
}

/**
 * Paints the ground of one more cell, of those that want it, or has as many as it can at once painted away from the
 * page. Any still waiting when it comes into view is painted then.
 *
 * @param now Whether it's wanted right now, so it can't wait for another to paint it
 * @returns Whether one was painted here
 */
export function paintNextGround(now = false): boolean {
  const aside = !now && sidePainter.works;

  for (const ground of UNPAINTED) {
    if (aside && sidePainter.busy) {
      break;
    }

    UNPAINTED.delete(ground);

    if (!ground.dirty) {
      continue;
    }

    if (!aside) {
      ground.rasterize();

      return true;
    }

    void ground.paintAside();
  }

  return false;
}
