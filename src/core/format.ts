import { wholeNumber } from "./words";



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
 * Formats a whole number with thousands separators.
 *
 * @param value The number
 * @returns The formatted number, such as `12,480`
 */
export function points(value: number): string {
  return wholeNumber(value);
}

/**
 * Formats a share as a percentage.
 *
 * @param share The share, 1 for all of it
 * @returns The percentage, such as `35%`
 */
export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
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
