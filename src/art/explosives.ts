import type { Sprite } from "excalibur";

import type { TExplosive } from "../content/explosives";
import { ImageSource } from "excalibur";

import { paintCanvas } from "./canvas";



/**
 * What's drawn for an explosive: a launcher's shell, a grenade, or a sensor bomb, dark or with
 * its light on.
 */
export type TExplosiveLook = "shell" | TExplosive | "mineLit";

/**
 * How many image pixels each explosive is painted with, drawn at half size, so a grenade is a
 * little over a third of a tile.
 */
const SIZE = 28;

/**
 * Their colors, from the gun pack's palette: olive drab, dark steel and brass.
 */
const COLORS = {
  olive: "#4f5b38",
  oliveLight: "#6e7c4f",
  steel: "#33363a",
  steelLight: "#555a60",
  brass: "#b08a3c",
  red: "#c8352b",
  redLit: "#ff5a40",
  outline: "rgba(26, 20, 16, 0.92)",
} as const;

/**
 * Fills an eight-sided shape, flat and faceted like the kit's models.
 *
 * @param context The canvas
 * @param x Its middle, across
 * @param y Its middle, down
 * @param width Its width
 * @param height Its height
 * @param color Its color
 */
function facet(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string): void {
  context.fillStyle = color;
  context.beginPath();

  for (let corner = 0; corner < 8; corner++) {
    const angle = Math.PI / 8 + (corner * Math.PI) / 4;
    const at = { x: x + Math.cos(angle) * width / 2, y: y + Math.sin(angle) * height / 2 };

    if (corner === 0) {
      context.moveTo(at.x, at.y);
    }
    else {
      context.lineTo(at.x, at.y);
    }
  }

  context.closePath();
  context.fill();
}

/**
 * Paints each look once.
 */
const PAINTERS: Readonly<Record<TExplosiveLook, (context: CanvasRenderingContext2D) => void>> = {
  grenade: (context) => {
    facet(context, 14, 16, 18, 20, COLORS.outline);
    facet(context, 14, 16, 15, 17, COLORS.olive);
    facet(context, 12, 14, 7, 8, COLORS.oliveLight);
    context.fillStyle = COLORS.steel;
    context.fillRect(10, 5, 8, 4);
    context.fillRect(17, 6, 4, 8);
  },
  shell: (context) => {
    facet(context, 14, 15, 16, 20, COLORS.outline);
    facet(context, 14, 16, 13, 17, COLORS.steel);
    facet(context, 14, 9, 11, 8, COLORS.brass);
    facet(context, 12, 15, 5, 7, COLORS.steelLight);
  },
  mine: (context) => {
    facet(context, 14, 15, 26, 18, COLORS.outline);
    facet(context, 14, 15, 23, 15, COLORS.steel);
    facet(context, 14, 13, 17, 9, COLORS.steelLight);
    facet(context, 14, 12, 5, 4, COLORS.red);
  },
  mineLit: (context) => {
    PAINTERS.mine(context);
    facet(context, 14, 12, 9, 7, "rgba(255, 90, 64, 0.45)");
    facet(context, 14, 12, 5, 4, COLORS.redLit);
  },
};

/**
 * Each look's sprite, painted the first time it's asked for.
 */
const sprites = new Map<TExplosiveLook, Sprite>();

/**
 * Gets an explosive's sprite, at its size in the world.
 *
 * @param look What it looks like
 * @returns The sprite
 */
export function explosiveSprite(look: TExplosiveLook): Sprite {
  let sprite = sprites.get(look);

  if (!sprite) {
    sprite = ImageSource.fromHtmlCanvasElement(paintCanvas(SIZE, SIZE, PAINTERS[look])).toSprite();
    sprite.scale.setTo(0.5, 0.5);
    sprites.set(look, sprite);
  }

  return sprite;
}

/**
 * The soft shadow explosives cast, painted the first time it's asked for.
 */
let shadow: Sprite | undefined;

/**
 * Gets the soft shadow an explosive casts on the ground under it.
 *
 * @returns The sprite
 */
export function explosiveShadow(): Sprite {
  shadow ??= ImageSource.fromHtmlCanvasElement(paintCanvas(SIZE, SIZE, (context) => {
    context.fillStyle = "rgba(0, 0, 0, 0.35)";
    context.beginPath();
    context.ellipse(SIZE / 2, SIZE / 2, SIZE * 0.36, SIZE * 0.2, 0, 0, Math.PI * 2);
    context.fill();
  })).toSprite();
  shadow.scale.setTo(0.5, 0.5);

  return shadow;
}
