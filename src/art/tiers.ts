import type { TNullable } from "@eoussama/core";

import { Color } from "excalibur";
import { lookOf, tierColor, tierOf } from "../content/tiers";



/**
 * Gets a tier's tint, such as for a coin of that worth.
 *
 * @param tier The tier
 * @returns The tint, or `null` for plain steel
 */
export function tierTint(tier: number): TNullable<Color> {
  const { gun } = tierOf(tier);

  return gun === null ? null : Color.fromHex(gun);
}

/**
 * Gets the tint for a gun at a level, or evolved.
 *
 * @param level The gun's level
 * @param evolved Whether it has evolved, which looks the same at any level
 * @returns The tint, or `null` for plain steel
 */
export function gunTint(level: number, evolved = false): TNullable<Color> {
  const { gun } = lookOf(level, evolved);

  return gun === null ? null : Color.fromHex(gun);
}

/**
 * Gets the bullet color for a gun at a level, or evolved.
 *
 * @param level The gun's level
 * @param evolved Whether it has evolved
 * @returns The color
 */
export function bulletColor(level: number, evolved = false): Color {
  return Color.fromHex(lookOf(level, evolved).bullet);
}

/**
 * Gets the color a gun at a level, or evolved, glows in, such as the ring as it levels up. Plain
 * steel glows pale gray.
 *
 * @param level The gun's level
 * @param evolved Whether it has evolved
 * @returns The color
 */
export function tierGlow(level: number, evolved = false): Color {
  return Color.fromHex(tierColor(lookOf(level, evolved)));
}
