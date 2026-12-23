/**
 * Street pieces, by their index in the streets tileset: straight roads (running north to south, or
 * east to west, some cracked), the crossing, T-junctions and corners named by the ways they open,
 * a lot's ground, plain asphalt, a park's lawn, bare earth and the sea.
 */
export const PIECES = { ns: 0, ew: 1, nsCracked: 2, ewCracked: 3, nsCracked2: 4, ewCracked2: 5, crossing: 6, nsw: 7, new: 8, nes: 9, esw: 10, es: 11, sw: 12, nw: 13, ne: 14, lot: 15, asphalt: 16, grass: 17, dirt: 18, sea: 19 } as const;

/**
 * Ground that's soft, a lawn or bare earth: worn with stains, but never cracked.
 */
export const SOFT_PIECES: ReadonlySet<number> = new Set([PIECES.grass, PIECES.dirt]);
