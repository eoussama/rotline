/**
 * Builds a record with one entry per key.
 *
 * @param keys The keys
 * @param build Builds a key's entry
 * @returns The record
 */
export function recordOf<K extends string, T>(keys: readonly K[], build: (key: K) => T): Readonly<Record<K, T>> {
  return Object.fromEntries(keys.map(key => [key, build(key)])) as Record<K, T>;
}
