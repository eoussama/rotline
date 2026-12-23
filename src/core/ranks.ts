/**
 * Finds what a rank brings, one past the last being the last.
 *
 * @param ranks What each rank brings, from the first
 * @param rank The rank, from 1
 * @returns What it brings
 */
export function atRank<T>(ranks: readonly T[], rank: number): T {
  return ranks[Math.min(Math.max(rank, 1), ranks.length) - 1] ?? ranks[0]!;
}
