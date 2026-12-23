import type { ExcaliburGraphicsContext, Sprite, Vector } from "excalibur";
import type { TGritCell } from "./grit";

import { BoundingBox, Color, Graphic, vec } from "excalibur";

import { diceFor } from "../core/seed";
import { paintCanvas } from "./canvas";
import { QUAY } from "./sea";



/**
 * The sea's two sheets of ripples, which drift over each other so no pattern shows: their color, how
 * many strokes each tile has, how fast they drift, in tiles a second, and how they brighten and
 * fade, in cycles a second.
 */
const SHEETS = [
  { color: "rgb(18 30 36 / 34%)", perTile: 0.55, drift: { x: -0.05, y: 0.035 }, glint: 0.05 },
  { color: "rgb(128 160 166 / 40%)", perTile: 0.6, drift: { x: 0.11, y: 0.02 }, glint: 0.08 },
] as const;

/**
 * How many cells across and down a sheet covers before it repeats, so the same ripple isn't seen twice
 * close by.
 */
const SPAN = 2;

/**
 * How faint a sheet gets at its faintest, as a share of its brightest.
 */
const FAINTEST = 0.55;

/**
 * The foam washing at the quays: its color, how far in and out it washes, in tiles, and how often, in
 * cycles a second.
 */
const WASH = { color: Color.fromRGB(206, 220, 218, 0.34), reach: 0.16, pace: 0.16 } as const;

/**
 * How a boat rides the water: how far up and down, in map art pixels, and how often, in cycles a second.
 */
const BOB = { rise: 1.6, pace: 0.22 } as const;

/**
 * The time all water moves by, so the sea's cells and what floats on them move together, and stop
 * together while the game is paused.
 */
const CLOCK = { seconds: 0, token: -1 };

/**
 * Moves the water's time on, once a frame however many graphics ask.
 *
 * @param elapsed Milliseconds since the last frame
 * @param token The engine's frame token
 */
function flow(elapsed: number, token: number): void {
  if (CLOCK.token !== token) {
    CLOCK.token = token;
    CLOCK.seconds += elapsed / 1000;
  }
}

/**
 * Gets where a swing is, from -1 to 1.
 *
 * @param pace How many cycles a second it goes through
 * @param phase How far along it starts, in cycles
 * @returns Where it is now
 */
function swing(pace: number, phase: number): number {
  return Math.sin((CLOCK.seconds * pace + phase) * Math.PI * 2);
}

/**
 * Wraps a number round, never below nothing.
 *
 * @param value The number
 * @param round Where it wraps
 * @returns The number, from 0 up to there
 */
function wrap(value: number, round: number): number {
  return ((value % round) + round) % round;
}

/**
 * Splits a stretch of a sheet that repeats where it wraps.
 *
 * @param from Where on the sheet it starts
 * @param length How long it is, no longer than the sheet
 * @param span How long the sheet is
 * @returns For each piece, where in the stretch it goes, where on the sheet it's from and its length
 */
function pieces(from: number, length: number, span: number): (readonly [number, number, number])[] {
  const first = Math.min(length, span - from);

  return first < length ? [[0, from, first], [first, 0, length - first]] : [[0, from, length]];
}

/**
 * The painted sheets of ripples, by a cell's size, painted once.
 */
const PAINTED = new Map<number, readonly HTMLCanvasElement[]>();

/**
 * Paints the sheets of ripples: short curved strokes, all lying across, as the wind drives them,
 * wrapping round so a sheet joins itself at every edge.
 *
 * @param size A cell's size, in pixels
 * @param tile A tile's size, in pixels
 * @returns The sheets
 */
