import type { TVec } from "../core/vec";

import { seededRandom } from "../core/random";
import { SLANT } from "../core/slant";
import { paintCanvas, trace } from "./canvas";



/**
 * The ground broken open where something dug itself out of it, in two pictures: the hole with what's behind it, and
 * what was thrown up in front of it, which is drawn over whoever still stands in the hole.
 */
export interface TPit {
  readonly hole: HTMLCanvasElement;
  readonly brink: HTMLCanvasElement;
}

/**
 * How big a pit's pictures are, in pixels, and how far across the hole in them is.
 */
export const PIT_SIZE = { width: 192, height: 136 } as const;
export const PIT_ACROSS = 84;

/**
 * How many points the edge of a hole and of the earth thrown up round it have.
 */
const POINTS = 22;

/**
 * The art's flat shades for broken ground: a slab's face, its edge that catches the light and its broken side, the
 * earth thrown up, where it catches the light and where it doesn't, the hole's far side, and the dark down it.
 */
const SHADES = {
  slabs: ["#6f685f", "#625c54", "#7b7368"],
  light: "#989080",
  side: "#3f3933",
  earth: "#4b3d30",
  lit: "#625140",
  shade: "#33291f",
  far: ["#3a2e24", "#2a211a"],
  dark: "#171310",
} as const;

/**
 * Paints a pit.
 *
 * @param seed The dice's seed
 * @returns Its pictures
 */
