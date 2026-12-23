import type { TNullable } from "@eoussama/core";
import { t } from "../core/words";



/**
 * A look a gun takes on as it levels up: its name, the level it starts at, the tint on the gun,
 * if any, and its bullets' color.
 */
export interface TTier {
  readonly name: string;
  readonly from: number;
  readonly gun: TNullable<string>;
  readonly bullet: string;
}

/**
 * How a gun looks as it levels up: plain steel, then bronze, silver, gold, rot-green, blood-red
 * and, past that, void. Coins wear the first ones too.
 */
export const TIERS: readonly TTier[] = [
  { name: t("Steel"), from: 0, gun: null, bullet: "#ffe27a" },
  { name: t("Bronze"), from: 1, gun: "#ffae6b", bullet: "#ffae6b" },
  { name: t("Silver"), from: 5, gun: "#cfe9ff", bullet: "#e6f3ff" },
  { name: t("Gold"), from: 10, gun: "#ffd84a", bullet: "#ffd84a" },
  { name: t("Rot"), from: 15, gun: "#8dff6a", bullet: "#8dff6a" },
  { name: t("Blood"), from: 25, gun: "#ff4a4a", bullet: "#ff6a5a" },
  { name: t("Void"), from: 40, gun: "#b98cff", bullet: "#c9a6ff" },
];

/**
 * How an evolved gun looks, whatever its level: charged cyan, a color no tier wears.
 */
export const EVOLVED: TTier = { name: t("Evolved"), from: Infinity, gun: "#46f0ff", bullet: "#aefcff" };

/**
 * Gets how a gun looks: evolved, or its level's tier.
 *
 * @param level The gun's level
 * @param evolved Whether it has evolved
 * @returns The look
 */
export function lookOf(level: number, evolved: boolean): TTier {
  return evolved ? EVOLVED : tierFor(level);
}

/**
 * Finds the tier a gun's level falls in: the last whose level it has reached.
 *
 * @param level The gun's level
 * @returns The tier, counted from 0 for steel
 */
export function tierAt(level: number): number {
  return Math.max(0, TIERS.findLastIndex(tier => level >= tier.from));
}

/**
 * How much harder every hit lands for each tier a gun climbs past steel: bronze, silver, gold and
 * on, each a leap on top of its upgrades, so a new tier is felt the moment it's reached.
 */
export const TIER_POWER = 1.18;

/**
 * Gets how much harder a gun hits for the tier its level puts it in.
 *
 * @param level The gun's level
 * @returns The factor its damage is multiplied by, 1 for steel
 */
export function tierPower(level: number): number {
  return TIER_POWER ** tierAt(level);
}

/**
 * Gets a tier, clamped to the known tiers.
 *
 * @param tier The tier
 * @returns The tier's look
 */
export function tierOf(tier: number): TTier {
  return TIERS[Math.min(Math.max(tier, 0), TIERS.length - 1)] ?? TIERS[0]!;
}

/**
 * Gets the tier a gun's level falls in.
 *
 * @param level The gun's level
 * @returns The tier's look
 */
export function tierFor(level: number): TTier {
  return tierOf(tierAt(level));
}

/**
 * The color plain steel is written in, as it has no tint of its own.
 */
const STEEL_COLOR = "#c9ced3";

/**
 * Gets the color a tier's name and level are written in.
 *
 * @param tier The tier's look
 * @returns The color, as CSS
 */
export function tierColor(tier: TTier): string {
  return tier.gun ?? STEEL_COLOR;
}