function ripplesOf(size: number, tile: number): readonly HTMLCanvasElement[] {
  let sheets = PAINTED.get(size);

  if (!sheets) {
    sheets = SHEETS.map(({ color, perTile }, sheet) => paintCanvas(size * SPAN, size * SPAN, (context) => {
      const random = diceFor(sheet + 1, 5);
      const span = size * SPAN;

      context.lineCap = "round";
      context.strokeStyle = color;

      for (let ripple = Math.round((span / tile) ** 2 * perTile); ripple > 0; ripple--) {
        const [x, y] = [random() * span, random() * span];
        const length = (0.35 + random() * 0.8) * tile;
        const bend = (0.06 + random() * 0.1) * tile;

        context.lineWidth = (0.03 + random() * 0.035) * tile;

        for (const [dx, dy] of [[0, 0], [-span, 0], [0, -span], [0, span], [-span, -span], [-span, span]] as const) {
          context.beginPath();
          context.moveTo(x + dx, y + dy);
          context.quadraticCurveTo(x + dx + length * 0.25, y + dy - bend, x + dx + length * 0.5, y + dy);
          context.quadraticCurveTo(x + dx + length * 0.75, y + dy + bend, x + dx + length, y + dy);
          context.stroke();
        }
      }
    }));
    PAINTED.set(size, sheets);
  }

  return sheets;
}

/**
 * A cell of sea: its painted water and quays, with ripples drifting over it and foam washing at the
 * quays. Ripples run on from each cell into the next, since every cell reads them from the same
 * place in the same sheets.
 */
export class SeaSurface extends Graphic {
  readonly #still: Graphic;
  readonly #sheets: readonly HTMLCanvasElement[];
  readonly #cell: TGritCell;
  readonly #size: number;
  readonly #tile: number;
  readonly #inset: number;
  /** Where the cell starts in the sheets, in pixels */
  readonly #start: Pick<Vector, "x" | "y">;
  /** The open water, clear of the quays, in pixels from the cell's corner */
  readonly #open: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
  readonly #shores: ReadonlySet<string>;

