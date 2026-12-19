import type { TPlacedPiece } from "../art/tiled-map";
import type { TVec } from "../core/vec";

import { Actor, Canvas, vec } from "excalibur";

import { paintPlaque, PLAQUE_INK, plaqueText } from "../art/plaque";
import { revealOpacity } from "../core/reveal";
import { distance } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * How sharp signs are drawn, so their text stays readable when the camera zooms in.
 */
const QUALITY = 4;

/**
 * A sign's size, in world units.
 */
const WIDTH = 66;
const HEIGHT = 24;

/**
 * Signs draw above the world, below bullets and the HUD.
 */
const DEPTH = 7;

/**
 * The gap between a sign and the top of what it hangs over, in world units.
 */
const GAP = 2;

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
 * A label in the world that shows only while the player is near.
 */
export interface TLabel {
  /**
   * Shows or hides the label by how near the player is.
   *
   * @param feet Where the player stands
   */
  reveal: (feet: TVec) => void;
}

/**
 * Fades a label's graphic by how far the player stands from what it labels.
 *
 * @param label The label's actor
 * @param position Where the labeled thing is
 * @param feet Where the player stands
 */
export function revealLabel(label: Actor, position: TVec, feet: TVec): void {
  label.graphics.opacity = revealOpacity(distance(position, feet), SETTINGS.labels.near, SETTINGS.labels.far);
}

/**
 * A small sign floating over something the player can use, such as a perk machine.
 */
export class Sign extends Actor implements TLabel {
  readonly #canvas: Canvas;
  #text: TSignText = { title: "", detail: "", color: "#ffffff", dim: false };
  /** Where the thing it labels stands, which the player's nearness is measured from */
  #subject: TVec = vec(0, 0);

  /**
   * How far down the screen the sign's top is.
   *
   * @returns Its top
   */
  get top(): number {
    return this.pos.y - HEIGHT;
  }

  /**
   * Creates a sign, hung over nothing yet.
   */
  constructor() {
    super({ anchor: vec(0.5, 1), z: DEPTH });
    this.#canvas = new Canvas({ width: WIDTH, height: HEIGHT, quality: QUALITY, cache: true, draw: context => this.#paint(context) });
    this.graphics.use(this.#canvas);
  }

  /**
   * Hangs the sign just over a placed piece.
   *
   * @param placed The piece
   * @returns The sign
   */
  over(placed: TPlacedPiece): this {
    this.pos.setTo(placed.body.pos.x, placed.top - GAP);
    this.#subject = placed.body.pos;

    return this;
  }

  /**
   * Shows the sign only while the player is near what it labels.
   *
   * @param feet Where the player stands
   */
  reveal(feet: TVec): void {
    revealLabel(this, this.#subject, feet);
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
   * Paints the sign: a steel plaque striped in its color, the title, and the line under it.
   *
   * @param context The canvas context
   */
  #paint(context: CanvasRenderingContext2D): void {
    const { title, detail, color, dim } = this.#text;

    context.globalAlpha = dim ? 0.55 : 1;
    paintPlaque(context, WIDTH, HEIGHT, color);
    plaqueText(context, title.toUpperCase(), { x: WIDTH / 2, y: 9.5 }, 7, color, WIDTH - 12);
    plaqueText(context, detail, { x: WIDTH / 2, y: 17.5 }, 6, PLAQUE_INK.light, WIDTH - 12);
  }
}
