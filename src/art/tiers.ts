import type { TNullable } from "@eoussama/core";

import { Color } from "excalibur";
import { tierAt, tierColor, tierFor, tierOf } from "../content/tiers";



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
 * Gets the tint for a gun at a level.
 *
 * @param level The gun's level
 * @returns The tint, or `null` for plain steel
 */
export function gunTint(level: number): TNullable<Color> {
  return tierTint(tierAt(level));
}

/**
 * Gets the bullet color for a gun at a level.
 *
 * @param level The gun's level
 * @returns The color
 */
export function bulletColor(level: number): Color {
  return Color.fromHex(tierFor(level).bullet);
}

/**
 * Gets the color a gun at a level glows in, such as the ring as it levels up. Plain steel glows
 * pale gray.
 *
 * @param level The gun's level
 * @returns The color
 */
export function tierGlow(level: number): Color {
  return Color.fromHex(tierColor(tierFor(level)));
}