  /**
   * Covers a painted cell of sea with moving water.
   *
   * @param still The painted cell
   * @param cell Where the cell is, and its size and a tile's, in pixels
   * @param inset How far in from the painting's corner the cell starts, in pixels
   * @param shores The sides land is on
   */
  constructor(still: Graphic, cell: TGritCell, inset: number, shores: readonly string[]) {
    const { size, tile } = cell;

    super({ width: still.width, height: still.height });
    this.#still = still;
    this.#sheets = ripplesOf(size, tile);
    this.#size = size;
    this.#tile = tile;
    this.#inset = inset;
    this.#cell = cell;
    this.#start = { x: wrap(cell.x, SPAN) * size, y: wrap(cell.y, SPAN) * size };
    this.#shores = new Set(shores);

    const lip = Math.round(QUAY.lip * tile);

    this.#open = {
      left: this.#shores.has("west") ? lip : 0,
      top: this.#shores.has("north") ? Math.round(QUAY.wall * tile) : 0,
      right: size - (this.#shores.has("east") ? lip : 0),
      bottom: size - (this.#shores.has("south") ? lip : 0),
    };
  }

  /**
   * Moves the water on. Called by the engine once a frame for the graphic in use.
   *
   * @param elapsed Milliseconds since the last frame
   * @param token The engine's frame token
   */
  tick(elapsed: number, token = 0): void {
    flow(elapsed, token);
  }

  /**
   * Copies the surface.
   *
   * @returns The copy
   */
  override clone(): SeaSurface {
    return new SeaSurface(this.#still, this.#cell, this.#inset, [...this.#shores]);
  }

  /**
   * Draws the painted water, the ripples over it where the sheets have drifted to, and the foam.
   *
   * @param context The graphics context
   * @param x The painting's left edge
   * @param y Its top edge
   */
  protected override _drawImage(context: ExcaliburGraphicsContext, x: number, y: number): void {
    this.#still.draw(context, x, y);

    for (const [index, { drift, glint }] of SHEETS.entries()) {
      const sheet = this.#sheets[index];

      if (sheet) {
        context.save();
        context.opacity *= FAINTEST + (1 - FAINTEST) * (swing(glint, index / 2) + 1) / 2;
        this.#drawSheet(context, sheet, x + this.#inset, y + this.#inset, drift);
        context.restore();
      }
    }

    this.#wash(context, x + this.#inset, y + this.#inset);
  }

  /**
   * Draws a sheet over the open water from where it has drifted to, in as many pieces as it wraps
   * round into.
   *
   * @param context The graphics context
   * @param sheet The sheet
   * @param x The cell's left edge
   * @param y Its top edge
   * @param drift How fast the sheet drifts, in tiles a second
   * @param drift.x Across
   * @param drift.y Down
   */
  #drawSheet(context: ExcaliburGraphicsContext, sheet: HTMLCanvasElement, x: number, y: number, drift: { readonly x: number; readonly y: number }): void {
    const span = this.#size * SPAN;
    const { left, top, right, bottom } = this.#open;
    const across = wrap(this.#start.x + left - CLOCK.seconds * drift.x * this.#tile, span);
    const down = wrap(this.#start.y + top - CLOCK.seconds * drift.y * this.#tile, span);

    for (const [l, fromX, width] of pieces(across, right - left, span)) {
      for (const [t, fromY, height] of pieces(down, bottom - top, span)) {
        context.drawImage(sheet, fromX, fromY, width, height, x + left + l, y + top + t, width, height);
      }
    }
  }

  /**
   * Draws the foam washing in and out along each quay.
   *
   * @param context The graphics context
   * @param x The cell's left edge
   * @param y Its top edge
   */
  #wash(context: ExcaliburGraphicsContext, x: number, y: number): void {
    const { left, top, right, bottom } = this.#open;
    const strip = (at: Vector, width: number, height: number): void => context.drawRectangle(at, width, height, WASH.color);

    for (let along = 0; along * this.#tile < this.#size; along++) {
      const start = along * this.#tile;
      // Each tile's foam a little behind the last, so the wash runs along the quay.
      const reach = Math.max(1, Math.round((0.5 + swing(WASH.pace, along * 0.17) / 2) * WASH.reach * this.#tile));
      const across = Math.min(start + this.#tile, right) - Math.max(start, left);
      const down = Math.min(start + this.#tile, bottom) - Math.max(start, top);

      if (this.#shores.has("north") && across > 0) {
        strip(vec(x + Math.max(start, left), y + top), across, reach);
      }

      if (this.#shores.has("south") && across > 0) {
        strip(vec(x + Math.max(start, left), y + bottom - reach), across, reach);
      }

      if (this.#shores.has("west") && down > 0) {
        strip(vec(x + left, y + Math.max(start, top)), reach, down);
      }

      if (this.#shores.has("east") && down > 0) {
        strip(vec(x + right - reach, y + Math.max(start, top)), reach, down);
      }
    }
  }
}

/**
 * A boat or a buoy riding the water: its sprite, rising and falling a little, out of step with the
 * others.
 */
export class Afloat extends Graphic {
  readonly #sprite: Sprite;
  readonly #phase: number;

  /**
   * Sets a sprite afloat.
   *
   * @param sprite The sprite
   * @param phase How far along its rise and fall it starts, in cycles
   */
  constructor(sprite: Sprite, phase: number) {
    super({ width: sprite.width, height: sprite.height });
    this.#sprite = sprite;
    this.#phase = phase;
  }

  /**
   * The area it covers, wherever the water has it.
   *
   * @returns The bounds
   */
  override get localBounds(): BoundingBox {
    return new BoundingBox(0, -BOB.rise, this.#sprite.width, this.#sprite.height + BOB.rise);
  }

  /**
   * Moves the water on. Called by the engine once a frame for the graphic in use.
   *
   * @param elapsed Milliseconds since the last frame
   * @param token The engine's frame token
   */
  tick(elapsed: number, token = 0): void {
    flow(elapsed, token);
  }

  /**
   * Copies it.
   *
   * @returns The copy
   */
  override clone(): Afloat {
    return new Afloat(this.#sprite.clone(), this.#phase);
  }

  /**
   * Draws the sprite as high as the water has it.
   *
   * @param context The graphics context
   * @param x Its left edge
   * @param y Its top edge on still water
   */
  protected override _drawImage(context: ExcaliburGraphicsContext, x: number, y: number): void {
    this.#sprite.draw(context, x, y + swing(BOB.pace, this.#phase) * BOB.rise);
  }
}
