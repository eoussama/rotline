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
