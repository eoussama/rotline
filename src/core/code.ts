/**
 * The letters of anything that's read out and typed in: no look-alikes such as 0 and O, or 1 and I.
 */
export const CODE_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Makes up a code that's easy to read out and type back in.
 *
 * @param length How many letters it has
 * @param random Dice from 0 up to 1
 * @returns The code
 */
export function spellCode(length: number, random: () => number): string {
  return Array.from({ length }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)] ?? "A").join("");
}
