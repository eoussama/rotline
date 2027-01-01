import type { TNullable } from "@eoussama/core";
import type { TTile } from "../core/grid";
import type { TTileRect } from "../core/props";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TNode, TWay } from "./lattice";
import type { Streets } from "./streets";

import { invariant } from "@eoussama/core";

import { RACE } from "../content/race";
import { CELL_TILES } from "../core/grid";
import { shuffled } from "../core/random";
import { diceFor } from "../core/seed";
import { boxesOverlap, distance } from "../core/vec";
import { beside, isLaid, keyOf, nodeCell, ringOf, WAY_LIST, WAYS, WORLD_CELLS } from "./lattice";



/**
 * The way a race is run through a town: every crossing on it, in order, which of them end a leg, and which way it
 * starts off. The last one is the finish.
 */
export interface TCourse {
  readonly nodes: readonly TNode[];
  /** The crossings that end a leg, by their place along the way, counted from 0 */
  readonly gates: readonly number[];
  readonly way: "east" | "west";
}

/**
 * Tells the dice for a race's way apart from those for anything else in a town.
 */
const COURSE_SALT = 24;

/**
 * How near the town's start and how far from it a race starts, in rings: past what's laid out by hand there.
 */
const RINGS = { nearest: 3, farthest: 14 } as const;

/**
 * How many ways through town are looked at for the one that gets farthest.
 */
const CHOICES = 8;

/**
 * How many steps are tried for one before another start is.
 */
const STEPS = 3000;

/**
 * How much likelier the way goes straight on than it turns, one way or the other.
 */
const ONWARD = 5;

/**
 * How much the finish being far from the start counts against going straight on, in picking a way.
 */
const AWAY = 2;

/**
 * Where cars line up at a crossing, in tiles from its middle: how far either side of the middle of the road, and how far
 * behind the first two the others are, on a street that runs across the screen and on one that runs up and down it.
 */
const GRID = { aside: 1.45, across: 5.4, down: 3.6 } as const;

/**
 * Every way opposite another.
 */
const BACK: Readonly<Record<TWay, TWay>> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * How far a race's road reaches to either side of its middle, in tiles: all of a cell but for the curbs.
 */
const LANES = CELL_TILES / 2 - 0.6;

/**
 * How wide a way is left past what stands on a race's road, one and a half cars' width or so, and how far before and after
 * it anything else counts as beside it, so no one has to weave between two in less than a car's length, in tiles.
 */
const PASSING = { room: 3.2, apart: 2.5 } as const;

/**
 * Finds the middle of a crossing.
 *
 * @param node The crossing
 * @returns It, in tiles
 */
export function nodeMiddle(node: TNode): TVec {
  const cell = nodeCell(node);

  return { x: (cell.x + 0.5) * CELL_TILES, y: (cell.y + 0.5) * CELL_TILES };
}

/**
 * Measures how far it is from one crossing along a way to another.
 *
 * @param nodes The crossings on the way
 * @param from Where from, by its place among them
 * @param to Where to
 * @returns How far, in tiles
 */
export function alongWay(nodes: readonly TNode[], from = 0, to = nodes.length - 1): number {
  return nodes.slice(from + 1, to + 1).reduce((sum, node, index) => sum + distance(nodeMiddle(node), nodeMiddle(nodes[from + index] ?? node)), 0);
}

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
 * Names the street between two crossings next to each other, whichever comes first.
 *
 * @param one A crossing
 * @param other The other
 * @returns Its name
 */
export function streetKey(one: TNode, other: TNode): string {
  return [keyOf(one), keyOf(other)].sort().join("|");
}

/**
 * Counts how many of a way's crossings are gone straight over.
 *
 * @param nodes The crossings
 * @returns The share of them, from 0 to 1
 */
function straightness(nodes: readonly TNode[]): number {
  const ways = nodes.slice(1).map((node, index) => wayBetween(nodes[index] ?? node, node));

  return ways.filter((way, index) => way === ways[index - 1]).length / ways.length;
}

/**
 * Looks for a way through town that never crosses itself, as long as a race should be.
 *
 * @param streets The town's streets, as they run without a race
 * @param start Where it starts
 * @param way Which way it starts off
 * @param length How long it is, in tiles
 * @param random The dice
 * @returns Its crossings, or `null` with none found
 */
