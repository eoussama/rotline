import type { TGrid } from "../core/grid";
import type { TWindow } from "../core/level";

import { Actor, Canvas, vec } from "excalibur";

import { depthAt } from "../art/depth";



/**
 * How sharp the planks are drawn, so they stay crisp when the camera zooms in.
 */
const QUALITY = 2;

/**
 * The planks' look.
 */
const COLORS = {
  plank: "#8a6340",
  plankLight: "#a77c52",
  outline: "#1a1410",
  nail: "#cfc8bf",
  post: "#5a554f",
  sillTop: "#6f6a64",
  sillFront: "#4f4b46",
  hazard: "#e8b923",
} as const;

/**
 * A boarded window: a low concrete sill across the gap between two posts, and a plank for every
 * board left, nailed over it. The sill stays when the boards are gone: zombies climb over it, but
 * it shows the player the way is still shut.
 */
export class WindowView extends Actor {
  readonly window: TWindow;
  readonly #canvas: Canvas;
  readonly #horizontal: boolean;
  #boards: number;

  /**
   * Builds the window.
   *
   * @param grid The map grid
   * @param window The window
   */
  constructor(grid: TGrid, window: TWindow) {
    const xs = window.tiles.map(tile => tile.x);
    const ys = window.tiles.map(tile => tile.y);
    const left = Math.min(...xs) * grid.tileSize;
    const top = Math.min(...ys) * grid.tileSize;
    const width = (Math.max(...xs) + 1) * grid.tileSize - left;
    const height = (Math.max(...ys) + 1) * grid.tileSize - top;

    super({ pos: vec(left, top), anchor: vec(0, 0), z: depthAt(top + height) });
    this.window = window;
    this.#boards = window.boards;
    this.#horizontal = width >= height;
    this.#canvas = new Canvas({ width, height, quality: QUALITY, cache: true, draw: context => this.#paint(context, width, height) });
    this.graphics.use(this.#canvas);
  }

  /**
   * Shows how many boards are left, redrawing only when that changes.
   *
   * @param boards The boards left
   */
  show(boards: number): void {
    if (boards !== this.#boards) {
      this.#boards = boards;
      this.#canvas.flagDirty();
    }
  }

  /**
   * Paints the sill, posts and planks. Each plank spans the gap, nailed to the posts at either end,
   * and the planks stack across the wall's thickness, each tilted a little differently.
   *
   * @param context The canvas context
   * @param width The window's width
   * @param height The window's height
   */
  #paint(context: CanvasRenderingContext2D, width: number, height: number): void {
    const length = this.#horizontal ? width : height;
    const depth = this.#horizontal ? height : width;

    context.clearRect(0, 0, width, height);
    context.save();

    // Draw as if the window ran left to right; turn the drawing for one running top to bottom.
    if (!this.#horizontal) {
      context.translate(width, 0);
      context.rotate(Math.PI / 2);
    }

    // The sill: a top face over a darker front face with hazard stripes, outlined like the props,
    // so even with every board gone the gap reads as shut.
    const sillTop = depth * 0.22;
    const frontTop = depth * 0.52;
    const sillBottom = depth * 0.8;

    context.fillStyle = COLORS.outline;
    context.fillRect(0, sillTop, length, sillBottom - sillTop);
    context.fillStyle = COLORS.sillTop;
    context.fillRect(1, sillTop + 1, length - 2, frontTop - sillTop - 1);
    context.fillStyle = COLORS.sillFront;
    context.fillRect(1, frontTop + 1, length - 2, sillBottom - frontTop - 2);
    context.save();
    context.beginPath();
    context.rect(1, frontTop + 2, length - 2, sillBottom - frontTop - 4);
    context.clip();
    context.fillStyle = COLORS.hazard;

    for (let stripe = -depth; stripe < length; stripe += 10) {
      context.beginPath();
      context.moveTo(stripe, sillBottom);
      context.lineTo(stripe + 5, sillBottom);
      context.lineTo(stripe + 5 + depth * 0.3, frontTop);
      context.lineTo(stripe + depth * 0.3, frontTop);
      context.fill();
    }

    context.restore();

    context.fillStyle = COLORS.outline;
    context.fillRect(0, depth * 0.1, 6, depth * 0.8);
    context.fillRect(length - 6, depth * 0.1, 6, depth * 0.8);
    context.fillStyle = COLORS.post;
    context.fillRect(1, depth * 0.1 + 1, 4, depth * 0.8 - 2);
    context.fillRect(length - 5, depth * 0.1 + 1, 4, depth * 0.8 - 2);

    const spacing = (depth * 0.8) / this.window.boards;

    for (let board = 0; board < this.#boards; board++) {
      // Alternate tilts, like boards nailed up in a hurry.
      const tilt = [0.06, -0.08, 0.03, -0.05, 0.09][board % 5] ?? 0;

      context.save();
      context.translate(length / 2, depth * 0.1 + spacing * (board + 0.5));
      context.rotate(tilt);
      context.fillStyle = COLORS.outline;
      context.fillRect(-length / 2, -3.5, length, 7);
      context.fillStyle = board % 2 === 0 ? COLORS.plank : COLORS.plankLight;
      context.fillRect(-length / 2 + 1, -2.5, length - 2, 5);
      context.fillStyle = COLORS.nail;
      context.fillRect(-length / 2 + 2, -0.8, 1.6, 1.6);
      context.fillRect(length / 2 - 3.6, -0.8, 1.6, 1.6);
      context.restore();
    }

    context.restore();
  }
}
