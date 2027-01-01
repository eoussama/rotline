/**
 * More of anything than a run comes to, however long it goes on.
 */
const MOST = 1_000_000_000;

/**
 * Checks that a value is an amount of something: a finite number, none or more.
 *
 * @param value The value
 * @returns Whether it is
 */
export function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Checks that a value is an amount a run could come to, or made of nothing but such amounts, however deep.
 *
 * @param value The value
 * @returns Whether it is
 */
function isSound(value: unknown): boolean {
  return typeof value === "object" && value !== null ? Object.values(value).every(isSound) : isAmount(value) && value <= MOST;
}

/**
 * Takes in tallies another player's device told of, which this one goes on to keep some of: only those there are, each
 * an amount or amounts by name, and only if it could be so. Any other stays as it was.
 *
 * @param told What it told
 * @param own What this device has
 * @returns The tallies
 */
export function soundTallies<TTallies extends object>(told: TTallies, own: TTallies): TTallies {
  const heard = told as Readonly<Record<string, unknown>>;

  return Object.fromEntries(Object.entries(own).map(([name, had]) => {
    const { [name]: value } = heard;
    const alike = value !== null && typeof value === typeof had && Array.isArray(value) === Array.isArray(had);

    return [name, alike && isSound(value) ? value : had];
  })) as TTallies;
}
