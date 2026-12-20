/**
 * How health comes back on its own: after this many seconds without damage, this share of the most
 * health a second, but only while under a share of the most, and back up to it.
 */
export interface TRegen {
  readonly delay: number;
  readonly rate: number;
  readonly cap: number;
}

/**
 * Health that never comes back on its own, without a perk or a pickup to heal it.
 */
export const NO_REGEN: TRegen = { delay: 0, rate: 0, cap: 0 };

/**
 * Health, which may come back on its own after a while without damage.
 */
export interface THealth {
  readonly max: number;
  readonly current: number;
  /** How it comes back on its own, if it does */
  readonly regen: TRegen;
  /** Seconds since the last damage */
  readonly sinceDamage: number;
}

/**
 * Creates full health.
 *
 * @param max The maximum health
 * @param regen How it comes back on its own, if it does
 * @returns The health
 */
export function createHealth(max: number, regen: TRegen = NO_REGEN): THealth {
  return { max, current: max, regen, sinceDamage: regen.delay };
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
 * Lets time pass: once the delay without damage is over, health comes back by its rate, but only
 * while it's under its cap, and never past it; health above the cap stays as it is.
 *
 * @param health The health
 * @param seconds The time passed
 * @returns The health after that time
 */
export function tick(health: THealth, seconds: number): THealth {
  if (isDead(health)) {
    return health;
  }

  const { delay, rate, cap } = health.regen;
  const sinceDamage = health.sinceDamage + seconds;
  const regenSeconds = Math.min(seconds, Math.max(0, sinceDamage - delay));
  const ceiling = health.max * cap;
  const current = health.current < ceiling ? Math.min(ceiling, health.current + regenSeconds * rate * health.max) : health.current;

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