function wayFrom(streets: Streets, start: TNode, way: TWay, length: number, random: TRandom): TNullable<TNode[]> {
  const behind = beside(start, BACK[way]);
  const path: TNode[] = [start, beside(start, way)];
  const gone = [0, alongWay(path)];
  // Never through the town's own start, which is laid out by hand with every street of it shut, nor up behind the cars.
  const passed = new Set([keyOf({ x: 0, y: 0 }), keyOf(behind), ...path.map(keyOf)]);

  const onFrom = (node: TNode, came: TWay): TNode[] => WAY_LIST
    .filter(on => on !== BACK[came] && isLaid(streets.street(node, on)))
    // The likelier, the sooner it comes up.
    .map(on => ({ node: beside(node, on), rank: random() ** (1 / (on === came ? ONWARD : 1)) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ node: next }) => next);

  const waiting = [[], onFrom(path[1]!, way)] as TNode[][];

  for (let step = 0; step < STEPS; step++) {
    const last = path.at(-1);
    const next = waiting.at(-1)?.pop();

    if (!last || path.length < 2) {
      return null;
    }

    if (!next) {
      // Nowhere on from here: a step back, which another way may still come by.
      [path, gone, waiting].forEach(list => list.pop());
      passed.delete(keyOf(last));
      continue;
    }

    if (passed.has(keyOf(next))) {
      continue;
    }

    gone.push((gone.at(-1) ?? 0) + distance(nodeMiddle(last), nodeMiddle(next)));
    path.push(next);
    passed.add(keyOf(next));
    waiting.push(onFrom(next, wayBetween(last, next)));

    if ((gone.at(-1) ?? 0) >= length) {
      return path;
    }
  }

  return null;
}

/**
 * Splits a way into legs of about the same length.
 *
 * @param nodes The crossings on it
 * @returns The crossings that end each, by their place among them
 */
function legsOf(nodes: readonly TNode[]): number[] {
  const whole = alongWay(nodes);
  const gates: number[] = [];
  let gone = 0;

  nodes.forEach((node, index) => {
    gone += index === 0 ? 0 : distance(nodeMiddle(node), nodeMiddle(nodes[index - 1] ?? node));

    if (index > 0 && index < nodes.length - 1 && gates.length < RACE.legs - 1 && gone >= (whole * (gates.length + 1)) / RACE.legs) {
      gates.push(index);
    }
  });

  return [...gates, nodes.length - 1];
}

/**
 * Plans a race through a town: from a crossing on a street that runs across the screen, with room behind it for
 * everyone to line up, on through streets that are there, whether or not a barricade shuts them, to somewhere far off.
 * All from the seed, so a town is always raced through the same way.
 *
 * @param seed The town's seed
 * @param streets The town's streets, as they run without a race
 * @returns The way
 */
export function courseOf(seed: number, streets: Streets): TCourse {
  const random = diceFor(seed, COURSE_SALT);
  const { nearest, farthest } = RINGS;
  const side = Array.from({ length: farthest * 2 + 1 }, (_, index) => index - farthest);
  const starts = shuffled(side.flatMap(y => side.map(x => ({ x, y }))).filter(node => ringOf(node) >= nearest && streets.land.holds(node)), random)
    .filter(node => (["east", "west"] as const).every(way => isLaid(streets.street(node, way))));

  // Shorter only in a town with no room for more.
  for (const share of [1, 0.75, 0.5, 0.25]) {
    const found: { readonly nodes: TNode[]; readonly way: "east" | "west"; readonly worth: number }[] = [];

    for (const start of starts) {
      const way = random() < 0.5 ? "east" : "west";
      const nodes = wayFrom(streets, start, way, RACE.length * share, random);

      if (nodes) {
        found.push({ nodes, way, worth: (distance(nodeMiddle(start), nodeMiddle(nodes.at(-1) ?? start)) / RACE.length) * AWAY + straightness(nodes) });
      }

      if (found.length === CHOICES) {
        break;
      }
    }

    const [best] = found.sort((one, other) => other.worth - one.worth);

    if (best) {
      return { nodes: best.nodes, gates: legsOf(best.nodes), way: best.way };
    }
  }

  invariant(false, `Town ${seed} has no room for a race`);
}

/**
 * Finds the ground a crossing on a race's way takes up, all across the road.
 *
 * @param course The way
 * @param index The crossing, by its place along it
 * @returns The ground, in tiles
 */
