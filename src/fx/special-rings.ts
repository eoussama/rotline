import type { ExcaliburGraphicsContext, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { blob, paintCanvas } from "../art/canvas";
import { wayOf } from "../core/vec";
import { DrawLayer, stamp } from "./draw-layer";



/**
 * The layers it draws on: the rings on the ground, right over those that tell players apart, and the motes over everyone.
 */
const RINGS_DEPTH = -0.44;
const MOTES_DEPTH = 9.5;

/**
 * A ring as painted, in pixels: how many pieces it's in, how far out they run, how thick they and the dark under them are,
 * and how much of its piece of the way round each fills; and how large it's drawn, and how flat.
 */
const RING = { pieces: 30, radius: 76, line: 9, under: 17, full: 0.72, drawn: 0.36, flat: 0.62 } as const;

/**
 * How big the picture of one of its pieces is, in pixels.
 */
const PIECE = 34;

/**
 * How the ring comes down around its survivor: in so many seconds, from so much larger.
 */
const LANDS = { seconds: 0.28, from: 1.3 } as const;

/**
 * The share of its time from which on an ability is running out, which its ring blinks over, and how often in a second.
 */
const LAST = { share: 0.25, blinks: 3.2 } as const;

/**
 * The glow around their feet: how wide its picture is, in pixels, how large it's drawn, and how strongly.
 */
const GLOW = { size: 128, drawn: 0.62, opacity: 0.5 } as const;

/**
 * The motes that rise off the ring: how many at once, how high, in world units, how often in a second, and how large.
 */
const MOTES = { count: 9, high: 46, pace: 0.75, size: 24, drawn: 0.2 } as const;

/**
 * An ability going on around whoever let it go.
 */
export interface TSpecialMark {
  /** Where they stand */
  readonly at: TVec;
  /** Its color, as a hex code */
  readonly color: string;
  /** How much of it is left, from 0 to 1, and how long it's been on, in seconds */
  readonly share: number;
  readonly age: number;
}

/**
 * What an ability's ring is drawn with, in its color: its pieces side by side in one picture, each as it lies on the
 * ground, lit and gone out, where the middle of each goes, the glow and a mote.
 */
interface TRingArt {
  readonly pieces: HTMLCanvasElement;
  readonly spots: readonly TVec[];
  readonly glow: HTMLCanvasElement;
  readonly mote: HTMLCanvasElement;
}

/**
 * Shows everyone whose ability goes on, and for how long: a ring in its color around the survivor's feet, which goes out
 * piece by piece as its time does, with motes rising off it.
 */
export class SpecialRings {
  /** The abilities going on */
  marks: readonly TSpecialMark[] = [];
  /** What each color's ring is drawn with, painted the first time it's shown */
  readonly #art = new Map<string, TRingArt>();

  /**
   * Adds the layers it draws on to the game.
   *
   * @param scene The game's scene
   */
  constructor(scene: Scene) {
    scene.add(new DrawLayer(RINGS_DEPTH, context => this.marks.forEach(mark => this.#drawRing(context, mark))));
    scene.add(new DrawLayer(MOTES_DEPTH, context => this.marks.forEach(mark => this.#drawMotes(context, mark))));
  }

  /**
   * Draws the ring around a survivor's feet, as much of it as there's time left.
   *
   * @param context The graphics context
   * @param mark Their ability
   */
  #drawRing(context: ExcaliburGraphicsContext, mark: TSpecialMark): void {
    const { at, color, share, age } = mark;
    const { pieces, spots, glow } = this.#artOf(color);
    const landed = Math.min(1, age / LANDS.seconds);
    const size = RING.drawn * (1 + (LANDS.from - 1) * (1 - landed) ** 2);
    const bright = share > LAST.share ? 1 : 0.6 + 0.4 * Math.cos(age * LAST.blinks * Math.PI * 2);
    const { opacity } = context;

    stamp(context, glow, { x: at.x, y: at.y, rotation: 0, scale: GLOW.drawn * RING.flat, stretch: 1 / RING.flat, opacity: landed * bright * GLOW.opacity * (0.85 + 0.15 * Math.sin(age * 5)) });
    context.opacity = landed;

    for (const [index, { x, y }] of spots.entries()) {
      const lit = index < Math.ceil(share * RING.pieces);

      context.opacity = landed * (lit ? bright : 1);
      context.drawImage(pieces, index * PIECE, lit ? 0 : PIECE, PIECE, PIECE, at.x + (x - PIECE / 2) * size, at.y + (y - PIECE / 2) * size, PIECE * size, PIECE * size);
    }

    context.opacity = opacity;
  }

  /**
   * Draws what rises off the ring.
   *
   * @param context The graphics context
   * @param mark The ability
   */
  #drawMotes(context: ExcaliburGraphicsContext, mark: TSpecialMark): void {
    const { at, color, share, age } = mark;
    const { mote } = this.#artOf(color);

    for (let index = 0; index < MOTES.count; index++) {
      const since = age * MOTES.pace + index / MOTES.count;
      const risen = since % 1;
      // Each comes up somewhere else every time.
      const way = wayOf(index * 2.4 + Math.floor(since) * 1.7);
      const reach = RING.radius * RING.drawn * (0.72 + 0.28 * Math.cos(index * 5.1));

      // None starts in the middle of the air as the ring lands, and none is left as it goes out.
      if (age * MOTES.pace >= risen) {
        stamp(context, mote, {
          x: at.x + way.x * reach + Math.sin(since * 7 + index) * 1.5,
          y: at.y + way.y * reach * RING.flat - risen * MOTES.high,
          rotation: 0,
          scale: MOTES.drawn * (1 - 0.5 * risen),
          opacity: Math.sin(Math.PI * risen) * Math.min(1, share * 8),
        });
      }
    }
  }

  /**
   * Gets what an ability's ring is drawn with.
   *
   * @param color Its color, as a hex code
   * @returns It
   */
  #artOf(color: string): TRingArt {
    let art = this.#art.get(color);

    if (!art) {
      art = paintArt(color);
      this.#art.set(color, art);
    }

    return art;
  }
}

/**
 * Paints what an ability's ring is drawn with.
 *
 * @param color Its color, as a hex code
 * @returns It
 */
function paintArt(color: string): TRingArt {
  const { pieces, radius, line, under, full, flat } = RING;
  const turn = (Math.PI * 2) / pieces;
  // It goes out clockwise from the top, so the last piece to go is the one just left of it.
  const middles = Array.from({ length: pieces }, (_, index) => -Math.PI / 2 - (index + 0.5) * turn);
  const spots = middles.map((angle): TVec => ({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * flat }));

  return {
    spots,
    pieces: paintCanvas(pieces * PIECE, PIECE * 2, (context) => {
      for (const [index, angle] of middles.entries()) {
        const spot = spots[index] ?? { x: 0, y: 0 };

        for (const lit of [true, false]) {
          const row = lit ? 0 : PIECE;

          context.save();
          context.beginPath();
          context.rect(index * PIECE, row, PIECE, PIECE);
          context.clip();
          context.translate((index + 0.5) * PIECE - spot.x, row + PIECE / 2 - spot.y);
          context.scale(1, flat);

          // Dark around it sets it off from any ground, and a light heart makes it glow.
          for (const [style, width, fill] of lit ? [["rgb(20 13 10 / 62%)", under, full + 0.2], [color, line, full], ["rgb(255 255 255 / 55%)", line * 0.34, full * 0.8]] as const : [["rgb(20 13 10 / 42%)", line, full]] as const) {
            context.beginPath();
            context.arc(0, 0, radius, angle - (turn * fill) / 2, angle + (turn * fill) / 2);
            context.lineWidth = width;
            context.strokeStyle = style;
            context.stroke();
          }

          context.restore();
        }
      }
    }),
    glow: paintCanvas(GLOW.size, GLOW.size, (context) => {
      blob(context, GLOW.size / 2, GLOW.size / 2, GLOW.size / 2, [`${color}b3`, `${color}6b`, `${color}00`]);
    }),
    mote: paintCanvas(MOTES.size, MOTES.size, (context) => {
      const middle = MOTES.size / 2;

      blob(context, middle, middle, middle, ["#ffffff", color, `${color}59`, `${color}00`]);
    }),
  };
}
