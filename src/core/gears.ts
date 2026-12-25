/**
 * How a car's engine runs: which gear it's in, counted from 0, and how fast it turns over, from 0, stalled, to 1,
 * flat out.
 */
export interface TRevs {
  readonly gear: number;
  readonly revs: number;
}

/**
 * How fast each gear takes a car, as a share of its top speed.
 */
const GEARS = [0.24, 0.46, 0.72, 1] as const;

/**
 * How far below where it changed up a car slows before it changes down again, so it never hunts between two gears.
 */
const LINGER = 0.82;

/**
 * How fast an engine turns over with the car standing.
 */
const IDLE = 0.16;

/**
 * Works out how an engine runs at a speed: it climbs through a gear, and drops back as it changes up.
 *
 * @param speed How fast the car goes, as a share of its top speed
 * @param gear The gear it was in
 * @returns How it runs
 */
export function revsAt(speed: number, gear: number): TRevs {
  const last = GEARS.length - 1;
  let now = Math.max(0, Math.min(last, gear));

  while (now < last && speed > (GEARS[now] ?? 1)) {
    now++;
  }

  while (now > 0 && speed < (GEARS[now - 1] ?? 0) * LINGER) {
    now--;
  }

  return { gear: now, revs: Math.max(IDLE, Math.min(1, speed / (GEARS[now] ?? 1))) };
}
