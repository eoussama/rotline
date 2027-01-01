import type { ExcaliburGraphicsContext } from "excalibur";
import type { TBox, TVec } from "../core/vec";

import { paintCanvas } from "../art/canvas";
import { seededRandom } from "../core/random";
import { SLANT } from "../core/slant";
import { circleTouchesBox } from "../core/vec";
import { stamp } from "./draw-layer";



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
const SIZE = { width: 192, height: 136 } as const;
const ACROSS = 84;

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
 * How a pit opens and goes: the seconds it takes to open up, from how much of its size, how long it lasts and how long it
 * takes to fade away after, and how many there are at most.
 */
const OPENS = 0.22;
const OPENS_FROM = 0.4;
const LASTS = 5;
const FADES = 2;
const MOST = 24;

/**
 * How much nearer the viewer the near edge of a hole is drawn than whoever climbs out of it: next to nothing, so whatever
 * stands in front of them still covers it, and enough to come after them with an outline on.
 */
const NEARER = 0.000001;

/**
 * A pit in the ground.
 */
interface THole {
  readonly pit: TPit;
  readonly at: TVec;
  /** How far its hole reaches from its middle, in world units */
  readonly radius: number;
  /** Seconds since it broke open */
  age: number;
}

/**
 * Paints a pit.
 *
 * @param seed The dice's seed
 * @returns Its pictures
 */
export function paintPit(seed: number): TPit {
  const roll = seededRandom(seed);
  const middle = { x: SIZE.width / 2, y: SIZE.height / 2 };
  const radius = ACROSS / 2;
  // Everything is laid out flat on the ground, and seen from as steep as the town is.
  const at = (angle: number, reach: number, high = 0): TVec => ({ x: middle.x + Math.cos(angle) * reach, y: middle.y + Math.sin(angle) * reach * SLANT - high });
  const shape = (context: CanvasRenderingContext2D, color: string, points: readonly TVec[], by: TVec = { x: 0, y: 0 }): void => {
    context.fillStyle = color;
    context.beginPath();
    points.forEach(({ x, y }) => context.lineTo(x + by.x, y + by.y));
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
    context.beginPath();
    crest.forEach(({ x, y }) => context.lineTo(x, y + 1));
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
      context.beginPath();
      inner.forEach(({ x, y }) => context.lineTo(x, y + 0.7));
      context.stroke();
    }
  };
  const inside = (context: CanvasRenderingContext2D, paint: () => void): void => {
    context.save();
    context.beginPath();
    ring.map(({ angle, hole }) => at(angle, hole)).forEach(({ x, y }) => context.lineTo(x, y));
    context.closePath();
    context.clip();
    paint();
    context.restore();
  };

  return {
    hole: paintCanvas(SIZE.width, SIZE.height, (context) => {
      for (const [color, y] of [["rgba(205, 196, 180, 0.32)", 2], ["rgba(26, 22, 19, 0.85)", 0]] as const) {
        for (const { angle, length, bend, thick } of cracks) {
          const turn = thick / length;

          shape(context, color, [at(angle - turn, radius), at(angle + bend * 0.4, (radius + length) / 2), at(angle + bend, length), at(angle + bend * 0.4 + turn * 0.8, (radius + length) / 2 - 1), at(angle + turn, radius)], { x: 0, y });
        }
      }

      heap(context, false);
      inside(context, () => {
        context.fillStyle = SHADES.dark;
        context.fillRect(0, 0, SIZE.width, SIZE.height);
        // The far side is the one that shows, darker the deeper it goes.
        SHADES.far.toReversed().forEach((shade, step) => shape(context, shade, [
          ...Array.from({ length: 9 }, (_, index) => at(Math.PI + (index / 8) * Math.PI, radius * 1.2)),
          ...Array.from({ length: 9 }, (_, index) => at(Math.PI * 2 - (index / 8) * Math.PI, radius * (1 - roll() * 0.09), step * 9 - 17)),
        ]));
      });
    }),
    brink: paintCanvas(SIZE.width, SIZE.height, (context) => {
      // Whoever's in it goes down into the dark.
      inside(context, () => {
        const shade = context.createLinearGradient(0, middle.y - 6, 0, middle.y + radius * SLANT - 2);

        shade.addColorStop(0, "rgba(23, 19, 16, 0)");
        shade.addColorStop(1, "rgba(23, 19, 16, 0.95)");
        context.fillStyle = shade;
        context.fillRect(0, 0, SIZE.width, SIZE.height);
      });
      heap(context, true);
    }),
  };
}

/**
 * The pits what digs itself out of the ground leaves behind, oldest gone first. They're kept apart from the marks of the
 * fight, so no blood makes way for them.
 */
export class Pits {
  readonly #pits: () => readonly TPit[];
  readonly #holes: THole[] = [];

  /**
   * Starts with the ground whole.
   *
   * @param pits Gets the pictures of pits there are
   */
  constructor(pits: () => readonly TPit[]) {
    this.#pits = pits;
  }

  /**
   * Breaks the ground open, unless it just did there.
   *
   * @param at Where
   * @param radius How far the hole reaches from its middle, in world units
   * @param which Picks one of the looks a pit comes in
   * @returns Draws its near edge over whoever's in it, given the graphics context moved to them and how large they're drawn
   */
  open(at: TVec, radius: number, which: number): (context: ExcaliburGraphicsContext, scale: TVec) => void {
    const pits = this.#pits();
    const pit = pits[which % pits.length];
    let hole = this.#holes.find(({ at: { x, y }, age }) => x === at.x && y === at.y && age < LASTS);

    if (!hole && pit) {
      hole = { pit, at: { x: at.x, y: at.y }, radius, age: 0 };
      this.#holes.splice(0, Math.max(0, this.#holes.length + 1 - MOST));
      this.#holes.push(hole);
    }

    return (context, scale) => {
      if (!hole) {
        return;
      }

      context.save();
      context.material = null;
      context.z += NEARER;
      context.scale(1 / scale.x, 1 / scale.y);
      show(context, hole.pit.brink, { ...hole, at: { x: 0, y: 0 } });
      context.restore();
    };
  }

  /**
   * Ages the pits, dropping those that are gone.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const hole of this.#holes) {
      hole.age += seconds;
    }

    while ((this.#holes[0]?.age ?? 0) > LASTS + FADES) {
      this.#holes.shift();
    }
  }

  /**
   * Draws those in view on the ground.
   *
   * @param context The graphics context
   * @param view What's in view
   */
  draw(context: ExcaliburGraphicsContext, view: TBox): void {
    for (const hole of this.#holes) {
      if (circleTouchesBox(hole.at, hole.radius * (SIZE.width / ACROSS), view)) {
        show(context, hole.pit.hole, hole);
        show(context, hole.pit.brink, hole);
      }
    }
  }

  /**
   * Closes them all.
   */
  reset(): void {
    this.#holes.length = 0;
  }
}

/**
 * Draws one of a pit's pictures as it is now.
 *
 * @param context The graphics context
 * @param image The picture
 * @param hole The pit
 */
function show(context: ExcaliburGraphicsContext, image: HTMLCanvasElement, hole: THole): void {
  const { at: { x, y }, radius, age } = hole;
  const open = OPENS_FROM + (1 - OPENS_FROM) * (1 - (1 - Math.min(1, age / OPENS)) ** 2);

  stamp(context, image, { x, y, rotation: 0, scale: ((radius * 2) / ACROSS) * open, opacity: 1 - Math.max(0, age - LASTS) / FADES });
}
