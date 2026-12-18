import type { TNullable } from "@eoussama/core";
import type { TOffer, TStation } from "../core/stations";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { Actor, Canvas, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { Resources } from "../resources";



/**
 * The plaque's size, in world units.
 */
const WIDTH = 30;
const HEIGHT = 34;

/**
 * How sharp the plaque is drawn, so its text stays readable when the camera zooms in.
 */
const QUALITY = 4;

/**
 * Plaques draw just in front of the wall they hang on, so it never covers them.
 */
const IN_FRONT = 0.0001;

/**
 * The plaque's colors.
 */
const COLORS = {
  panel: "rgb(32 20 15 / 88%)",
  border: "#ff7a3d",
  bench: "#ffd84a",
  locked: "#6d655d",
  price: "#ffd24a",
  muted: "#b9b0a6",
} as const;

/**
 * Draws an upgrade mark: two stacked chevrons.
 *
 * @param context The canvas context
 * @param color The mark's color
 */
function drawBenchMark(context: CanvasRenderingContext2D, color: string): void {
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.lineCap = "round";
  context.lineJoin = "round";

  for (const top of [6, 13]) {
    context.beginPath();
    context.moveTo(WIDTH / 2 - 7, top + 7);
    context.lineTo(WIDTH / 2, top);
    context.lineTo(WIDTH / 2 + 7, top + 7);
    context.stroke();
  }
}

/**
 * Gets the line under a plaque's icon: the score a locked station needs, or its price.
 *
 * @param offer What the station offers
 * @returns The text and its color
 */
function caption(offer: TOffer): { text: string; color: string } {
  switch (offer.blocked) {
    case "locked":
      return { text: `${offer.scoreGate} pts`, color: COLORS.muted };

    case "maxed":
      return { text: "MAX", color: COLORS.bench };

    case "owned":
      return { text: "Owned", color: COLORS.muted };

    default:
      return { text: String(offer.price), color: COLORS.price };
  }
}

/**
 * A station's plaque on its wall: the weapon's icon (or the bench's mark) and its price. A
 * station still locked by score is grayed out and shows the score it needs.
 */
export class StationView extends Actor {
  readonly #station: TStation;
  readonly #canvas: Canvas;
  #offer: TNullable<TOffer> = null;

  /**
   * Creates a plaque.
   *
   * @param station The station
   * @param position Where it hangs: its wall tile's center
   * @param wallFront How far down the map the front of its wall reaches, in world units
   */
  constructor(station: TStation, position: TVec, wallFront: number) {
    super({ pos: vec(position.x, position.y), z: depthAt(wallFront) + IN_FRONT });
    this.#station = station;
    this.#canvas = new Canvas({ width: WIDTH, height: HEIGHT, quality: QUALITY, cache: true, draw: context => this.#paint(context) });
    this.graphics.use(this.#canvas);
  }

  /**
   * Shows what the station offers now, redrawing only when that changes.
   *
   * @param offer The offer
   */
  show(offer: TOffer): void {
    const old = this.#offer;

    if (old?.price === offer.price && old.blocked === offer.blocked && old.action === offer.action) {
      return;
    }

    this.#offer = offer;
    this.#canvas.flagDirty();
  }

  /**
   * Paints the plaque.
   *
   * @param context The canvas context
   */
  #paint(context: CanvasRenderingContext2D): void {
    const offer = this.#offer;

    if (!isDefined(offer)) {
      return;
    }

    const locked = offer.blocked === "locked";
    const accent = locked ? COLORS.locked : this.#station.kind === "bench" ? COLORS.bench : COLORS.border;

    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = COLORS.panel;
    context.strokeStyle = accent;
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(1, 1, WIDTH - 2, HEIGHT - 2, 4);
    context.fill();
    context.stroke();

    context.globalAlpha = locked ? 0.35 : 1;

    if (this.#station.kind === "bench") {
      drawBenchMark(context, accent);
    }
    else {
      const icon = Resources.icons[this.#station.kind === "gun" ? this.#station.gun : this.#station.melee].image;

      context.drawImage(icon, 3, 2, WIDTH - 6, WIDTH - 6);
    }

    const { text, color } = caption(offer);

    context.globalAlpha = 1;
    context.fillStyle = color;
    context.font = "bold 8px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.fillText(text, WIDTH / 2, HEIGHT - 4);
  }
}
