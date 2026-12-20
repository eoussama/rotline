/**
 * Health that regenerates after a while without damage.
 */
export interface THealth {
  readonly max: number;
  readonly current: number;
  /** Seconds without damage before regeneration starts */
  readonly regenDelay: number;
  /** Health regained per second while regenerating */
  readonly regenRate: number;
  /** Seconds since the last damage */
  readonly sinceDamage: number;
}

/**
 * Creates full health.
 *
 * @param max The maximum health
 * @param regenDelay Seconds without damage before regeneration starts
 * @param regenRate Health regained per second while regenerating
 * @returns The health
 */
export function createHealth(max: number, regenDelay: number, regenRate: number): THealth {
  return { max, current: max, regenDelay, regenRate, sinceDamage: regenDelay };
}

/**
 * Applies damage, which also restarts the regeneration delay.
 *
 * @param health The health
 * @param amount The damage
 * @returns The damaged health, never below zero
 */
export function damage(health: THealth, amount: number): THealth {
  if (amount <= 0 || isDead(health)) {
    return health;
  }

  return { ...health, current: Math.max(0, health.current - amount), sinceDamage: 0 };
}

/**
 * Advances time, regenerating once the delay has passed. The dead stay dead.
 *
 * @param health The health
 * @param seconds The time passed
 * @returns The updated health
 */
export function tick(health: THealth, seconds: number): THealth {
  if (isDead(health)) {
    return health;
  }

  const sinceDamage = health.sinceDamage + seconds;
  const regenSeconds = Math.min(seconds, Math.max(0, sinceDamage - health.regenDelay));
  const current = Math.min(health.max, health.current + regenSeconds * health.regenRate);

  return { ...health, current, sinceDamage };
}

/**
 * Heals, up to the most health. Healing doesn't stop the regeneration delay, and the dead stay dead.
 *
 * @param health The health
 * @param amount The health regained
 * @returns The healed health
 */
export function heal(health: THealth, amount: number): THealth {
  if (amount <= 0 || isDead(health)) {
    return health;
  }

  return { ...health, current: Math.min(health.max, health.current + amount) };
}

/**
 * Checks whether a hit would take all that's left.
 *
 * @param health The health
 * @param amount The damage
 * @returns Whether it kills
 */
export function isFatal(health: THealth, amount: number): boolean {
  return !isDead(health) && amount > 0 && health.current - amount <= 0;
}

/**
 * Picks the player back up after a killing blow they were spared: a share of their most health,
 * with the regeneration delay started afresh.
 *
 * @param health The health
 * @param share The share of the most health left
 * @returns The health
 */
export function spare(health: THealth, share: number): THealth {
  return { ...health, current: Math.max(health.max * share, 1), sinceDamage: 0 };
}

/**
 * Checks whether health has run out.
 *
 * @param health The health
 * @returns Whether it is at zero
 */
export function isDead(health: THealth): boolean {
  return health.current <= 0;
}

/**
 * Hit points below this count as none, so fractional damage can't leave a sliver from rounding.
 */
const HIT_EPSILON = 1e-6;

/**
 * Takes a hit off whole-number hit points, such as a zombie's.
 *
 * @param hitPoints The hit points left
 * @param amount The damage
 * @returns The hit points left after the hit, snapped to 0 once they are all but gone
 */
export function afterHit(hitPoints: number, amount: number): number {
  const left = hitPoints - amount;

  return left <= HIT_EPSILON ? 0 : left;
}
