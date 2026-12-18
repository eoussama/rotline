import type { TVec } from "../core/vec";

import { Actor, Canvas, vec } from "excalibur";



/**
 * How sharp signs are drawn, so their text stays readable when the camera zooms in.
 */
const QUALITY = 4;

/**
 * A sign's size, in world units.
 */
const WIDTH = 64;
const HEIGHT = 22;

/**
 * Signs draw above the world, below bullets and the HUD.
 */
const DEPTH = 7;

/**
 * What a sign shows: a title, a line under it, and its accent color.
 */
export interface TSignText {
  readonly title: string;
  readonly detail: string;
  readonly color: string;
  /** Whether it's grayed out, such as a perk already bought */
  readonly dim: boolean;
}

/**
 * A small sign floating over something the player can use, such as a perk machine.
 */
export class Sign extends Actor {
  readonly #canvas: Canvas;
  #text: TSignText = { title: "", detail: "", color: "#ffffff", dim: false };

  /**
   * Creates a sign.
   *
   * @param position Where its bottom middle sits
   */
  constructor(position: TVec) {
    super({ pos: vec(position.x, position.y), anchor: vec(0.5, 1), z: DEPTH });
    this.#canvas = new Canvas({ width: WIDTH, height: HEIGHT, quality: QUALITY, cache: true, draw: context => this.#paint(context) });
    this.graphics.use(this.#canvas);
  }

  /**
   * Shows text, redrawing only when it changes.
   *
   * @param text The text
   */
  show(text: TSignText): void {
    const old = this.#text;

    if (old.title !== text.title || old.detail !== text.detail || old.color !== text.color || old.dim !== text.dim) {
      this.#text = text;
      this.#canvas.flagDirty();
    }
  }

  /**
   * Paints the sign: a dark panel with an accent border, the title, and the line under it.
   *
   * @param context The canvas context
   */
  #paint(context: CanvasRenderingContext2D): void {
    const { title, detail, color, dim } = this.#text;

    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.globalAlpha = dim ? 0.5 : 1;
    context.fillStyle = "rgb(32 20 15 / 88%)";
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(1, 1, WIDTH - 2, HEIGHT - 2, 4);
    context.fill();
    context.stroke();
    context.textAlign = "center";
    context.fillStyle = color;
    context.font = "bold 7px system-ui, sans-serif";
    context.fillText(title, WIDTH / 2, 9);
    context.fillStyle = "#f3efe2";
    context.font = "6px system-ui, sans-serif";
    context.fillText(detail, WIDTH / 2, 17);
  }
}
