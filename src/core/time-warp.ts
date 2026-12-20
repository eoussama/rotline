/**
 * A slowing of the world's time: it runs at `speed` for `hold` real seconds, then eases back to
 * full speed over `ease` real seconds. A hit-stop is a short, deep one that snaps back; a big
 * moment's slow motion a longer one that eases back.
 */
export interface TWarp {
  /** How fast the world runs at its deepest, from 0 for stopped to 1 for full speed */
  readonly speed: number;
  /** Real seconds it holds at its deepest */
  readonly hold: number;
  /** Real seconds it takes to ease back to full speed after */
  readonly ease: number;
  /** Real seconds since it began */
  readonly age: number;
  /** Whether it's a slow-motion moment that sounds deepen through, rather than a blink of hit-stop */
  readonly deep: boolean;
}

/**
 * How a warp is shaped, before it starts.
 */
export type TWarpShape = Omit<TWarp, "age" | "deep">;

/**
 * Starts a warp.
 *
 * @param shape How fast, how long and how it eases back
 * @param deep Whether sounds deepen through it
 * @returns The warp, at its start
 */
export function warp(shape: TWarpShape, deep = false): TWarp {
  return { ...shape, age: 0, deep };
}

/**
 * How fast one warp lets the world run now: its speed while it holds, then easing smoothly back to
 * full speed.
 *
 * @param warp The warp
 * @returns The speed, from its own up to 1
 */
export function warpSpeed(warp: TWarp): number {
  if (warp.age < warp.hold) {
    return warp.speed;
  }

  if (warp.ease <= 0) {
    return 1;
  }

  const share = Math.min(1, (warp.age - warp.hold) / warp.ease);

  return warp.speed + (1 - warp.speed) * share * share * (3 - 2 * share);
}

/**
 * How fast the world runs under every warp at once: the slowest of them, so a hit landing in slow
 * motion never speeds the world up.
 *
 * @param warps The warps running
 * @returns The speed, 1 with none
 */
export function warpedSpeed(warps: readonly TWarp[]): number {
  return warps.reduce((slowest, each) => Math.min(slowest, warpSpeed(each)), 1);
}

/**
 * How deep the slow-motion moments run now, for sounds to deepen with: how far the slowest of them
 * holds the world under full speed.
 *
 * @param warps The warps running
 * @returns How deep, from 0 for none to 1 for stopped
 */
export function warpDepth(warps: readonly TWarp[]): number {
  return warps.reduce((deepest, each) => (each.deep ? Math.max(deepest, 1 - warpSpeed(each)) : deepest), 0);
}

/**
 * Ages the warps on real time, so they end even while the world is stopped, and drops those over.
 *
 * @param warps The warps running
 * @param seconds The real time passed
 * @returns The warps still running
 */
export function stepWarps(warps: readonly TWarp[], seconds: number): TWarp[] {
  return warps
    .map(each => ({ ...each, age: each.age + seconds }))
    .filter(each => each.age < each.hold + each.ease);
}
