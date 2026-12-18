import type { TNullable } from "@eoussama/core";

import { Color } from "excalibur";



/**
 * How a gun looks at each upgrade tier: plain steel, then bronze, silver, gold, and rot-green at
 * the top. The colors tint the gun in the survivor's hands and its bullets.
 */
const TIERS: readonly { readonly name: string; readonly gun: TNullable<string>; readonly bullet: string }[] = [
  { name: "Steel", gun: null, bullet: "#ffe27a" },
  { name: "Bronze", gun: "#ffae6b", bullet: "#ffae6b" },
  { name: "Silver", gun: "#cfe9ff", bullet: "#e6f3ff" },
  { name: "Gold", gun: "#ffd84a", bullet: "#ffd84a" },
  { name: "Rot", gun: "#8dff6a", bullet: "#8dff6a" },
];

/**
 * Gets a tier's look, clamped to the known tiers.
 *
 * @param tier The tier
 * @returns The look
 */
function tierLook(tier: number): (typeof TIERS)[number] {
  return TIERS[Math.min(Math.max(tier, 0), TIERS.length - 1)] ?? TIERS[0]!;
}

/**
 * Gets the tint for a gun at a tier.
 *
 * @param tier The tier
 * @returns The tint, or `null` for plain steel
 */
export function gunTint(tier: number): TNullable<Color> {
  const { gun } = tierLook(tier);

  return gun === null ? null : Color.fromHex(gun);
}

/**
 * Gets the bullet color for a gun at a tier.
 *
 * @param tier The tier
 * @returns The color
 */
export function bulletColor(tier: number): Color {
  return Color.fromHex(tierLook(tier).bullet);
}

/**
 * Gets a tier's name, for the HUD.
 *
 * @param tier The tier
 * @returns The name, such as "Gold"
 */
export function tierName(tier: number): string {
  return tierLook(tier).name;
}
