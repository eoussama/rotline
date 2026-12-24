/**
 * How many keys a room keeps for players who may still come back.
 */
export const MOST_KEYS = 24;



/**
 * Adds a player's key to a room's. With one too many, that of whoever left longest ago stops working, but never
 * one of someone who's there.
 *
 * @param keys What gets each player back in as who they were, by their number
 * @param peer The number of whoever comes in, higher than any before
 * @param key What gets them back in
 * @param there The numbers of those who are there
 * @returns The keys the room keeps
 */
export function withKey(keys: Readonly<Record<number, string>>, peer: number, key: string, there: readonly number[]): Readonly<Record<number, string>> {
  const known = Object.entries({ ...keys, [peer]: key });
  const oldest = known.length > MOST_KEYS ? known.find(([number]) => !there.includes(Number(number))) : null;

  return Object.fromEntries(known.filter(entry => entry !== oldest));
}
