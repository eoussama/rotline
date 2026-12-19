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
  return Math.floor(value).toLocaleString("en-US");
}