export function gateTiles(course: TCourse, index: number): TTileRect {
  const { x, y } = nodeCell(course.nodes[index] ?? { x: 0, y: 0 });

  return { left: x * CELL_TILES, top: y * CELL_TILES, right: (x + 1) * CELL_TILES, bottom: (y + 1) * CELL_TILES };
}

/**
 * Finds the road a race is run down, between its curbs.
 *
 * @param course The way
 * @returns The ground from each crossing on it to the next, in tiles
 */
export function roadOf(course: TCourse): TTileRect[] {
  const { nodes } = course;

  return nodes.slice(1).map((node, index) => {
    const [from, to] = [nodeMiddle(nodes[index] ?? node), nodeMiddle(node)];

    return { left: Math.min(from.x, to.x) - LANES, top: Math.min(from.y, to.y) - LANES, right: Math.max(from.x, to.x) + LANES, bottom: Math.max(from.y, to.y) + LANES };
  });
}

/**
 * Checks whether anyone racing past what stands on a race's road has room to, beside it and whatever stands just before
 * and after it.
 *
 * @param road The road, in tiles
 * @param stands What stands there, in tiles
 * @returns Whether they do
 */
export function leavesWay(road: readonly TTileRect[], stands: readonly TTileRect[]): boolean {
  return road.every((ground) => {
    const { left, top, right, bottom } = ground;
    const down = bottom - top > right - left;
    const here = stands.filter(stood => boxesOverlap(ground, stood));
    const [from, to] = down ? [left, right] : [top, bottom];

    return here.every((stood) => {
      const near = here.filter(other => (down ? other.top < stood.bottom + PASSING.apart && other.bottom > stood.top - PASSING.apart : other.left < stood.right + PASSING.apart && other.right > stood.left - PASSING.apart));
      const across = near.map((other): readonly [number, number] => (down ? [other.left, other.right] : [other.top, other.bottom])).toSorted(([one], [other]) => one - other);
      let open = from;

      return [...across, [to, to] as const].some(([start, end]) => {
        const fits = start - open >= PASSING.room;

        open = Math.max(open, end);

        return fits;
      });
    });
  });
}

/**
 * Finds where cars line up at a crossing on a race's way, two by two, pointing the way it goes on.
 *
 * @param course The way
 * @param index The crossing, by its place along it
 * @returns The middle of each place, in tiles, those in front first, and the way they point, over the ground, in radians
 */
export function lanesAt(course: TCourse, index: number): { readonly spots: readonly TVec[]; readonly heading: number } {
  const { nodes, way } = course;
  const { [index]: node = { x: 0, y: 0 }, [index + 1]: next } = nodes;
  const { x, y } = nodeMiddle(node);
  const on = WAYS[next ? wayBetween(node, next) : way];
  const { aside, across, down } = GRID;

  return {
    spots: [0, on.x === 0 ? down : across].flatMap(back => [-aside, aside].map(side => ({ x: x - on.x * back - on.y * side, y: y - on.y * back + on.x * side }))),
    heading: Math.atan2(on.y, on.x),
  };
}

/**
 * Finds the open road right ahead of the cars as a race starts.
 *
 * @param course The way
 * @returns The tile in the middle of it
 */
export function gridAhead(course: TCourse): TTile {
  const [start = { x: 0, y: 0 }] = course.nodes;
  const { x, y } = nodeMiddle(start);

  return { x: Math.floor(x) + CELL_TILES * WAYS[course.way].x, y: Math.floor(y) };
}

/**
 * Lists the tiles nothing else is put down on for cars to line up as a race starts, and get going.
 *
 * @param course The way
 * @returns The tiles: those of its first crossing, and of the street either side of it
 */
export function gridTiles(course: TCourse): TTile[] {
  const [start = { x: 0, y: 0 }] = course.nodes;
  const cell = nodeCell(start);
  const sides = Array.from({ length: CELL_TILES }, (_, index) => index);

  return [-1, 0, 1].flatMap(dx => sides.flatMap(row => sides.map(column => ({ x: (cell.x + dx) * CELL_TILES + column, y: cell.y * CELL_TILES + row })))).filter(({ x }) => x >= 0 && x < WORLD_CELLS * CELL_TILES);
}
