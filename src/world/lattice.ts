import type { TTile } from "../core/grid";
import type { TTileSpan } from "./builder";

import { CELL_TILES } from "../core/grid";



/**
 * How many cells the world spans each way: every cell solid until the town reaches it, endless in
 * practice.
 */
export const WORLD_CELLS = 72;

/**
 * The cell the start's crossing sits on, in the middle of the world, so the town can grow every way.
 */
export const START_CELL: TTile = { x: WORLD_CELLS / 2, y: WORLD_CELLS / 2 };

/**
 * How far apart crossings are, in cells: streets run every 3 cells across and every 2 down, with
 * a block of two lot cells between each pair.
 */
export const ACROSS = 3;
export const DOWN = 2;

/**
 * A crossing of the town's streets, counted from the start's: one step across is 3 cells, one step
 * down is 2.
 */
export type TNode = TTile;

/**
 * A block of lots between four crossings, named by the crossing at its top-left.
 */
export type TBlock = TTile;

/**
 * The four ways a street leaves a crossing.
 */
export type TWay = "north" | "south" | "east" | "west";

/**
 * Each way's step between crossings.
 */
export const WAYS: Readonly<Record<TWay, TTile>> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
};

/**
 * Every way out of a crossing.
 */
export const WAY_LIST: readonly TWay[] = ["north", "south", "east", "west"];

/**
 * A road cell a crossing's area takes: which cell, and which way its street runs.
 */
export interface TRoadCell {
  readonly cell: TTile;
  /** `crossing` for the crossing itself, `across` for a street running east to west, `down` for north to south */
  readonly kind: "crossing" | "across" | "down";
  /** For a street cell, which way it leaves the crossing */
  readonly way: TWay | null;
}

/**
 * A barricade a crossing's area holds, across a street leaving it.
 */
export interface TBarricade {
  /** The tiles it closes */
  readonly span: TTileSpan;
  /** Which way it leads */
  readonly way: TWay;
  /** The crossing it leads to */
  readonly leadsTo: TNode;
}

/**
 * Gets the key a crossing or block is filed under.
 *
 * @param at The crossing or block
 * @returns Its key
 */
export function keyOf(at: TTile): string {
  return `${at.x},${at.y}`;
}

/**
 * Finds the crossing, or the cell, next to another.
 *
 * @param at The crossing or cell
 * @param way Which way
 * @returns The one there
 */
export function beside(at: TTile, way: TWay): TTile {
  return { x: at.x + WAYS[way].x, y: at.y + WAYS[way].y };
}

/**
 * Checks whether a way runs up or down the screen, rather than across it.
 *
 * @param way The way
 * @returns Whether it does
 */
export function runsDown(way: TWay): boolean {
  return way === "north" || way === "south";
}

/**
 * Every way opposite another.
 */
export const BACK: Readonly<Record<TWay, TWay>> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * Finds which way one crossing lies from another right next to it.
 *
 * @param from The crossing
 * @param to The one next to it
 * @returns The way
 */
export function wayBetween(from: TNode, to: TNode): TWay {
  return WAY_LIST.find(way => keyOf(beside(from, way)) === keyOf(to)) ?? "east";
}

/**
 * Lists the ways gone from crossing to crossing, each right next to the one before.
 *
 * @param nodes The crossings
 * @returns The way from each to the next, one fewer than there are of them
 */
export function waysAlong(nodes: readonly TNode[]): TWay[] {
  return nodes.slice(1).map((node, index) => wayBetween(nodes[index] ?? node, node));
}

/**
 * Gets the cell a crossing sits on.
 *
 * @param node The crossing
 * @returns Its cell
 */
export function nodeCell(node: TNode): TTile {
  return { x: START_CELL.x + node.x * ACROSS, y: START_CELL.y + node.y * DOWN };
}

/**
 * Gets how many rings of crossings out from the start a crossing is: 0 for the start, 1 for the
 * eight around it, and so on.
 *
 * @param node The crossing
 * @returns Its ring
 */
export function ringOf(node: TNode): number {
  return Math.max(Math.abs(node.x), Math.abs(node.y));
}

/**
 * Checks whether a crossing's area, and the blocks around it, fit in the world.
 *
 * @param node The crossing
 * @returns Whether it fits
 */
export function insideWorld(node: TNode): boolean {
  const cell = nodeCell(node);

  return cell.x - ACROSS >= 0 && cell.y - DOWN >= 0 && cell.x + ACROSS < WORLD_CELLS && cell.y + DOWN < WORLD_CELLS;
}

/**
 * Lists the eight crossings around one.
 *
 * @param node The crossing
 * @returns Its neighbors, row by row
 */
export function nodesAround(node: TNode): TNode[] {
  const around: TNode[] = [];

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx !== 0 || dy !== 0) {
        around.push({ x: node.x + dx, y: node.y + dy });
      }
    }
  }

  return around;
}

/**
 * A rectangle of cells, right and bottom inclusive.
 */
export interface TCellRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Lists the crossings whose areas or lots may reach into a rectangle of cells, and those a number of
 * crossings beyond, that fit in the world, nearest its middle first: a crossing builds the cells
 * either side of its own, and the lots up to two cells across and one down.
 *
 * @param cells The rectangle, in cells
 * @param margin How many crossings past it
 * @returns The crossings
 */
