import { t } from "./words";



export { percentage as percent, wholeNumber as points } from "./words";



/**
 * Formats seconds as minutes and seconds.
 *
 * @param seconds The time
 * @returns The time as `m:ss`
 */
export function clock(seconds: number): string {
  const whole = Math.floor(seconds);

  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Writes a place someone came in, such as `2nd`.
 *
 * @param place The place, 2 or more: the first has words of its own
 * @returns The place
 */
export function ordinal(place: number): string {
  return place === 2 ? t("2nd") : place === 3 ? t("3rd") : t("{place}th", { place });
}

/**
 * Roman numerals and their values, largest first.
 */
const NUMERALS = [["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]] as const;

/**
 * Writes a small whole number in Roman numerals, such as a perk's rank.
 *
 * @param value The number, 1 or more
 * @returns The numerals, such as `IV`
 */
export function roman(value: number): string {
  let left = Math.floor(value);
  let written = "";

  for (const [numeral, worth] of NUMERALS) {
    while (left >= worth) {
      written += numeral;
      left -= worth;
    }
  }

  return written;
}
