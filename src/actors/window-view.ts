import type { TPropPiece } from "../art/map-art";
import type { TGrid } from "../core/grid";
import type { TWindow } from "../core/level";

import { vec } from "excalibur";

import { depthAt } from "../art/depth";
import { standPiece } from "../art/map-art";
import { tilesBox } from "../core/grid";
import { BarricadeView } from "./barricade-view";



/**
 * A window's look for every count of boards, from none up, for each way a window can run.
 */
export interface TWindowPieces {
  /** For a window running left to right */
  readonly across: readonly TPropPiece[];
  /** For a window running top to bottom, in a barricade across a street */
  readonly along: readonly TPropPiece[];
}

/**
 * A boarded window: a low concrete sill across the gap between two posts, and a plank for every
 * board left, nailed over it, baked from 3D. The sill stays when the boards are gone: zombies climb
 * over it, but it shows the player the way is still shut. One in a barricade's line is thrown aside
 * with its door.
 */
export class WindowView extends BarricadeView {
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
   * @param grid The map grid
   * @param window The window
   * @param pieces Its look for every count of boards, both ways
   * @param scale How large map art is drawn
   */
  constructor(grid: TGrid, window: TWindow, pieces: TWindowPieces, scale: number) {
    const { left, top, right, bottom } = tilesBox(grid, window.tiles);

    // It stands on the bottom edge of its tiles, in the middle.
    super({ pos: vec((left + right) / 2, bottom), z: depthAt(bottom) });
    this.window = window;
    this.#pieces = right - left < bottom - top ? pieces.along : pieces.across;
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
