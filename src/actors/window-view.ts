import type { TPropPiece } from "../art/tiled-map";
import type { TLevel, TWindow } from "../core/level";

import { Actor, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { standPiece } from "../art/tiled-map";
import { shownDownTo } from "../core/see-through";



/**
 * A window's look for every count of boards, from none up, for each way a window can run.
 */
export interface TWindowPieces {
  /** For a window running left to right */
  readonly across: readonly TPropPiece[];
  /** For a window running top to bottom, in each baked length, every one by count of boards */
  readonly along: readonly (readonly TPropPiece[])[];
}

/**
 * A boarded window: a low concrete sill across the gap between two posts, and a plank for every
 * board left, nailed over it, baked from 3D. The sill stays when the boards are gone: zombies climb
 * over it, but it shows the player the way is still shut.
 */
export class WindowView extends Actor {
  readonly window: TWindow;

  /**
   * The tiles the window covers, which the player reaches it from.
   *
   * @returns The tiles
   */
  get tiles(): TWindow["tiles"] {
    return this.window.tiles;
  }

  readonly #pieces: readonly TPropPiece[];
  readonly #scale: number;
  #boards = -1;

  /**
   * Builds the window.
   *
   * @param level The level: its grid, the fronts of its walls, and what tall props hide behind them
   * @param window The window
   * @param pieces Its look for every count of boards, both ways
   * @param scale How large map art is drawn
   */
  constructor(level: Pick<TLevel, "grid" | "covers" | "wallFront">, window: TWindow, pieces: TWindowPieces, scale: number) {
    const { tileSize } = level.grid;
    const xs = window.tiles.map(tile => tile.x);
    const ys = window.tiles.map(tile => tile.y);
    const left = Math.min(...xs) * tileSize;
    const right = (Math.max(...xs) + 1) * tileSize;
    const top = Math.min(...ys) * tileSize;
    const bottom = (Math.max(...ys) + 1) * tileSize;
    const along = right - left < bottom - top;
    // A window running top to bottom fills the part of its gap that shows: from the front of the
    // wall above it, which can end partway into its row, down to where a container just south of
    // it starts hiding the rest under its roof. Of its baked lengths, the one closest to that.
    const above = Math.max(0, ...xs.map(x => level.wallFront[(Math.min(...ys) - 1) * level.grid.width + x] ?? 0)) * tileSize;
    const from = along && above > 0 && above < top + tileSize ? Math.min(top, above) : top;
    const shown = along ? shownDownTo(level.covers, { left, top, right, bottom }) : bottom;
    const fitting = (set: readonly TPropPiece[]): number => Math.abs((set[0]?.depth ?? 0) * scale - (shown - from));

    // It stands on the bottom edge of what shows of it, in the middle.
    super({ pos: vec((left + right) / 2, shown), z: depthAt(shown) });
    this.window = window;
    this.#pieces = along ? pieces.along.reduce((best, set) => (fitting(set) < fitting(best) ? set : best)) : pieces.across;
    this.#scale = scale;
    this.show(window.boards);
  }

  /**
   * Shows how many boards are left, changing the look only when that changes.
   *
   * @param boards The boards left
   */
  show(boards: number): void {
    const shown = Math.min(boards, this.#pieces.length - 1);
    const piece = this.#pieces[shown];

    if (shown !== this.#boards && piece) {
      this.#boards = shown;
      standPiece(this, piece, this.#scale);
    }
  }
}
