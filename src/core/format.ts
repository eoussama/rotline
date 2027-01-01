import { RACE } from "../content/race";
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
 * Writes how far a run got: the round it reached, or how far along a race, or how long the whole way took.
 *
 * @param raced Whether it was a race
 * @param round The round, or in a race the leg, one past the last for a race run to its end
 * @param seconds How long it took
 * @returns It, in words
 */
export function reached(raced: boolean, round: number, seconds: number): string {
  if (!raced) {
    return t("Round {round}", { round });
  }

  return round > RACE.legs ? t("Across town in {time}", { time: clock(seconds) }) : t("Leg {leg} of {all}", { leg: round, all: RACE.legs });
}

/**
 * Writes a place someone came in, such as `2nd`.
 *
 * @param place The place, from 1
 * @returns The place
 */
export function ordinal(place: number): string {
  return place === 1 ? t("1st") : place === 2 ? t("2nd") : place === 3 ? t("3rd") : t("{place}th", { place });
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
