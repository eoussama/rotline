/**
 * A piece thrown into the air: a shell casing, a drop of blood, a chunk of a barrel or a coin.
 * The game is seen from above, so a piece has a spot on the ground and a height over it; it is
 * drawn that height above its spot. Pieces are stepped in place, since dozens move every frame.
 */
export interface TDebris {
  /** Its spot on the ground */
  x: number;
  y: number;
  /** How high above its spot it is */
  height: number;
  /** Speed across the ground */
  vx: number;
  vy: number;
  /** Speed up (positive) or down */
  vz: number;
  rotation: number;
  /** Turning speed, in radians per second */
  spin: number;
  /** Whether it has come to a stop */
  resting: boolean;
}

/**
 * How pieces fall, bounce and slide.
 */
export interface TDebrisRules {
  /** Downward acceleration, in world units per second squared */
  readonly gravity: number;
  /** How much upward speed survives a bounce, from 0 to 1 */
  readonly bounce: number;
  /** How much ground speed survives a bounce, from 0 to 1 */
  readonly friction: number;
  /** How fast ground speed fades while sliding, per second */
  readonly drag: number;
  /** Below this speed a piece stops */
  readonly rest: number;
}

/**
 * Throws a piece.
 *
 * @param x Where it starts, across
 * @param y Where it starts, down
 * @param angle The way it flies across the ground, in radians
 * @param speed How fast it flies across the ground
 * @param lift How fast it rises
 * @param spin How fast it turns
 * @param height How high it starts, such as a gun's height for a casing
 * @returns The piece
 */
export function launch(x: number, y: number, angle: number, speed: number, lift: number, spin: number, height = 0): TDebris {
  return { x, y, height, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: lift, rotation: 0, spin, resting: false };
}

/**
 * Moves a thrown thing for one frame, as {@link stepDebris} does, but stopped by what's in its
 * way: it drops back off it, losing most of its speed.
 *
 * @param piece The thing, changed in place
 * @param seconds The frame time
 * @param rules How pieces move
 * @param walled Whether a point is inside something that stops it
 * @param bounce How much of its speed it keeps coming back off what stopped it
 */
export function flyStep(piece: TDebris, seconds: number, rules: TDebrisRules, walled: (point: { readonly x: number; readonly y: number }) => boolean, bounce: number): void {
  const from = { x: piece.x, y: piece.y };

  stepDebris(piece, seconds, rules);

  if (walled(piece)) {
    piece.x = from.x;
    piece.y = from.y;
    piece.vx *= -bounce;
    piece.vy *= -bounce;
  }
}

/**
 * Flies a thrown thing ahead of time to where it would come to rest, if nothing caught it on the
 * way, to show where a throw will land.
 *
 * @param piece The thing as it's thrown; left as it is
 * @param rules How pieces move
 * @param walled Whether a point is inside something that stops it
 * @param bounce How much of its speed it keeps coming back off what stopped it
 * @param step The time step to fly it in
 * @param most The most seconds to fly it
 * @returns Where it rests
 */
export function restingPoint(piece: TDebris, rules: TDebrisRules, walled: (point: { readonly x: number; readonly y: number }) => boolean, bounce: number, step = 1 / 60, most = 4): { readonly x: number; readonly y: number } {
  const flying = { ...piece };

  for (let time = 0; time < most && !flying.resting; time += step) {
    flyStep(flying, step, rules, walled, bounce);
  }

  return { x: flying.x, y: flying.y };
}

/**
 * Moves a piece for one frame: it flies, falls, bounces off the ground losing speed each time,
 * slides, and stops.
 *
 * @param piece The piece, changed in place
 * @param seconds The frame time
 * @param rules How pieces move
 */
export function stepDebris(piece: TDebris, seconds: number, rules: TDebrisRules): void {
  if (piece.resting) {
    return;
  }

  piece.x += piece.vx * seconds;
  piece.y += piece.vy * seconds;
  piece.rotation += piece.spin * seconds;

  if (piece.height > 0 || piece.vz > 0) {
    piece.vz -= rules.gravity * seconds;
    piece.height += piece.vz * seconds;

    if (piece.height > 0) {
      return;
    }

    // It hit the ground: bounce, losing speed, or settle when the bounce would be too small.
    piece.height = 0;
    piece.vz = -piece.vz * rules.bounce;
    piece.vx *= rules.friction;
    piece.vy *= rules.friction;
    piece.spin *= rules.friction;

    if (piece.vz < rules.rest) {
      piece.vz = 0;
    }

    return;
  }

  // Sliding along the ground.
  const keep = Math.max(0, 1 - rules.drag * seconds);

  piece.vx *= keep;
  piece.vy *= keep;
  piece.spin *= keep;

  if (Math.hypot(piece.vx, piece.vy) < rules.rest) {
    piece.vx = 0;
    piece.vy = 0;
    piece.spin = 0;
    piece.resting = true;
  }
}
