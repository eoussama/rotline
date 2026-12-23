import type { TNullable } from "@eoussama/core";
import type { TWallTier } from "../content/building";
import type { TTile } from "./grid";
import type { TBox, TVec } from "./vec";

import { BUILD_RULES, WALL_TIERS, WALLS } from "../content/building";
import { boxMiddle } from "./vec";



/**
 * What a piece of the player's base is: a wall or a gate, and what it's made of.
 */
export interface TPieceKind {
  readonly gate: boolean;
  readonly tier: TWallTier;
}

/**
 * The four sides of a tile, as bits, so the sides a wall carries on from fit in one number: up, right,
 * down and left.
 */
export const EDGES = { up: 1, right: 2, down: 4, left: 8 } as const;

/**
 * The sides across the screen, and up and down it.
 */
const ACROSS = EDGES.left | EDGES.right;
const ALONG = EDGES.up | EDGES.down;

/**
 * Where the tile on each side is, clockwise from the one above.
 */
export const BESIDE: readonly { readonly edge: number; readonly dx: number; readonly dy: number }[] = [
  { edge: EDGES.up, dx: 0, dy: -1 },
  { edge: EDGES.right, dx: 1, dy: 0 },
  { edge: EDGES.down, dx: 0, dy: 1 },
  { edge: EDGES.left, dx: -1, dy: 0 },
];

/**
 * The least toll of a piece about to break, as a share of what it asks new.
 */
const LEAST_TOLL = 0.25;

/**
 * Rounds a price to the nearest step, never to nothing.
 *
 * @param price The price
 * @returns The price rounded
 */
function rounded(price: number): number {
  return Math.max(BUILD_RULES.priceStep, Math.round(price / BUILD_RULES.priceStep) * BUILD_RULES.priceStep);
}

/**
 * Gets what a piece is worth before anything makes it dearer.
 *
 * @param kind The piece
 * @returns Its worth, in points
 */
function worthOf(kind: TPieceKind): number {
  return WALLS[kind.tier].price * (kind.gate ? BUILD_RULES.gate.price : 1);
}

/**
 * Gets what the prompts call a piece.
 *
 * @param kind The piece
 * @returns Its name
 */
export function pieceName(kind: TPieceKind): string {
  return WALLS[kind.tier][kind.gate ? "gate" : "wall"];
}

/**
 * Gets what building a piece costs, dearer the more of them stand.
 *
 * @param kind The piece
 * @param standing How many pieces stand already
 * @param discount Multiplies it, such as with a perk
 * @returns The price, in points
 */
export function piecePrice(kind: TPieceKind, standing: number, discount = 1): number {
  return rounded(worthOf(kind) * BUILD_RULES.growth ** standing * discount);
}

/**
 * Gets what making a piece over into the next make costs: the difference between the two.
 *
 * @param kind The piece as it is
 * @param to What it's made over into
 * @param standing How many other pieces stand
 * @param discount Multiplies it, such as with a perk
 * @returns The price, in points
 */
export function upgradePrice(kind: TPieceKind, to: TWallTier, standing: number, discount = 1): number {
  return rounded((worthOf({ ...kind, tier: to }) - worthOf(kind)) * BUILD_RULES.growth ** standing * discount);
}

/**
 * Finds what a piece can be made over into: the next make up, once it's unlocked.
 *
 * @param tier What it's made of
 * @param open The makes unlocked
 * @returns The next make, or `null` for the best there is
 */
export function nextTier(tier: TWallTier, open: ReadonlySet<TWallTier>): TNullable<TWallTier> {
  const next = WALL_TIERS[WALL_TIERS.indexOf(tier) + 1];

  return next !== undefined && open.has(next) ? next : null;
}

/**
 * Gets how much a piece takes to break, new.
 *
 * @param kind The piece
 * @param lasting Multiplies it, such as for a survivor good at building
 * @returns Its health, in a walker's blows
 */
export function pieceHealth(kind: TPieceKind, lasting = 1): number {
  return WALLS[kind.tier].health * (kind.gate ? BUILD_RULES.gate.health : 1) * lasting;
}

/**
 * Mends a piece one step, for part of what it's worth.
 *
 * @param kind The piece
 * @param health The health it has left
 * @param most Its health when whole
 * @param discount Multiplies the price, such as with a perk
 * @returns Its health after, and the price of the step, in points
 */
export function mendStep(kind: TPieceKind, health: number, most: number, discount = 1): { readonly health: number; readonly price: number } {
  const { steps, share } = BUILD_RULES.mend;
  const after = Math.min(most, health + most / steps);

  return { health: after, price: rounded(worthOf(kind) * share * ((after - health) / most) * discount) };
}

/**
 * Gets what taking a piece down gives back: part of what was paid for it, less the more battered it is,
 * so building and taking down never pays.
 *
 * @param paid Everything paid for it: building it and making it over
 * @param share The share of its health it has left
 * @returns The points
 */
export function salvageOf(paid: number, share: number): number {
  return Math.floor(paid * BUILD_RULES.salvage * Math.min(1, Math.max(0, share)) / BUILD_RULES.priceStep) * BUILD_RULES.priceStep;
}

