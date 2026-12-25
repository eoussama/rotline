import type { TNullable } from "@eoussama/core";
import type { TOffer, TStation } from "../core/stations";
import type { TVec } from "../core/vec";
import type { TLabel } from "./sign";

import { isDefined } from "@eoussama/core";
import { Actor, Canvas, vec } from "excalibur";

import { paintPlaque, PLAQUE_INK, plaqueText } from "../art/plaque";
import { points } from "../core/format";
import { t } from "../core/words";
import { revealLabel } from "./sign";



/**
 * The plaque's size, in world units.
 */
const WIDTH = 36;
const HEIGHT = 14;

/**
 * How sharp the plaque is drawn, so its text stays readable when the camera zooms in.
 */
const QUALITY = 4;

/**
 * The plaque's stripe colors.
 */
const ACCENTS = {
  stand: "#ff7a3d",
  bench: "#ffd84a",
  chest: "#9fd46a",
  garage: "#7fd0c0",
  defense: "#9fd46a",
  locked: "#6d655d",
} as const;

/**
 * Gets what a station's plaque says: the score a locked station needs, its price, or that it's free.
 *
 * @param offer What the station offers
 * @returns The text and its color
 */
function caption(offer: TOffer): { text: string; color: string } {
  switch (offer.blocked) {
    case "armory":
      return { text: t("LOCKED"), color: PLAQUE_INK.dim };

    case "locked":
      return { text: t("{points} pts", { points: points(offer.scoreGate) }), color: PLAQUE_INK.dim };

    case "owned":
      return { text: t("OWNED"), color: PLAQUE_INK.dim };

    // What a repair station does is priced by the car.
    case "parts":
      return { text: t("REPAIRS"), color: PLAQUE_INK.gold };

    default:
      return { text: offer.price > 0 ? points(offer.price) : t("FREE"), color: PLAQUE_INK.gold };
  }
}

/**
 * A wall station: a weapon stand showing its weapon, the upgrade bench or a supply chest, baked from 3D
 * and set against the wall, with a plaque over it showing what it costs.
 */
export class StationView extends Actor implements TLabel {
  readonly #station: TStation;
  readonly #canvas: Canvas;
  readonly #plaque: Actor;
  #offer: TNullable<TOffer> = null;
  /** Whether it has nothing more to offer, so its plaque is gone */
  #closed = false;

  /**
   * Builds the station with its plaque; its stand or bench is stood as a placed piece.
   *
   * @param station The station
   * @param front Where the middle of its base's front edge stands
   * @param top How far down the screen its stand's top is
   */
  constructor(station: TStation, front: TVec, top: number) {
    super({ pos: vec(front.x, front.y) });
    this.#station = station;

    // The plaque hangs just over the stand's top.
    this.#plaque = new Actor({ pos: vec(0, top - front.y - 2), anchor: vec(0.5, 1) });
    this.#canvas = new Canvas({ width: WIDTH, height: HEIGHT, quality: QUALITY, cache: true, draw: context => this.#paint(context) });
    this.#plaque.graphics.use(this.#canvas);
    this.addChild(this.#plaque);
  }

  /**
   * Shows the price plaque only while the player is near.
   *
   * @param feet Where the player stands
   */
  reveal(feet: TVec): void {
    if (!this.#closed) {
      revealLabel(this.#plaque, this.pos, feet);
    }
  }

  /**
   * Takes the plaque down for good, once it has nothing more to offer.
   */
  close(): void {
    this.#closed = true;
    this.#plaque.graphics.isVisible = false;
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
   * Paints the plaque: the price on steel, striped in the station's color, or gray while locked.
   *
   * @param context The canvas context
   */
  #paint(context: CanvasRenderingContext2D): void {
    const offer = this.#offer;

    if (!isDefined(offer)) {
      return;
    }

    const { kind } = this.#station;
    const accent = offer.blocked === "locked" || offer.blocked === "armory" ? ACCENTS.locked : ACCENTS[kind === "bench" || kind === "chest" || kind === "defense" || kind === "garage" ? kind : "stand"];
    const { text, color } = caption(offer);

    paintPlaque(context, WIDTH, HEIGHT, accent);
    plaqueText(context, text, { x: WIDTH / 2, y: HEIGHT / 2 + 1 }, 7, color, WIDTH - 10);
  }
}
