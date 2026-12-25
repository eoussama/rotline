import type { TCarBuild, TMotion } from "./driving";
import type { TVec } from "./vec";

import { wayFromCar } from "./driving";
import { fromGround, toGround } from "./slant";
import { add, dot, length, normalize, scale, sub } from "./vec";



/**
 * Someone on foot in a car's way: where they stand, how far their body reaches, in world units, how heavy they are next
 * to a walker, and whether they can be struck, which they can't right after they were.
 */
export interface TBody {
  readonly at: TVec;
  readonly radius: number;
  readonly mass: number;
  readonly fresh: boolean;
}

/**
 * Someone a car struck: how fast it went into them, over the ground, and which way that sends them, in the world.
 */
export interface TStruck<T> {
  readonly body: T;
  readonly speed: number;
  readonly way: TVec;
}

/**
 * What came of driving into people: how the car moves then, and whom it struck.
 */
export interface TRunOver<T> {
  readonly motion: TMotion;
  readonly struck: readonly TStruck<T>[];
}

/**
 * How driving into people goes: how fast a car must go into someone to strike them, over the ground in world units a
 * second, the share of its speed each costs a pickup, for a walker's weight, and the most any one does, how fast it
 * loses its speed pushing against one, and how far to its side it sends them.
 */
const RUN = { least: 70, costs: 0.045, most: 0.8, drag: 0.8, aside: 0.5 } as const;

/**
 * How near someone is held off by a car's side to be right up against it, in world units.
 */
const TOUCH = 1.5;

/**
 * Drives a car into whoever is in its way. Fast enough, it strikes them, losing some of its speed to each. Slower, it
 * only pushes against them, and a crowd all but stops it.
 *
 * @param motion How it moves
 * @param build How it drives
 * @param bodies Whoever is around it
 * @param seconds How long it does
 * @returns How it moves then, and whom it struck
 */
export function runOver<T extends TBody>(motion: TMotion, build: TCarBuild, bodies: readonly T[], seconds: number): TRunOver<T> {
  const struck: TStruck<T>[] = [];
  let { velocity, spin } = motion;
  let pushing = 0;

  for (const body of bodies) {
    const gap = wayFromCar(motion, build.size, body.at);
    const far = length(fromGround(gap));

    if (far <= body.radius + TOUCH) {
      const arm = toGround(sub(body.at, motion.at));
      const out = normalize(far > 0 ? gap : arm);
      const going = add(velocity, { x: -arm.y * spin, y: arm.x * spin });
      const speed = dot(going, out);

      if (speed >= RUN.least && body.fresh) {
        const kept = 1 - Math.min(RUN.most, (body.mass * RUN.costs) / build.heft);

        struck.push({ body, speed, way: normalize(fromGround(add(normalize(going), scale(out, RUN.aside)))) });
        velocity = scale(velocity, kept);
        spin *= kept;
      }
      else if (speed > 0) {
        pushing += body.mass;
      }
    }
  }

  if (pushing > 0) {
    velocity = scale(velocity, Math.exp((-pushing * RUN.drag * seconds) / build.heft));
  }

  return { motion: struck.length > 0 || pushing > 0 ? { ...motion, velocity, spin } : motion, struck };
}
