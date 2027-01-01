import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TRoadMark, TRoadPaint } from "../world/road-paint";

import { Actor, vec } from "excalibur";

import { ART_TILE_PIXELS } from "../core/props";
import { seededRandom } from "../core/random";
import { SLANT } from "../core/slant";
import { WAYS } from "../world/lattice";
import { paintCanvas, paintedImage, trace } from "./canvas";
import { artScale } from "./map-art";



/**
 * Where paint on the road draws: on the ground, under the shadows that fall on it.
 */
const PAINT_DEPTH = -0.9;

/**
 * The paint's colors: the ochre the town's own road marks have, white, what's between the finish's white squares, and
 * the thin dark line round it all.
 */
const COLORS = { ochre: "#c8a044", white: "#d9d3c5", dark: "#23211f", line: "rgb(24 19 14 / 72%)" } as const;

/**
 * How much of a cell's width the bands across the road take, and how much of it shows through where the paint has worn
 * off: how many bare patches there are for each tile of it, and how large they are, in tiles.
 */
const LOOK = { across: 5.1, worn: 5, patch: { least: 0.02, most: 0.1 }, line: 0.045 } as const;

/**
 * The seed the paint is worn off from, the same everywhere.
 */
const WORN_SEED = 0x9A17;

/**
 * A mark's shapes, in tiles over the ground from its middle, and the color each is painted in.
 */
type TShapes = readonly (readonly [color: string, points: readonly TVec[]])[];

/**
 * The pictures painted so far, by what they show and which way.
 */
const painted = new Map<string, ReturnType<typeof paintedImage>>();

/**
 * Makes points out of pairs of numbers.
 *
 * @param pairs The pairs
 * @returns The points
 */
function points(...pairs: readonly (readonly [number, number])[]): TVec[] {
  return pairs.map(([x, y]) => ({ x, y }));
}

/**
 * Shapes a chevron that points on along the way.
 *
 * @param x Where its back is
 * @param wide How far it reaches to either side
 * @param thick How thick it is
 * @returns Its corners
 */
function chevron(x: number, wide: number, thick: number): TVec[] {
  const nose = wide * 0.75;

  return points([x, -wide], [x + thick, -wide], [x + thick + nose, 0], [x + thick, wide], [x, wide], [x + nose, 0]);
}

/**
 * Shapes a box.
 *
 * @param x Its left side
 * @param y Its top
 * @param width How wide it is
 * @param height How tall
 * @returns Its corners
 */
function box(x: number, y: number, width: number, height: number): TVec[] {
  return points([x, y], [x + width, y], [x + width, y + height], [x, y + height]);
}

/**
 * Shapes what's painted, as seen going along the way, which is to the right.
 *
 * @param mark What's painted
 * @param side Which side it turns to: 1 for the right hand, -1 for the left, 0 for straight on
 * @param half How far the road reaches to either side of its middle
 * @returns The shapes
 */
function shapesOf(mark: TRoadMark, side: number, half: number): TShapes {
  const { ochre, white, dark } = COLORS;

  switch (mark) {
    case "onward":
      return [-0.95, 0.15].map(x => [ochre, chevron(x, 1, 0.5)] as const);

    case "turn":
      return [[ochre, points([-2, -0.25], [0.65, -0.25], [0.65, 0.9], [1.15, 0.9], [0.4, 1.9], [-0.35, 0.9], [0.15, 0.9], [0.15, 0.25], [-2, 0.25]).map(({ x, y }) => ({ x, y: y * (side || 1) }))]];

    // Painted across the way it came, pointing the way it goes on.
    case "bend": {
      const step = (half * 2) / 3;

      return [-1, 0, 1].map(at => [ochre, chevron(at * step - 0.65, 0.62, 0.55)] as const);
    }

    case "start":
      return [[white, box(-0.2, -half, 0.4, half * 2)]];

    case "checkpoint": {
      const stripes = Math.floor((half * 2) / 0.9);

      return [
        [ochre, box(-0.62, -half, 0.16, half * 2)],
        [ochre, box(0.46, -half, 0.16, half * 2)],
        ...Array.from({ length: stripes }, (_, index): TShapes[number] => {
          const y = (index + 0.5) * ((half * 2) / stripes) - half;

          return [white, points([-0.36, y - 0.05], [-0.36, y - 0.4], [0.36, y + 0.05], [0.36, y + 0.4])];
        }),
      ];
    }

    case "finish": {
      const count = Math.round((half * 2) / 0.5);
      const size = (half * 2) / count;

      return [
        [dark, box(-0.78, -half, 1.56, half * 2)],
        ...Array.from({ length: count * 3 }, (_, index) => ({ row: index % 3, column: Math.floor(index / 3) }))
          .filter(({ row, column }) => (row + column) % 2 === 0)
          .map(({ row, column }): TShapes[number] => [white, box((row - 1.5) * 0.52, column * size - half, 0.52, size)]),
      ];
    }
  }
}

