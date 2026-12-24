/**
 * How many keys a room keeps for players who may still come back.
 */
export const MOST_KEYS = 24;



/**
 * Adds a player's key to a room's. With too many of them, the ones of whoever left longest ago stop working,
 * but never one of someone who's there.
 *
 * @param keys What gets each player back in as who they were, by their number
 * @param peer The number of whoever comes in
 * @param key What gets them back in
 * @param there The numbers of those who are there
 * @returns The keys the room keeps
 */
export function withKey(keys: Readonly<Record<number, string>>, peer: number, key: string, there: readonly number[]): Readonly<Record<number, string>> {
  const known = Object.entries({ ...keys, [peer]: key });
  const old = known.filter(([number]) => Number(number) !== peer && !there.includes(Number(number))).slice(0, Math.max(0, known.length - MOST_KEYS));

  return Object.fromEntries(known.filter(entry => !old.includes(entry)));
}
