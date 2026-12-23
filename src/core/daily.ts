/**
 * How many times over a day's first daily run banks its points. Any more that day are practice and
 * bank nothing: with everything unlocked they earn far more than a player's own runs, and would make
 * unlocking anything pointless.
 */
export const DAILY_BONUS = 2;

/**
 * Names a day the same way everywhere in the world, such as `2026-12-22`.
 *
 * @param at The time, in milliseconds since 1970
 * @returns The day
 */
export function dayOf(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Names the seed of a day's run, the same for every player.
 *
 * @param day The day
 * @returns The seed's text
 */
export function dailySeed(day: string): string {
  return `DAILY ${day}`;
}
