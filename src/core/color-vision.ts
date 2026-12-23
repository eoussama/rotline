import type { TColorVision } from "./preferences";



/**
 * Three rows of three: what red, green and blue each become of a color's own.
 */
export type TColorShift = readonly [TRow, TRow, TRow];
type TRow = readonly [number, number, number];
type TIndex = 0 | 1 | 2;

/**
 * Colors as they are.
 */
const AS_THEY_ARE: TColorShift = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/**
 * How someone who can't tell one of the three apart sees colors, from Machado, Oliveira and Fernandes'
 * model of it (2009).
 */
const SEEN: Readonly<Record<Exclude<TColorVision, "full">, TColorShift>> = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

/**
 * Where what they miss goes instead: into the colors they do tell apart.
 */
const MOVED: Readonly<Record<Exclude<TColorVision, "full">, TColorShift>> = {
  protan: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  deutan: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  tritan: [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]],
};

/**
 * Works out how the game's colors shift for a player to tell them apart: what they'd miss of each moves
 * into colors they see. Grays stay as they are.
 *
 * @param vision How the player sees colors
 * @returns The shift
 */
export function colorShift(vision: TColorVision): TColorShift {
  if (vision === "full") {
    return AS_THEY_ARE;
  }

  const seen = SEEN[vision];
  const moved = MOVED[vision];
  // How much of each color they miss of another.
  const missed = (of: TIndex, color: TIndex): number => AS_THEY_ARE[of][color] - seen[of][color];
  const cell = (row: TIndex, column: TIndex): number => AS_THEY_ARE[row][column] + moved[row][0] * missed(0, column) + moved[row][1] * missed(1, column) + moved[row][2] * missed(2, column);
  const row = (index: TIndex): TRow => [cell(index, 0), cell(index, 1), cell(index, 2)];

  return [row(0), row(1), row(2)];
}
