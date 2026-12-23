import type { Sprite } from "excalibur";

import type { TExplosive } from "../content/explosives";
import { isDefined } from "@eoussama/core";
import { ImageSource } from "excalibur";

import { paintCanvas } from "./canvas";



/**
 * What's drawn for an explosive: a launcher's shell, a grenade, or a sensor bomb, dark or with
 * its light on; or for what zombies throw, a glob of acid or a chunk of rubble.
 */
export type TExplosiveLook = "shell" | TExplosive | "mineLit" | "acid" | "rock";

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
  acid: "#9be04a",
  acidLight: "#d8ff8a",
  acidDark: "#3f7a14",
  rock: "#7d766c",
  rockLight: "#a39b8e",
  rockDark: "#4a453f",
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
  // A glistening glob, dark at its edge and bright where the light catches it.
  acid: (context) => {
    facet(context, 14, 14, 20, 18, "rgba(40, 70, 10, 0.55)");
    facet(context, 14, 14, 16, 14, COLORS.acidDark);
    facet(context, 13, 13, 12, 10, COLORS.acid);
    facet(context, 11, 11, 5, 4, COLORS.acidLight);
  },
  // A jagged chunk of broken road.
  rock: (context) => {
    facet(context, 14, 15, 24, 20, COLORS.outline);
    facet(context, 14, 15, 21, 17, COLORS.rockDark);
    facet(context, 13, 13, 15, 12, COLORS.rock);
    facet(context, 11, 11, 7, 6, COLORS.rockLight);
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
 * Paints every explosive ahead of time: a painted sprite takes a moment to load, so painted only when
 * first needed, it would hold the game up and show blank for that moment.
 */
export function paintExplosives(): void {
  for (const look of Object.keys(PAINTERS) as TExplosiveLook[]) {
    explosiveSprite(look);
  }

  explosiveShadow();
}

/**
 * How many times sharper an explosive is painted for the HUD than in the world, so its icon stays
 * crisp at a slot's size on any screen.
 */
const ICON_SHARPNESS = 4;

/**
 * Each explosive's icon as the mystery box shows it, painted the first time it's asked for.
 */
const prizes = new Map<TExplosive, Sprite>();

/**
 * Gets an explosive's icon as the mystery box shows it over its reel: painted as sharp as the HUD's,
 * and sized like a weapon's icon, the size given.
 *
 * @param explosive Which
 * @param size How wide a weapon's icon is, in its own pixels, to match
 * @returns The sprite
 */
export function explosivePrize(explosive: TExplosive, size: number): Sprite {
  let sprite = prizes.get(explosive);

  if (!sprite) {
    const pixels = SIZE * ICON_SHARPNESS;

    sprite = ImageSource.fromHtmlCanvasElement(paintCanvas(pixels, pixels, (context) => {
      context.scale(ICON_SHARPNESS, ICON_SHARPNESS);
      PAINTERS[explosive](context);
    })).toSprite();
    sprite.scale.setTo(size / pixels, size / pixels);
    prizes.set(explosive, sprite);
  }

  return sprite;
}

/**
 * Each explosive's HUD icon, painted the first time it's asked for.
 */
const icons = new Map<TExplosive, string>();

/**
 * Gets an explosive's HUD icon: the same grenade or bomb the player throws and plants, painted
 * sharper.
 *
 * @param explosive Which
 * @returns The icon, as an image address
 */
export function explosiveIcon(explosive: TExplosive): string {
  let icon = icons.get(explosive);

  if (!isDefined(icon)) {
    icon = paintCanvas(SIZE * ICON_SHARPNESS, SIZE * ICON_SHARPNESS, (context) => {
      context.scale(ICON_SHARPNESS, ICON_SHARPNESS);
      PAINTERS[explosive](context);
    }).toDataURL();
    icons.set(explosive, icon);
  }

  return icon;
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
