/**
 * The color each player in a room goes by, in the order they came in: on their name, over their head and on the
 * marks that point at them. Told apart by brightness too, for those who don't tell all colors apart.
 */
export const SEAT_COLORS = ["#ffb454", "#62c8ff", "#a4e86a", "#f08cff"] as const;

/**
 * The color of a player's seat.
 *
 * @param seat Whose
 * @returns The color
 */
export function seatColor(seat: number): string {
  return SEAT_COLORS[seat % SEAT_COLORS.length] ?? SEAT_COLORS[0];
}
