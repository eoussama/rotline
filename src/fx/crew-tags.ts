import type { TNullable } from "@eoussama/core";
import type { ExcaliburGraphicsContext, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { Color, vec } from "excalibur";

import { paintCanvas } from "../art/canvas";
import { Labels } from "../art/labels";
import { DrawLayer, stamp } from "./draw-layer";



/**
 * The layers it draws on: the rings right over the ground, and the tags right under zombies'.
 */
const RINGS_DEPTH = -0.45;
const TAGS_DEPTH = 9.54;

/**
 * A ring as painted, in pixels: its canvas, how far out it runs, and how thick its line and the dark under it
 * are; and how much smaller it's drawn, how flat, and how strongly.
 */
const RING = { size: 96, radius: 40, line: 7, under: 13, drawn: 0.36, flat: 0.62, opacity: 0.62, own: 0.4 } as const;

/**
 * How a tag is laid out over a player's head, in world units: how high it floats, how high a name and a call are
 * drawn, the bar's size, and the gap between name and bar; and how high an ability's name over theirs is, and how far over it.
 */
const LAYOUT = { over: 3, name: 11.5, call: 14, width: 28, bar: 2.5, gap: 1.5, special: 15, above: 0.5 } as const;

/**
 * How long a call or an ability's name takes to pop in, in seconds, and how much bigger it starts.
 */
const POP = { seconds: 0.16, big: 0.5 } as const;

/**
 * Colors: the bar's back, the time someone down has left, and how far along helping them up is.
 */
const COLORS = {
  back: Color.fromRGB(14, 10, 8, 0.75),
  bleed: Color.fromHex("#d8432f"),
  help: Color.fromHex("#7bd15a"),
} as const;

/**
 * What shows who a player is.
 */
export interface TCrewTag {
  /** Whether they're the one who plays here */
  readonly own: boolean;
  /** Where they stand */
  readonly at: TVec;
  /** How high up their head is drawn */
  readonly head: number;
  readonly name: string;
  readonly color: string;
  /** The share of health they have left, or `null` for a rival's, which nobody's shown */
  readonly health: TNullable<number>;
  /** For someone down, the share of their time that's left, and how far along helping them up is */
  readonly down: TNullable<{ readonly left: number; readonly helped: number }>;
  /** What they're calling, and for how long they have been, in seconds */
  readonly call: TNullable<{ readonly text: string; readonly age: number }>;
  /** Their ability while it goes on, and how long it has, in seconds */
  readonly special: TNullable<{ readonly name: string; readonly color: string; readonly age: number }>;
}

/**
 * Tells players apart: a ring in their own color around everyone's feet, and over teammates' heads their name, a
 * bar once they're hurt or down, what they call, and the ability they let go of.
 */
export class CrewTags {
  /** Who's shown, none in a run played alone */
  tags: readonly TCrewTag[] = [];
  readonly #labels = new Labels();
  /** Each color's ring, painted the first time it's shown */
  readonly #rings = new Map<string, HTMLCanvasElement>();

  /**
   * Adds the layers it draws on to the game.
   *
   * @param scene The game's scene
   */
  constructor(scene: Scene) {
    scene.add(new DrawLayer(RINGS_DEPTH, context => this.tags.forEach(tag => this.#drawRing(context, tag))));
    scene.add(new DrawLayer(TAGS_DEPTH, context => this.tags.forEach(tag => this.#drawTag(context, tag))));
  }

  /**
   * Draws the ring around a player's feet.
   *
   * @param context The graphics context
   * @param tag The player's tag
   */
  #drawRing(context: ExcaliburGraphicsContext, tag: TCrewTag): void {
    const { own, at, color } = tag;
    let ring = this.#rings.get(color);

    if (!ring) {
      ring = paintRing(color);
      this.#rings.set(color, ring);
    }

    stamp(context, ring, { x: at.x, y: at.y, rotation: 0, scale: RING.drawn * RING.flat, stretch: 1 / RING.flat, opacity: own ? RING.own : RING.opacity });
  }

  /**
   * Draws what's over a player's head: their name over a bar, or what they call in its place, with their ability over it.
   *
   * @param context The graphics context
   * @param tag The player's tag
   */
  #drawTag(context: ExcaliburGraphicsContext, tag: TCrewTag): void {
    const { own, at: { x }, head, name, color, health, down, call, special } = tag;
    const foot = head - LAYOUT.over;
    const { helped, left } = down ?? { helped: 0, left: health };
    const bar = helped > 0 ? helped : left;
    const barred = !own && bar !== null && (down !== null || bar < 1);

    if (barred) {
      const left = x - LAYOUT.width / 2;
      const top = foot - LAYOUT.bar;

      context.drawRectangle(vec(left - 0.5, top - 0.5), LAYOUT.width + 1, LAYOUT.bar + 1, COLORS.back);
      context.drawRectangle(vec(left, top), LAYOUT.width * Math.min(1, Math.max(0, bar)), LAYOUT.bar, helped > 0 ? COLORS.help : down ? COLORS.bleed : Color.fromHex(color));
    }

    const y = foot - (barred ? LAYOUT.bar + LAYOUT.gap : 0);

    if (call) {
      this.#labels.draw(context, call.text, color, { x, y }, LAYOUT.call * popOf(call.age));
    }
    else if (!own) {
      this.#labels.draw(context, name, color, { x, y }, LAYOUT.name);
    }

    if (special && !own) {
      this.#labels.draw(context, special.name, special.color, { x, y: y - (call ? LAYOUT.call : LAYOUT.name) - LAYOUT.above }, LAYOUT.special * popOf(special.age));
    }
  }
}

/**
 * Works out how much larger something that just popped in is drawn.
 *
 * @param age How long it's been there, in seconds
 * @returns What multiplies its size
 */
function popOf(age: number): number {
  return 1 + POP.big * Math.max(0, 1 - age / POP.seconds);
}

/**
 * Paints a ring in a color, over a dark one that sets it off from any ground.
 *
 * @param color The color, as CSS
 * @returns The ring
 */
function paintRing(color: string): HTMLCanvasElement {
  const { size, radius, line, under } = RING;

  return paintCanvas(size, size, (context) => {
    for (const [style, width] of [["rgb(20 13 10 / 55%)", under], [color, line]] as const) {
      context.beginPath();
      context.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      context.lineWidth = width;
      context.strokeStyle = style;
      context.stroke();
    }
  });
}