/**
 * Finds how long a way round zombies would rather walk than break through a piece: shorter the more
 * battered it is, so a crowd turns on the weakest.
 *
 * @param kind The piece
 * @param share The share of its health it has left
 * @returns The way, in tiles
 */
export function tollOf(kind: TPieceKind, share: number): number {
  return WALLS[kind.tier].toll * (kind.gate ? BUILD_RULES.gate.health : 1) * Math.max(LEAST_TOLL, Math.min(1, share));
}

/**
 * Finds the sides on which a piece carries on into the next, for the look that joins them.
 *
 * @param tile The piece's tile
 * @param joined Whether what stands on a tile beside it carries on from it
 * @returns The sides, as {@link EDGES} bits
 */
export function edgesOf(tile: TTile, joined: (beside: TTile) => boolean): number {
  return BESIDE.reduce((sum, { edge, dx, dy }) => sum + (joined({ x: tile.x + dx, y: tile.y + dy }) ? edge : 0), 0);
}

/**
 * Finds the ways a piece reaches from the middle of its tile to its edges. A wall between two others in
 * a line, at the end of one, or on its own runs straight across its tile, so it closes a gap right up to
 * what stands beside it; one where walls meet reaches only toward them.
 *
 * @param edges The sides it carries on from, as {@link EDGES} bits
 * @param turned Whether it runs up and down the screen when nothing says otherwise
 * @returns The ways it reaches, as {@link EDGES} bits
 */
export function armsOf(edges: number, turned: boolean): number {
  const across = edges & ACROSS;
  const along = edges & ALONG;

  if (across !== 0 && along !== 0) {
    return edges;
  }

  return along !== 0 || (across === 0 && turned) ? ALONG : ACROSS;
}

/**
 * Works out how a piece joins up once what's beside it changes. It joins what stands around it only as
 * something is built beside it, and may turn right round to, over ground that has to be looked at first.
 * With something gone it only lets go, and never takes ground it didn't stand on: a corner that loses a
 * leg keeps its shape, as straightening out would run it over whatever stands there by now.
 *
 * @param before The sides it carried on from, as {@link EDGES} bits
 * @param around The sides something that joins it stands on now
 * @param coming The side something new joins it on, or none
 * @param turned Whether it runs up and down the screen when nothing says otherwise
 * @returns The sides it carries on from
 */
export function rejoined(before: number, around: number, coming: number, turned: boolean): number {
  if (coming !== 0) {
    return around | coming;
  }

  const left = before & around;

  return (armsOf(left, turned) & ~armsOf(before, turned)) === 0 ? left : before;
}

/**
 * Decides which way something new runs: in line with what it joins on either side, or with nothing to
 * join, across the way the player faces, so a wall goes up in front of them and a gate is walked
 * straight through.
 *
 * @param edges The sides something it could join stands on, as {@link EDGES} bits
 * @param facing The way the player faces
 * @returns Whether it runs up and down the screen
 */
export function runsAlong(edges: number, facing: TVec): boolean {
  const count = (...bits: number[]): number => bits.filter(bit => (edges & bit) !== 0).length;
  const across = count(EDGES.left, EDGES.right);
  const along = count(EDGES.up, EDGES.down);

  return across === along ? Math.abs(facing.x) > Math.abs(facing.y) : along > across;
}

/**
 * Finds the ground a piece blocks: a strip across its tile, one up and down it, or both where walls
 * meet.
 *
 * @param tile Its tile's ground
 * @param arms The ways it reaches, as {@link EDGES} bits
 * @returns The strips
 */
export function pieceGrounds(tile: TBox, arms: number): TBox[] {
  const half = BUILD_RULES.thickness / 2;
  const { x, y } = boxMiddle(tile);

  return [
    ...((arms & ACROSS) !== 0 ? [{ left: (arms & EDGES.left) !== 0 ? tile.left : x - half, right: (arms & EDGES.right) !== 0 ? tile.right : x + half, top: y - half, bottom: y + half }] : []),
    ...((arms & ALONG) !== 0 ? [{ left: x - half, right: x + half, top: (arms & EDGES.up) !== 0 ? tile.top : y - half, bottom: (arms & EDGES.down) !== 0 ? tile.bottom : y + half }] : []),
  ];
}

/**
 * Holds a row or column to its line: the tile pointed at, brought straight across or down from where the
 * line began, whichever way it's gone further.
 *
 * @param from Where the line began
 * @param to The tile pointed at
 * @returns The tile on the line, or where it began while neither way is ahead
 */
export function lineTo(from: TTile, to: TTile): TTile {
  const across = Math.abs(to.x - from.x);
  const down = Math.abs(to.y - from.y);

  return across > down ? { x: to.x, y: from.y } : down > across ? { x: from.x, y: to.y } : from;
}

/**
 * Lists the tiles of a row being swept, from where it began to the tile pointed at, held to its line.
 *
 * @param from Where the row began
 * @param to The tile pointed at
 * @returns The tiles, in order, both ends among them
 */
export function rowTo(from: TTile, to: TTile): TTile[] {
  const end = lineTo(from, to);
  const [dx, dy] = [Math.sign(end.x - from.x), Math.sign(end.y - from.y)];

  return Array.from({ length: Math.abs(end.x - from.x) + Math.abs(end.y - from.y) + 1 }, (_, step) => ({ x: from.x + dx * step, y: from.y + dy * step }));
}
