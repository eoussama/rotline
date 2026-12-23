/**
 * The points a player must have earned as a survivor, over every run, to reach each rank with them:
 * the first comes with the survivor, and every one makes their ability stronger.
 */
export const MASTERY = [0, 8_000, 25_000, 60_000, 120_000] as const;

/**
 * How far along a player is with a survivor.
 */
export interface TMasteryRank {
  /** Their rank, from 1 */
  readonly rank: number;
  /** How far to the next rank, from 0 to 1, and 1 at the last */
  readonly share: number;
  /** The points the next rank takes, or `null` at the last */
  readonly next: number | null;
}

/**
 * Finds a player's rank with a survivor.
 *
 * @param earned The points they've earned as them, over every run
 * @returns How far along they are
 */
export function masteryOf(earned: number): TMasteryRank {
  const rank = Math.max(1, MASTERY.findLastIndex(needed => earned >= needed) + 1);
  const from = MASTERY[rank - 1] ?? 0;
  const next = MASTERY[rank] ?? null;

  return { rank, next, share: next === null ? 1 : Math.min(1, Math.max(0, (earned - from) / (next - from))) };
}
