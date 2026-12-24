import type { TProfile } from "../systems/seat";
import type { TLedgerNews } from "./ledger";



/**
 * What one player has to themselves, such as their guns, their perks and their points, as last told to someone else:
 * whoever takes the run over from its host needs everyone's.
 */
export interface TSpare {
  /** What they brought, which is who they are, too */
  readonly profile: TProfile;
  /** What's so of it, by section and key */
  readonly news: ReadonlyMap<string, TLedgerNews>;
  /** How much they have of all that's used up, in the order it's always told */
  readonly counts: readonly number[];
}

/**
 * What everyone has to themselves, by seat.
 */
export type TSpares = ReadonlyMap<number, TSpare>;

/**
 * Notes what changed of what a player has to themselves.
 *
 * @param before What they had
 * @param news What changed
 * @param counts How much they have of what's used up
 * @returns What they have now
 */
export function spareAfter(before: TSpare, news: readonly TLedgerNews[], counts: readonly number[]): TSpare {
  const all = new Map(before.news);

  for (const change of news) {
    const [section, key, ...what] = change;

    if (what.length > 0) {
      all.set(`${section} ${key}`, change);
    }
    else {
      all.delete(`${section} ${key}`);
    }
  }

  return { ...before, news: all, counts };
}
