import type { Sprite } from "excalibur";

import { ImageSource } from "excalibur";

import { paintCanvas } from "./canvas";



/**
 * The marks laid on the ground for what the player carries: the tile it would be set down on, and
 * where a throw would land.
 */
export type TMarker = "tile" | "landing";

/**
 * How many pixels each marker is painted at per world unit, so it stays sharp zoomed in.
 */
const DENSITY = 2;

/**
 * Each marker's size, in world units.
 */
const SIZES: Readonly<Record<TMarker, number>> = { tile: 32, landing: 22 };

/**
 * The dark edge every mark is outlined in, so it reads on pale pavement and dark asphalt alike.
 */
const EDGE = "rgba(16, 12, 10, 0.75)";

/**
 * Paints each marker in white, to be tinted.
 */
const PAINTERS: Readonly<Record<TMarker, (context: CanvasRenderingContext2D, size: number) => void>> = {
  // A faint fill under four corner brackets: the whole tile, without boxing it in.
  tile: (context, size) => {
    const inset = 3;
    const arm = size * 0.28;

    context.fillStyle = "rgba(255, 255, 255, 0.12)";
    context.fillRect(inset, inset, size - inset * 2, size - inset * 2);
    context.lineCap = "round";
    context.lineJoin = "round";

    for (const [stroke, width] of [[EDGE, 7], ["#ffffff", 3.5]] as const) {
      context.strokeStyle = stroke;
      context.lineWidth = width;

      for (const [x, y, dx, dy] of [[inset, inset, 1, 1], [size - inset, inset, -1, 1], [inset, size - inset, 1, -1], [size - inset, size - inset, -1, -1]] as const) {
        context.beginPath();
        context.moveTo(x, y + dy * arm);
        context.lineTo(x, y);
        context.lineTo(x + dx * arm, y);
        context.stroke();
      }
    }
  },
  // A ring with four ticks pointing in, like a sight on the ground.
  landing: (context, size) => {
    const middle = size / 2;
    const radius = size / 2 - 5;

    for (const [stroke, width] of [[EDGE, 6], ["#ffffff", 3]] as const) {
      context.strokeStyle = stroke;
      context.lineWidth = width;
      context.lineCap = "round";
      context.beginPath();
      context.arc(middle, middle, radius, 0, Math.PI * 2);
      context.stroke();

      for (let tick = 0; tick < 4; tick++) {
        const angle = (tick * Math.PI) / 2;

        context.beginPath();
        context.moveTo(middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius);
        context.lineTo(middle + Math.cos(angle) * radius * 0.55, middle + Math.sin(angle) * radius * 0.55);
        context.stroke();
      }
    }
  },
};

/**
 * Each marker's sprite, painted the first time it's asked for.
 */
const sprites = new Map<TMarker, Sprite>();

/**
 * Gets a marker's sprite, at its size in the world.
 *
 * @param marker Which
 * @returns The sprite, shared: tint the actor's graphics, not the sprite
 */
export function markerSprite(marker: TMarker): Sprite {
  let sprite = sprites.get(marker);

  if (!sprite) {
    const pixels = SIZES[marker] * DENSITY;

    sprite = ImageSource.fromHtmlCanvasElement(paintCanvas(pixels, pixels, context => PAINTERS[marker](context, pixels))).toSprite();
    sprite.scale.setTo(1 / DENSITY, 1 / DENSITY);
    sprites.set(marker, sprite);
  }

  return sprite;
}

/**
 * Paints every marker ahead of time: a painted sprite takes a moment to load, so painted only
 * when first needed, a marker would show blank for that moment.
 */
export function paintMarkers(): void {
  for (const marker of Object.keys(PAINTERS) as TMarker[]) {
    markerSprite(marker);
  }
}
