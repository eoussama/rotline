import type { ExcaliburGraphicsContext, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { paintCanvas } from "../art/canvas";
import { DrawLayer, stamp } from "./draw-layer";



/**
 * Over everyone, under the names over their heads.
 */
const DEPTH = 9.5;

/**
 * The mark as it's painted: a slim arc, thickest in its middle, its size, how far out it bends, how much of the
 * way around it goes and how thick it is, in pixels of its picture.
 */
const ARC = { size: 192, radius: 82, spread: 0.52, thick: 13, rim: 3 } as const;

/**
 * How large it's drawn, how long each stays, in seconds, how much it bulges as it comes, how alike two ways have
 * to be to be one, in radians, and the most there are at once.
 */
const SHOWN = { scale: 0.62, seconds: 1.1, bulge: 0.22, same: 0.5, most: 4 } as const;

/**
 * One way the player was hit from.
 */
interface TMark {
  readonly angle: number;
  age: number;
}

/**
 * Paints the arc, bent around the way to the right.
 *
 * @returns The picture
 */
function paintArc(): HTMLCanvasElement {
  const { size, radius, spread, thick, rim } = ARC;

  return paintCanvas(size, size, (context) => {
    const middle = size / 2;

    for (const [style, grown] of [["rgb(20 8 6 / 70%)", rim], ["#e0483a", 0]] as const) {
      const ends = spread + grown / radius;
      const outer = radius + grown;
      const [across, up] = [outer * Math.cos(ends), outer * Math.sin(ends)];

      context.beginPath();
      context.arc(middle, middle, outer, -ends, ends);
      // Its inner edge bends less, so it thins out to a point at each end.
      context.quadraticCurveTo(middle + 2 * (radius - thick - grown) - across, middle, middle + across, middle - up);
      context.closePath();
      context.fillStyle = style;
      context.fill();
    }
  });
}

/**
 * Shows a player which way rivals hit them from: an arc around them on that side, for a moment.
 */
export class HitMarks {
  #marks: readonly TMark[] = [];
  #at: TVec = { x: 0, y: 0 };
  #arc: HTMLCanvasElement | null = null;

  /**
   * Adds it to the scene, showing nothing.
   *
   * @param scene The scene
   */
  constructor(scene: Scene) {
    scene.add(new DrawLayer(DEPTH, context => this.#draw(context)));
  }

  /**
   * Marks a hit.
   *
   * @param travel The way it went
   */
  add(travel: TVec): void {
    const angle = Math.atan2(-travel.y, -travel.x);
    const near = ({ angle: other }: TMark): boolean => Math.cos(other - angle) > Math.cos(SHOWN.same);

    this.#marks = [...this.#marks.filter(mark => !near(mark)), { angle, age: 0 }].slice(-SHOWN.most);
  }

  /**
   * Moves them with the player, and lets them go.
   *
   * @param at Where the middle of the player is
   * @param seconds The seconds that passed
   */
  update(at: TVec, seconds: number): void {
    if (this.#marks.length === 0) {
      return;
    }

    this.#at = { x: at.x, y: at.y };
    this.#marks.forEach(mark => (mark.age += seconds));
    this.#marks = this.#marks.filter(({ age }) => age < SHOWN.seconds);
  }

  /**
   * Takes them all away.
   */
  clear(): void {
    this.#marks = [];
  }

  /**
   * Draws them.
   *
   * @param context What to draw with
   */
  #draw(context: ExcaliburGraphicsContext): void {
    const { x, y } = this.#at;

    for (const { angle, age } of this.#marks) {
      const done = age / SHOWN.seconds;

      this.#arc ??= paintArc();
      stamp(context, this.#arc, { x, y, rotation: angle, scale: SHOWN.scale * (1 + SHOWN.bulge * Math.max(0, 1 - done * 5)), opacity: 0.9 * (1 - done ** 2) });
    }
  }
}
