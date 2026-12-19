import type { TNullable } from "@eoussama/core";
import type { Color, ExcaliburGraphicsContext } from "excalibur";
import type { TDebris, TDebrisRules } from "../core/debris";

import { launch, stepDebris } from "../core/debris";
import { stamp } from "./draw-layer";



/**
 * How a thrown piece looks and how long it stays.
 */
export interface TPieceLook {
  readonly image: HTMLCanvasElement;
  readonly scale: number;
  /** How much longer than wide it is drawn, such as a plank */
  readonly stretch?: number;
  readonly tint?: TNullable<Color>;
  /** Seconds it lies on the ground before fading */
  readonly linger: number;
  /** Called once when it lands for good, such as a drop of blood leaving a stain */
  readonly landed?: (x: number, y: number) => void;
}

/**
 * A throw: where from, which way and how hard.
 */
export interface TThrow {
  readonly x: number;
  readonly y: number;
  /** The way it flies across the ground, in radians */
  readonly angle: number;
  readonly speed: number;
  readonly lift: number;
  readonly spin: number;
  readonly height?: number;
}

/**
 * A piece in flight or lying on the ground.
 */
interface TPiece {
  readonly body: TDebris;
  readonly look: TPieceLook;
  /** Seconds left on the ground once resting */
  linger: number;
  landed: boolean;
}

/**
 * Seconds a resting piece takes to fade out.
 */
const FADE = 0.6;

/**
 * Pieces thrown by the fight: shell casings, drops of blood, chunks of barrel and stone. They fly,
 * bounce, slide and settle, then fade. Kept as plain records and drawn by two layers: on the
 * ground once settled, over everyone while in the air.
 */
export class DebrisField {
  readonly #rules: TDebrisRules;
  readonly #pieces: TPiece[] = [];
  /** The most pieces at once; the oldest give way */
  most: number;

  /**
   * Creates the field.
   *
   * @param rules How pieces fall and bounce
   * @param most The most pieces at once
   */
  constructor(rules: TDebrisRules, most: number) {
    this.#rules = rules;
    this.most = most;
  }

  /**
   * Throws a piece.
   *
   * @param from Where and how
   * @param look How it looks
   */
  throw(from: TThrow, look: TPieceLook): void {
    if (this.most <= 0) {
      return;
    }

    while (this.#pieces.length >= this.most) {
      this.#pieces.shift();
    }

    this.#pieces.push({ body: launch(from.x, from.y, from.angle, from.speed, from.lift, from.spin, from.height), look, linger: look.linger, landed: false });
  }

  /**
   * Moves every piece, and fades out the ones that have lain long enough.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    let kept = 0;

    for (const piece of this.#pieces) {
      stepDebris(piece.body, seconds, this.#rules);

      if (piece.body.resting) {
        if (!piece.landed) {
          piece.landed = true;
          piece.look.landed?.(piece.body.x, piece.body.y);
        }

        piece.linger -= seconds;
      }

      if (piece.linger > -FADE) {
        this.#pieces[kept++] = piece;
      }
    }

    this.#pieces.length = kept;
  }

  /**
   * Draws the pieces lying on the ground.
   *
   * @param context The graphics context
   */
  drawGround(context: ExcaliburGraphicsContext): void {
    for (const piece of this.#pieces) {
      if (piece.body.height <= 0) {
        this.#draw(context, piece);
      }
    }
  }

  /**
   * Draws the pieces in the air, a little shadow under each.
   *
   * @param context The graphics context
   */
  drawAir(context: ExcaliburGraphicsContext): void {
    for (const piece of this.#pieces) {
      if (piece.body.height > 0) {
        this.#draw(context, piece);
      }
    }
  }

  /**
   * Clears every piece.
   */
  reset(): void {
    this.#pieces.length = 0;
  }

  /**
   * Draws one piece, raised by its height.
   *
   * @param context The graphics context
   * @param piece The piece
   */
  #draw(context: ExcaliburGraphicsContext, piece: TPiece): void {
    const { body, look } = piece;

    stamp(context, look.image, {
      x: body.x,
      y: body.y - body.height,
      rotation: body.rotation,
      scale: look.scale,
      stretch: look.stretch ?? 1,
      opacity: piece.linger >= 0 ? 1 : Math.max(0, 1 + piece.linger / FADE),
      tint: look.tint ?? null,
    });
  }
}