export function nodesNear(cells: TCellRect, margin: number): TNode[] {
  const nodeAt = (cell: number, start: number, step: number, round: (value: number) => number): number => round((cell - start) / step);
  const left = nodeAt(cells.left - 2, START_CELL.x, ACROSS, Math.ceil) - margin;
  const right = nodeAt(cells.right + 2, START_CELL.x, ACROSS, Math.floor) + margin;
  const top = nodeAt(cells.top - 1, START_CELL.y, DOWN, Math.ceil) - margin;
  const bottom = nodeAt(cells.bottom + 1, START_CELL.y, DOWN, Math.floor) + margin;
  const middle = { x: (cells.left + cells.right) / 2, y: (cells.top + cells.bottom) / 2 };
  const nodes: TNode[] = [];

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (insideWorld({ x, y })) {
        nodes.push({ x, y });
      }
    }
  }

  const distance = (node: TNode): number => Math.hypot(nodeCell(node).x - middle.x, nodeCell(node).y - middle.y);

  return nodes.sort((a, b) => distance(a) - distance(b));
}

/**
 * Lists the four blocks touching a crossing's corners.
 *
 * @param node The crossing
 * @returns The blocks, row by row
 */
export function blocksAround(node: TNode): TBlock[] {
  return [{ x: node.x - 1, y: node.y - 1 }, { x: node.x, y: node.y - 1 }, { x: node.x - 1, y: node.y }, { x: node.x, y: node.y }];
}

/**
 * Gets the two lot cells of a block.
 *
 * @param block The block
 * @returns Its cells, left then right
 */
export function blockCells(block: TBlock): readonly [TTile, TTile] {
  const corner = nodeCell(block);

  return [{ x: corner.x + 1, y: corner.y + 1 }, { x: corner.x + 2, y: corner.y + 1 }];
}

/**
 * Checks whether a street between two neighboring crossings belongs to the first: whichever is
 * nearer the start along it holds the street's near cell and its barricade, so barricades always
 * face away from the start.
 *
 * @param node The crossing
 * @param way Which way the street leaves it
 * @returns Whether the crossing holds the barricade
 */
export function holdsBarricade(node: TNode, way: TWay): boolean {
  switch (way) {
    case "east":
      return node.x >= 0;

    case "west":
      return node.x <= 0;

    case "south":
      return node.y >= 0;

    case "north":
      return node.y <= 0;
  }
}

/**
 * How a street between two neighboring crossings runs: free, with no barricade, so both crossings
 * are one area; gated by a barricade bought to cross it; closed, taken into the lot beside it; or
 * missing, where one of the crossings is out at sea.
 */
export type TStreet = "free" | "gated" | "closed" | "sea";

/**
 * Checks whether a street is there to walk down, with a barricade across it or not.
 *
 * @param street How it runs
 * @returns Whether it is
 */
export function isLaid(street: TStreet): boolean {
  return street === "free" || street === "gated";
}

/**
 * Says how the street from a crossing runs one way, for every way.
 */
export type TStreets = (way: TWay) => TStreet;

/**
 * Every street gated, such as around the start.
 *
 * @returns Always gated
 */
export const ALL_GATED: TStreets = () => "gated";

/**
 * Lists the road cells a crossing's area takes: the crossing, the street cells beside it across,
 * and the street cell above or below wherever it's the nearer of the street's ends to the start,
 * each only where its street is there.
 *
 * @param node The crossing
 * @param streets How its streets run
 * @returns The cells
 */
export function areaCells(node: TNode, streets: TStreets = ALL_GATED): TRoadCell[] {
  const cell = nodeCell(node);
  const cells: TRoadCell[] = [{ cell, kind: "crossing", way: null }];
  const runs = (way: TWay): boolean => isLaid(streets(way));

  for (const way of (["west", "east"] as const).filter(runs)) {
    cells.push({ cell: beside(cell, way), kind: "across", way });
  }

  for (const way of (["north", "south"] as const).filter(runs)) {
    if (holdsBarricade(node, way)) {
      cells.push({ cell: beside(cell, way), kind: "down", way });
    }
  }

  return cells;
}

/**
 * Lists the barricades a crossing's area holds: across the far end of each street cell it holds,
 * where its street is gated.
 *
 * @param node The crossing
 * @param streets How its streets run
 * @returns The barricades
 */
export function barricadesOf(node: TNode, streets: TStreets = ALL_GATED): TBarricade[] {
  const cell = nodeCell(node);

  return WAY_LIST.filter(way => streets(way) === "gated" && holdsBarricade(node, way)).map((way) => {
    const { x, y } = beside(cell, way);
    const road = { x: x * CELL_TILES, y: y * CELL_TILES };
    const last = CELL_TILES - 1;
    const span: TTileSpan = way === "east"
      ? [road.x + last, road.y, road.x + last, road.y + last]
      : way === "west"
        ? [road.x, road.y, road.x, road.y + last]
        : way === "north"
          ? [road.x, road.y, road.x + last, road.y]
          : [road.x, road.y + last, road.x + last, road.y + last];

    return { span, way, leadsTo: beside(node, way) };
  });
}
