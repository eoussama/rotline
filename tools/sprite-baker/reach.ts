import type { TFramePoint } from "../../src/art/sheet";



/**
 * How opaque a pixel must be to count as solid, so the outline's soft edge doesn't.
 */
const SOLID_ALPHA = 160;

/**
 * How many rows below the top of a frame still count as its top, when finding the middle of it:
 * enough to take in both raised hands, even when one is higher.
 */
const CROWN_ROWS = 10;

/**
 * A baked frame's pixels, and where its corner is from the feet.
 */
export interface TCrop {
  readonly pixels: Pick<ImageData, "data" | "width" | "height">;
  readonly left: number;
  readonly top: number;
}

/**
 * Lists a frame's solid pixels, the outline's soft edge left out.
 *
 * @param crop The frame
 * @param crop.pixels Its pixels
 * @param crop.left Where its left edge is from the feet
 * @param crop.top Where its top edge is
 * @returns Each solid pixel, from the feet
 */
function solidOf({ pixels, left, top }: TCrop): TFramePoint[] {
  const { data, width, height } = pixels;
  const solid: TFramePoint[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > SOLID_ALPHA) {
        solid.push({ x: left + x, y: top + y });
      }
    }
  }

  return solid;
}

/**
 * Finds the point of a frame that reaches farthest one way, such as the tip of a gun's barrel.
 *
 * @param crop The frame
 * @param angle The way to reach, in radians, in screen space
 * @returns The point, from the feet, or the feet themselves if the frame shows nothing
 */
export function tipOf(crop: TCrop, angle: number): TFramePoint {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = -Infinity;
  let found: TFramePoint = { x: 0, y: 0 };

  for (const point of solidOf(crop)) {
    const reach = point.x * dx + point.y * dy;

    if (reach > best) {
      best = reach;
      found = point;
    }
  }

  return found;
}

/**
 * Finds the top of a frame, centered on the span of its highest solid pixels, such as both hands raised
 * over the head.
 *
 * @param crop The frame
 * @returns The point, from the feet, or the feet themselves if the frame shows nothing
 */
export function crownOf(crop: TCrop): TFramePoint {
  const solid = solidOf(crop);
  const top = solid.reduce((highest, point) => Math.min(highest, point.y), Infinity);
  // A band down from the very top, its middle from edge to edge, so a hand held higher than the
  // other doesn't pull it aside.
  const xs = solid.filter(point => point.y <= top + CROWN_ROWS).map(point => point.x);

  return xs.length > 0 ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: top } : { x: 0, y: 0 };
}
