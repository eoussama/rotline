/**
 * How many tiers of threat there are.
 */
export const THREAT_TIERS = 20;

/**
 * A tier of threat, as the armory names it: from `1` up.
 */
export type TThreatId = `${number}`;

/**
 * Every tier, from the first.
 */
export const THREAT_IDS: readonly TThreatId[] = Array.from({ length: THREAT_TIERS }, (_, index) => `${index + 1}` as const);

/**
 * What each tier of threat adds: health and might to every zombie, haste up to a most, and how much more
 * of what a run earns is banked.
 */
export const THREAT_EFFECTS = { health: 0.15, blows: 0.08, speed: { each: 0.02, most: 0.2 }, pay: 0.2 } as const;

/**
 * What the first tier costs, and how much more each one after it does.
 */
export const THREAT_PRICES = { first: 100_000, each: 50_000 } as const;
