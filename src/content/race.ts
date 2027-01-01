import type { TFeatureId } from "./features";



/**
 * How a race through town goes.
 */
export const RACE = {
  /** How long the way is, in tiles, and how many legs it's run in, each up to a checkpoint and the last to the finish */
  length: 850,
  legs: 10,
  /** Seconds everyone waits at the start before they're off */
  ready: 4,
  /**
   * The clock, in seconds: what it starts with besides the first leg's time, and the most the others get once the first
   * of them is home. Whoever's first to a checkpoint puts on it the time the leg after takes at a share of the car's top
   * speed, which goes up leg by leg, and by each tier of threat. No more of that speed counts than a town's turns let
   * anyone use.
   */
  clock: { start: 10, others: 30 },
  pace: { first: 0.48, last: 0.62, threat: 0.02, most: 400 },
  /**
   * Being back at the last checkpoint in a car as good as new: how long use is held for it, how long someone's down
   * before they are anyway, with others in the race, and how long their wheels are held there, in seconds; and how slow
   * a car goes, over the ground in world units a second, and for how long, before they're told they can.
   */
  back: { hold: 0.9, down: 4, held: 3, slow: 60, stalled: 1 },
  /** How much of their health getting to a checkpoint gives a racer back, from 0 to 1 */
  heal: 0.35,
  /** What's built into every car for a race, by its ranks */
  built: { ram: 2, plating: 3 },
  /**
   * The dead on the road: how many are about for each racer on the first leg and how many more on each after, the most
   * of them in all, and seconds between one and the next; how far ahead they turn up at least, past what anyone sees,
   * and over how long a stretch, and how far behind a racer they're left for good, in world units over the ground.
   */
  swarm: { most: 12, more: 2, all: 90, every: 0.3, ahead: 320, over: 900, behind: 260 },
} as const;

/**
 * What of all that can be left out of a run can't be of a race: its cars, and what no race has any of anyway.
 */
export const RACE_FIXED: readonly TFeatureId[] = ["cars", "twists", "butcher", "bosses"];

/**
 * What a race pays each of them in points: for a checkpoint, and how much more for every one after, for getting home,
 * for each second left on the clock then, and, among others, by the place they came in; and how much of what felling the
 * dead, picking up their coins and nuking them pays in other runs, since a car fells them by the dozen.
 */
export const RACE_POINTS = { gate: 100, more: 25, home: 2500, second: 50, places: [1500, 800, 400, 0], dead: 0.06 } as const;
