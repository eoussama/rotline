import type { TVec } from "../core/vec";
import type { TCourse } from "./course";
import type { TWay } from "./lattice";

import { CELL_TILES } from "../core/grid";
import { add, scale } from "../core/vec";
import { nodeMiddle, wayBetween } from "./course";
import { ACROSS, DOWN, keyOf, WAYS } from "./lattice";



/**
 * What's painted on a race's road: chevrons the way it goes, an arrow before it turns, chevrons past that the way it
 * turned, and a band across it where it starts, at each checkpoint and at the finish.
 */
export type TRoadMark = "onward" | "turn" | "bend" | "start" | "checkpoint" | "finish";

/**
 * Something painted on the road: what, where its middle is, in tiles, and which way it goes there. An arrow goes one
 * way and then the other.
 */
export interface TRoadPaint {
  readonly mark: TRoadMark;
  readonly at: TVec;
  readonly way: TWay;
  readonly then: TWay;
}

/**
 * How far from a crossing's middle the bands across it are, by the edge of it, how far off those past a turn are, and how
 * far ahead of the cars the line they start from is, in tiles.
 */
const OFF = { band: CELL_TILES / 2 - 0.6, bend: CELL_TILES / 2 - 0.8, start: 2.5 } as const;

/**
 * Lays out what's painted on a race's road, for whoever drives it to read the way off it at speed.
 *
 * @param course The race's way
 * @returns What's painted, from its start to its finish
 */
export function paintOn(course: TCourse): TRoadPaint[] {
  const { nodes, gates, way: first } = course;
  const wayAt = (index: number): TWay => {
    const [node, next] = [nodes[index], nodes[index + 1]];

    return node && next ? wayBetween(node, next) : first;
  };

  return nodes.flatMap((node, index): TRoadPaint[] => {
    const from = nodeMiddle(node);
    const way = wayAt(index);
    const before = wayAt(index - 1);
    const placed = (mark: TRoadMark, off: number, along: TWay, then = along): TRoadPaint => ({ mark, at: add(from, scale(WAYS[along], off)), way: along, then });

    if (index === nodes.length - 1) {
      return [placed("finish", -OFF.band, before)];
    }

    // Every cell of the street on from here, up to the next crossing, where it goes on or turns.
    const cells = WAYS[way].x === 0 ? DOWN : ACROSS;
    const then = index + 2 < nodes.length ? wayAt(index + 1) : way;
    const street = Array.from({ length: cells - 1 }, (_, step) => placed(step === cells - 2 && then !== way ? "turn" : "onward", (step + 1) * CELL_TILES, way, step === cells - 2 ? then : way));

    return [
      ...(index === 0 ? [placed("start", OFF.start, way)] : []),
      ...(gates.includes(index) ? [placed("checkpoint", -OFF.band, before)] : []),
      ...(index > 0 && before !== way ? [placed("bend", OFF.bend, before, way)] : []),
      ...street,
    ];
  });
}

/**
 * Finds the cell something painted on the road is on.
 *
 * @param paint What's painted
 * @returns The cell, by its key
 */
export function cellOf(paint: TRoadPaint): string {
  return keyOf({ x: Math.floor(paint.at.x / CELL_TILES), y: Math.floor(paint.at.y / CELL_TILES) });
}
