import type { TMarkKind } from "../core/car-marks";

import { MARK_REACH } from "../core/car-marks";
import { seededRandom } from "../core/random";
import { blob, paintCanvas } from "./canvas";



/**
 * How many pixels of a mark's picture go to a world unit, and how much of its picture a mark fills, leaving room for
 * its soft edge.
 */
const DETAIL = 4;
const FILLS = 0.86;

/**
 * How a dent is shaded, with the light caught on its lower rim, that much lower in world units.
 */
const DENT = { hollow: "rgba(20, 18, 20, 0.42)", rim: "rgba(255, 246, 232, 0.3)", drop: 1.2, corners: 5 } as const;

/**
 * Soot's color from the middle of each of its puffs out, and how many there are, one running into the next.
 */
const SOOT = { stops: ["rgba(24, 20, 18, 0.34)", "rgba(24, 20, 18, 0.24)", "rgba(24, 20, 18, 0)"], puffs: 4 } as const;

/**
 * A hole shot through a panel, and the bare metal around it.
 */
const HOLE = { bare: "rgba(214, 208, 198, 0.75)", dark: "#171412", wide: 0.58 } as const;

/**
 * How many shapes each kind of mark comes in.
 */
const SHAPES: Readonly<Record<TMarkKind, number>> = { dent: 5, soot: 3, hole: 1 };

/**
 * A mark's picture, and how large to draw it for one that reaches a world unit from its middle.
 */
export interface TMarkPicture {
  readonly image: HTMLCanvasElement;
  readonly scale: number;
}

/**
 * Fills an angular patch.
 *
 * @param context The canvas
 * @param corners Its corners
 * @param drop How far below them to draw it
 * @param color Its color
 */
function facet(context: CanvasRenderingContext2D, corners: readonly (readonly [x: number, y: number])[], drop: number, color: string): void {
  context.fillStyle = color;
  context.beginPath();
  corners.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y + drop) : context.lineTo(x, y + drop)));
  context.closePath();
  context.fill();
}

/**
 * What paints each kind of mark around the middle of its canvas, reaching so many pixels from it.
 */
const PAINT: Readonly<Record<TMarkKind, (context: CanvasRenderingContext2D, reach: number, flat: number, seed: number) => void>> = {
  dent: (context, reach, flat, seed) => {
    const random = seededRandom(seed);
    const corners = Array.from({ length: DENT.corners }, (_, corner) => {
      const angle = ((corner + random() * 0.7) / DENT.corners) * Math.PI * 2;
      const far = reach * (0.55 + random() * 0.45);

      return [Math.cos(angle) * far, Math.sin(angle) * far * flat] as const;
    });

    facet(context, corners, DENT.drop * DETAIL, DENT.rim);
    facet(context, corners, 0, DENT.hollow);
  },
  soot: (context, reach, flat, seed) => {
    const random = seededRandom(seed);

    context.scale(1, flat);

    for (let puff = 0; puff < SOOT.puffs; puff++) {
      const angle = ((puff + random() * 0.8) / SOOT.puffs) * Math.PI * 2;
      const radius = reach * (0.45 + random() * 0.25);

      blob(context, Math.cos(angle) * (reach - radius), Math.sin(angle) * (reach - radius), radius, SOOT.stops);
    }
  },
  hole: (context, reach) => {
    for (const [radius, color] of [[reach, HOLE.bare], [reach * HOLE.wide, HOLE.dark]] as const) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.fill();
    }
  },
};

/**
 * The pictures painted so far, each shape of a kind once for every car.
 */
const painted = new Map<TMarkKind, readonly TMarkPicture[]>();

/**
 * Paints every shape of a kind of mark.
 *
 * @param kind The kind
 * @returns Their pictures
 */
function paintKind(kind: TMarkKind): readonly TMarkPicture[] {
  const { most, flat } = MARK_REACH[kind];
  const reach = most * DETAIL;
  const size = Math.ceil((reach * 2) / FILLS);

  return Array.from({ length: SHAPES[kind] }, (_, shape) => ({
    image: paintCanvas(size, size, (context) => {
      context.translate(size / 2, size / 2);
      PAINT[kind](context, reach, flat, shape + 1);
    }),
    scale: 1 / reach,
  }));
}

/**
 * Gets a mark's picture.
 *
 * @param kind Its kind
 * @param shape Which of its shapes, from 0 up to 1
 * @returns The picture
 */
export function markPicture(kind: TMarkKind, shape: number): TMarkPicture {
  const shapes = painted.get(kind) ?? paintKind(kind);

  painted.set(kind, shapes);

  return shapes[Math.floor(shape * shapes.length)]!;
}