/**
 * Wears paint off here and there.
 *
 * @param context Where it's painted
 * @param reach How far it reaches from its middle, in tiles
 * @param dice The dice for where
 */
function wearOff(context: CanvasRenderingContext2D, reach: number, dice: TRandom): void {
  const { worn, patch: { least, most } } = LOOK;

  context.globalCompositeOperation = "destination-out";

  for (let left = Math.round(worn * (reach * 2) ** 2); left > 0; left--) {
    const [x, y] = [(dice() * 2 - 1) * reach, (dice() * 2 - 1) * reach];
    const size = least + (most - least) * dice() ** 3;

    context.globalAlpha = 0.35 + dice() * 0.65;
    context.beginPath();
    context.ellipse(x, y, size * (1 + dice() * 1.6), size, dice() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
}

/**
 * Paints a mark's picture, lying flat on the ground as the game looks down on it.
 *
 * @param paint What's painted
 * @returns Its picture
 */
function picture(paint: TRoadPaint): ReturnType<typeof paintedImage> {
  const { mark, way, then } = paint;
  const key = `${mark}|${way}|${then}`;
  const done = painted.get(key);

  if (done) {
    return done;
  }

  // One that points the way it goes on lies along that.
  const along = WAYS[mark === "bend" ? then : way];
  const side = mark === "turn" ? WAYS[way].x * WAYS[then].y - WAYS[way].y * WAYS[then].x : 0;
  // The road is as wide whichever way it runs on the screen, so wider over the ground across it.
  const upright = mark === "bend" ? along.y !== 0 : along.y === 0;
  const half = LOOK.across / 2 / (upright ? SLANT : 1);
  const reach = Math.max(half, 2.1) + 0.1;
  const pixels = Math.ceil(reach * 2 * ART_TILE_PIXELS);
  const image = paintedImage(paintCanvas(pixels, pixels, (context) => {
    context.translate(pixels / 2, pixels / 2);
    context.scale(ART_TILE_PIXELS, ART_TILE_PIXELS * SLANT);
    context.rotate(Math.atan2(along.y, along.x));
    context.lineWidth = LOOK.line;
    context.lineJoin = "round";
    context.strokeStyle = COLORS.line;

    for (const [color, corners] of shapesOf(mark, side, half)) {
      trace(context, corners);
      context.closePath();
      context.fillStyle = color;
      context.fill();
      context.stroke();
    }

    wearOff(context, reach, seededRandom(WORN_SEED));
  }));

  painted.set(key, image);

  return image;
}

/**
 * Shows something painted on the road.
 *
 * @param paint What's painted
 * @param tileSize The game's tile size, in world units
 * @returns What shows it
 */
export function showPaint(paint: TRoadPaint, tileSize: number): Actor {
  const size = artScale(tileSize);
  const shown = new Actor({ pos: vec(paint.at.x * tileSize, paint.at.y * tileSize), scale: vec(size, size), z: PAINT_DEPTH });

  shown.graphics.use(picture(paint).toSprite());

  return shown;
}
