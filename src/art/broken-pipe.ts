import type { Graphic, ImageSource } from "excalibur";

import { vec } from "excalibur";

import { paintCanvas } from "./canvas";
import { artScale } from "./map-art";
import { paintedImage } from "./painted-image";



/**
 * How big what's left of a burst hydrant is, in map art pixels: the flange still bolted to the ground,
 * seen from the same slant as every prop, with the open pipe in it.
 */
const PIPE = { width: 30, height: 18 } as const;

/**
 * Its colors: the dark line round everything, the hydrant's own red in light and in shade, and the
 * pipe's bare iron and its dark inside.
 */
const COLORS = { line: "#2a2622", lit: "#a3323a", shade: "#7c252b", iron: "#8a847d", hole: "#17191b", bolt: "#4b2023" } as const;

/**
 * The flange, painted once.
 */
let painted: ImageSource | undefined;

/**
 * Draws what's left of a hydrant once it has burst, flat on the ground, so it's walked right over.
 *
 * @param tileSize The size of a tile, in world units
 * @returns Its graphic
 */
export function brokenPipe(tileSize: number): Graphic {
  painted ??= paintedImage(paintCanvas(PIPE.width, PIPE.height, (context) => {
    const oval = (x: number, y: number, across: number, down: number, color: string): void => {
      context.fillStyle = color;
      context.beginPath();
      context.ellipse(x, y, across, down, 0, 0, Math.PI * 2);
      context.fill();
    };

    oval(15, 10, 14, 7.5, COLORS.line);
    oval(15, 10, 12.7, 6.3, COLORS.shade);
    oval(15, 9, 12.7, 5.8, COLORS.lit);

    for (const [x, y] of [[5.6, 9], [10, 5.4], [20, 5.4], [24.4, 9], [20, 12.6], [10, 12.6]] as const) {
      oval(x, y, 1.3, 0.9, COLORS.bolt);
    }

    // The pipe, torn open where the hydrant came off it.
    context.fillStyle = COLORS.line;
    context.beginPath();
    [[8.4, 9], [9.4, 5.6], [12, 4.2], [14.2, 5], [16, 3], [18.6, 4.4], [21, 6], [21.6, 9.4], [19, 12.2], [15, 13], [11, 12.2]].forEach(([x = 0, y = 0], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.fill();
    oval(15, 8.7, 5.6, 3.4, COLORS.iron);
    oval(15, 9, 4.3, 2.5, COLORS.hole);
  }));

  const sprite = painted.toSprite();
  const scale = artScale(tileSize);

  sprite.scale = vec(scale, scale);

  return sprite;
}