export function paintPit(seed: number): TPit {
  const roll = seededRandom(seed);
  const middle = { x: PIT_SIZE.width / 2, y: PIT_SIZE.height / 2 };
  const radius = PIT_ACROSS / 2;
  // Everything is laid out flat on the ground, and seen from as steep as the town is.
  const at = (angle: number, reach: number, high = 0): TVec => ({ x: middle.x + Math.cos(angle) * reach, y: middle.y + Math.sin(angle) * reach * SLANT - high });
  const shape = (context: CanvasRenderingContext2D, color: string, points: readonly TVec[], by?: TVec): void => {
    context.fillStyle = color;
    trace(context, points, by);
    context.closePath();
    context.fill();
  };
  const ring = Array.from({ length: POINTS }, (_, index) => {
    const angle = (index / POINTS) * Math.PI * 2;

    return { angle, hole: radius * (0.9 + roll() * 0.14), crest: radius * (1.1 + roll() * 0.1), foot: radius * (1.28 + roll() * 0.34), high: 3 + roll() * 4 };
  });
  const cracks = Array.from({ length: 7 }, (_, index) => ({ angle: ((index + (roll() - 0.5) * 0.8) / 7) * Math.PI * 2, length: radius * (1.65 + roll() * 0.55), bend: (roll() - 0.5) * 0.44, thick: 4 + roll() * 3 }));
  // Slabs of what the ground was lie tilted on the earth, here and there.
  const slabs = Array.from({ length: 7 }, (_, index) => ({
    way: ((index + 0.2 + roll() * 0.6) / 7) * Math.PI * 2,
    reach: radius * (1.14 + roll() * 0.2),
    wide: 0.13 + roll() * 0.14,
    deep: radius * (0.16 + roll() * 0.16),
    high: 3 + roll() * 6,
    lean: (roll() - 0.5) * 0.2,
    face: SHADES.slabs[Math.floor(roll() * SHADES.slabs.length)] ?? SHADES.slabs[0],
  }));
  const clods = Array.from({ length: 26 }, () => ({ way: roll() * Math.PI * 2, reach: radius * (1.1 + roll() * roll() * 0.95), size: 1.8 + roll() * 3.2, stone: roll() < 0.35 }));
  const facing = (way: number, front: boolean): boolean => (Math.sin(way) >= 0) === front;
  const heap = (context: CanvasRenderingContext2D, front: boolean): void => {
    // Half the ring at a time, a point past each end so the halves meet.
    const half = [...ring, ...ring].slice(front ? 0 : POINTS / 2, (front ? 0 : POINTS / 2) + POINTS / 2 + 1);
    const back = half.toReversed();
    const crest = half.map(({ angle, crest: reach, high }) => at(angle, reach, high));

    shape(context, "rgba(20, 17, 14, 0.4)", [...half.map(({ angle, foot }) => at(angle, foot * 1.05)), ...back.map(({ angle, hole }) => at(angle, hole))], { x: 2, y: 3 });
    shape(context, SHADES.earth, [...half.map(({ angle, foot }) => at(angle, foot)), ...back.map(({ angle, crest: reach, high }) => at(angle, reach, high))]);
    shape(context, front ? SHADES.shade : SHADES.lit, [...crest, ...back.map(({ angle, hole }) => at(angle, hole))]);
    context.strokeStyle = SHADES.lit;
    context.lineWidth = 2.2;
    context.lineJoin = "round";
    trace(context, crest, { x: 0, y: 1 });
    context.stroke();

    for (const { way, reach, size, stone } of clods.filter(clod => facing(clod.way, front))) {
      const { x, y } = at(way, reach, 2);
      const lump = [[-1, 0.5], [-0.6, -0.7], [0.4, -0.9], [1, -0.1], [0.6, 0.8]].map(([dx = 0, dy = 0]) => ({ x: x + dx * size, y: y + dy * size * 0.8 }));

      shape(context, SHADES.dark, lump, { x: 1, y: 1.6 });
      shape(context, stone ? SHADES.slabs[0] : SHADES.lit, lump);
    }

    for (const { way, reach, wide, deep, high, lean, face } of slabs.filter(slab => facing(slab.way, front))) {
      // Pushed up from below, its inner edge stands off the ground and its outer one lies on it.
      const inner = [at(way - wide, reach - deep, high), at(way + wide, reach - deep * (1 + lean), high)];
      const outer = [at(way + wide * 1.15, reach + deep), at(way + lean, reach + deep * 1.25), at(way - wide * 0.9, reach + deep * 0.85)];

      shape(context, "rgba(18, 15, 12, 0.55)", [...inner, ...outer], { x: 2, y: 3 });
      shape(context, SHADES.side, [...inner, at(way + wide, reach - deep, high - 4), at(way - wide, reach - deep, high - 4)]);
      shape(context, face, [...inner, ...outer]);
      context.strokeStyle = SHADES.light;
      context.lineWidth = 1.5;
      trace(context, inner, { x: 0, y: 0.7 });
      context.stroke();
    }
  };
  const inside = (context: CanvasRenderingContext2D, paint: () => void): void => {
    context.save();
    trace(context, ring.map(({ angle, hole }) => at(angle, hole)));
    context.closePath();
    context.clip();
    paint();
    context.restore();
  };

  return {
    hole: paintCanvas(PIT_SIZE.width, PIT_SIZE.height, (context) => {
      for (const [color, y] of [["rgba(205, 196, 180, 0.32)", 2], ["rgba(26, 22, 19, 0.85)", 0]] as const) {
        for (const { angle, length, bend, thick } of cracks) {
          const turn = thick / length;

          shape(context, color, [at(angle - turn, radius), at(angle + bend * 0.4, (radius + length) / 2), at(angle + bend, length), at(angle + bend * 0.4 + turn * 0.8, (radius + length) / 2 - 1), at(angle + turn, radius)], { x: 0, y });
        }
      }

      heap(context, false);
      inside(context, () => {
        context.fillStyle = SHADES.dark;
        context.fillRect(0, 0, PIT_SIZE.width, PIT_SIZE.height);
        // The far side is the one that shows, darker the deeper it goes.
        SHADES.far.toReversed().forEach((shade, step) => shape(context, shade, [
          ...Array.from({ length: 9 }, (_, index) => at(Math.PI + (index / 8) * Math.PI, radius * 1.2)),
          ...Array.from({ length: 9 }, (_, index) => at(Math.PI * 2 - (index / 8) * Math.PI, radius * (1 - roll() * 0.09), step * 9 - 17)),
        ]));
      });
    }),
    brink: paintCanvas(PIT_SIZE.width, PIT_SIZE.height, (context) => {
      // Whoever's in it goes down into the dark.
      inside(context, () => {
        const shade = context.createLinearGradient(0, middle.y - 6, 0, middle.y + radius * SLANT - 2);

        shade.addColorStop(0, "rgba(23, 19, 16, 0)");
        shade.addColorStop(1, "rgba(23, 19, 16, 0.95)");
        context.fillStyle = shade;
        context.fillRect(0, 0, PIT_SIZE.width, PIT_SIZE.height);
      });
      heap(context, true);
    }),
  };
}
