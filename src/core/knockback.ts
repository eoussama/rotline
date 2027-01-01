import type { TVec } from "./vec";



/**
 * How fast a zombie is being shoved, changed in place as hits land and the shove dies down.
 */
export interface TPush {
  x: number;
  y: number;
}



/**
 * How hard a hit shoves a zombie: the weapon's knockback, boosted by perks and upgrades, against
 * the zombie's mass. Heavy zombies barely move; a hound flies.
 *
 * @param knockback The weapon's knockback
 * @param boost Multiplies it, such as with a perk or an upgrade
 * @param mass The zombie's mass
 * @returns The speed the hit adds, in world units per second
 */
export function shove(knockback: number, boost: number, mass: number): number {
  return mass > 0 ? (knockback * boost) / mass : 0;
}

/**
 * Adds a hit's shove to a zombie's push, along the way the hit travels, capped so stacked hits
 * can't fling it across the map.
 *
 * @param push The push now, changed in place
 * @param direction The way the hit travels, a unit vector
 * @param speed The shove's speed
 * @param most The fastest a push gets
 */
export function addPush(push: TPush, direction: TVec, speed: number, most: number): void {
  push.x += direction.x * speed;
  push.y += direction.y * speed;

  const total = Math.hypot(push.x, push.y);

  if (total > most) {
    push.x *= most / total;
    push.y *= most / total;
  }
}

/**
 * Adds to how someone's being thrown, such as by a blast, which a weaker push never holds back.
 *
 * @param push The push now, changed in place
 * @param direction The way they're thrown, a unit vector
 * @param speed How hard, in world units per second
 */
export function addThrow(push: TPush, direction: TVec, speed: number): void {
  addPush(push, direction, speed, Math.max(speed, Math.hypot(push.x, push.y)));
}

/**
 * Has a push go no farther.
 *
 * @param push The push, changed in place
 */
export function haltPush(push: TPush): void {
  push.x = 0;
  push.y = 0;
}

/**
 * Moves a pushed zombie for one frame and lets the push die down.
 *
 * @param push The push now, changed in place
 * @param seconds The frame time
 * @param fade How fast a push dies down: it keeps `e^-1` of its speed after this many seconds
 * @returns How far the push moves the zombie this frame
 */
export function stepPush(push: TPush, seconds: number, fade: number): TVec {
  const moved = { x: push.x * seconds, y: push.y * seconds };
  const keep = Math.exp(-seconds / fade);

  push.x *= keep;
  push.y *= keep;

  // A push this weak moves nothing anyone would see.
  if (Math.hypot(push.x, push.y) < 1) {
    push.x = 0;
    push.y = 0;
  }

  return moved;
}

/**
 * How a thrown body slides.
 */
export interface TSlideRules {
  /** Its slide keeps `e^-1` of its speed after this many seconds */
  readonly fade: number;
  /** How far its edge is from its middle, which strikes walls first */
  readonly radius: number;
  /** The share of its speed it keeps off a wall, turned back */
  readonly bounce: number;
}

/**
 * Slides a thrown body for a frame along its push, letting the push die down. A wall stops it
 * along the way it struck, and it comes back off a little; along a wall's face it slides on. One
 * that fell inside a wall's tile stays put.
 *
 * @param at Where it lies, changed in place
 * @param push How fast it slides, changed in place
 * @param seconds The frame time
 * @param rules How bodies slide
 * @param blocked Whether a point is in a wall
 * @returns How fast it struck a wall this frame, or 0 if it struck none
 */
export function slideBody(at: TPush, push: TPush, seconds: number, rules: TSlideRules, blocked: (point: TVec) => boolean): number {
  // A body that fell inside a wall's tile, such as climbing through a window, drops where it is.
  if (blocked(at)) {
    push.x = 0;
    push.y = 0;

    return 0;
  }

  const speed = { x: push.x, y: push.y };
  const moved = stepPush(push, seconds, rules.fade);
  let struck = 0;

  for (const axis of ["x", "y"] as const) {
    if (moved[axis] === 0) {
      continue;
    }

    const next = { x: at.x, y: at.y, [axis]: at[axis] + moved[axis] };
    const edge = { ...next, [axis]: next[axis] + Math.sign(moved[axis]) * rules.radius };

    if (blocked(edge)) {
      struck = Math.max(struck, Math.abs(speed[axis]));
      push[axis] = -speed[axis] * rules.bounce;
    }
    else {
      at[axis] = next[axis];
    }
  }

  return struck;
}
