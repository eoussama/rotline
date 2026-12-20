/**
 * What heats a fight up: how many kills came lately, the combo, how many zombies press close, how
 * badly the player is hurt, and whether a boss is out.
 */
export interface THeatSignals {
  /** Kills lately, each fading as it ages: see {@link fadeKills} */
  readonly kills: number;
  /** How far the combo multiplier has climbed toward its most, from 0 to 1 */
  readonly combo: number;
  /** How many zombies are close to the player */
  readonly near: number;
  /** How badly the player is hurt, from 0 to 1 */
  readonly danger: number;
  /** Whether a boss is out */
  readonly boss: boolean;
}

/**
 * How the fight's heat is reckoned: the kills lately and the zombies close by that count as all of
 * it, each signal's share, and how fast heat rises and cools, per second.
 */
export interface THeatRules {
  readonly fullKills: number;
  readonly fullNear: number;
  readonly weights: Readonly<Record<keyof THeatSignals, number>>;
  readonly rise: number;
  readonly fall: number;
}

/**
 * Fades the count of kills lately: each kill counts 1 when it lands and fades away over the memory,
 * so a steady pace of kills settles at that pace times the memory.
 *
 * @param kills The count now
 * @param seconds The time passed
 * @param memory Seconds a kill takes to fade to `e^-1`
 * @returns The faded count
 */
export function fadeKills(kills: number, seconds: number, memory: number): number {
  return memory > 0 ? kills * Math.exp(-seconds / memory) : 0;
}

/**
 * How hot the fight runs, from what heats it.
 *
 * @param signals What heats it now
 * @param rules How it's reckoned
 * @returns The heat it heads for, from 0 to 1
 */
export function heatOf(signals: THeatSignals, rules: THeatRules): number {
  const { weights } = rules;
  const share = (value: number, full: number): number => (full > 0 ? Math.min(1, Math.max(0, value / full)) : 0);
  const sum = weights.kills * share(signals.kills, rules.fullKills)
    + weights.combo * share(signals.combo, 1)
    + weights.near * share(signals.near, rules.fullNear)
    + weights.danger * share(signals.danger, 1)
    + (signals.boss ? weights.boss : 0);

  return Math.min(1, Math.max(0, sum));
}

/**
 * Moves the heat toward where it heads: quick to flare up, slow to cool, so a fight's rush lingers a
 * moment after the last kill.
 *
 * @param heat The heat now
 * @param target Where it heads
 * @param seconds The time passed
 * @param rules How fast it rises and cools
 * @returns The new heat
 */
export function easeHeat(heat: number, target: number, seconds: number, rules: Pick<THeatRules, "rise" | "fall">): number {
  return target > heat ? Math.min(target, heat + rules.rise * seconds) : Math.max(target, heat - rules.fall * seconds);
}
