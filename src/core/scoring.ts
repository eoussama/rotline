/**
 * How points are earned.
 */
export interface TScoringRules {
  /** Points for a kill, before the multiplier */
  readonly killPoints: number;
  /** Seconds a combo lasts without another kill */
  readonly comboWindow: number;
  /** How much each kill in a combo adds to the multiplier */
  readonly comboStep: number;
  /** The highest multiplier a combo reaches */
  readonly maxMultiplier: number;
  /** Points per round number for clearing a round, so harder rounds pay more */
  readonly roundBonus: number;
  /** Points per round number for each second of a break cut short by starting the next round early */
  readonly earlyBonus: number;
}

/**
 * The score and the combo that multiplies it. The score is also the game's only currency:
 * weapons, ammo, upgrades and doors are paid for with it.
 */
export interface TScore {
  /** Points to spend */
  readonly score: number;
  /** Every point earned this run, spent or not: what stations unlock at and the run is ranked by */
  readonly earned: number;
  readonly kills: number;
  /** Kills in the current combo */
  readonly combo: number;
  /** Seconds left before the combo ends */
  readonly comboTimer: number;
  readonly bestCombo: number;
}

/**
 * An empty score.
 *
 * @returns The score
 */
export function createScore(): TScore {
  return { score: 0, earned: 0, kills: 0, combo: 0, comboTimer: 0, bestCombo: 0 };
}

/**
 * Adds points, to both what can be spent and what was earned.
 *
 * @param score The score
 * @param points The points
 * @returns The new score
 */
function gain(score: TScore, points: number): TScore {
  return { ...score, score: score.score + points, earned: score.earned + points };
}

/**
 * Adds points from a pickup, such as coins a zombie dropped.
 *
 * @param score The score
 * @param points The points
 * @returns The new score
 */
export function scorePickup(score: TScore, points: number): TScore {
  return gain(score, points);
}

/**
 * Spends points. What was earned stays, so stations that opened stay open.
 *
 * @param score The score
 * @param points The points to spend, never more than the score
 * @returns The new score
 */
export function spend(score: TScore, points: number): TScore {
  return { ...score, score: Math.max(score.score - points, 0) };
}

/**
 * Gives back points spent, such as on an upgrade not taken after all. They were never earned
 * again, so what was earned stays as it was.
 *
 * @param score The score
 * @param points The points to give back
 * @returns The new score
 */
export function refund(score: TScore, points: number): TScore {
  return { ...score, score: score.score + Math.max(0, points) };
}

/**
 * Gets the multiplier a combo gives.
 *
 * @param score The score
 * @param rules The scoring rules
 * @returns The multiplier, from 1 up to the maximum
 */
export function multiplier(score: TScore, rules: TScoringRules): number {
  return Math.min(1 + Math.max(score.combo - 1, 0) * rules.comboStep, rules.maxMultiplier);
}

/**
 * Scores a kill: it extends the combo, then earns points at the combo's multiplier.
 *
 * @param score The score
 * @param rules The scoring rules
 * @param worth Multiplies the kill's points, for tougher kinds of zombie
 * @returns The new score
 */
export function scoreKill(score: TScore, rules: TScoringRules, worth = 1): TScore {
  const combo = score.combo + 1;
  const extended = { ...score, combo, comboTimer: rules.comboWindow, bestCombo: Math.max(score.bestCombo, combo), kills: score.kills + 1 };

  return gain(extended, Math.round(rules.killPoints * multiplier(extended, rules) * worth));
}

/**
 * Scores clearing a round: the later the round, the bigger the bonus, and a special round's, with
 * fewer zombies to earn from, pays some times more.
 *
 * @param score The score
 * @param round The round cleared
 * @param rules The scoring rules
 * @param times How many times the usual bonus it pays, such as for a special round
 * @returns The new score
 */
export function scoreRound(score: TScore, round: number, rules: TScoringRules, times = 1): TScore {
  return gain(score, round * rules.roundBonus * times);
}

/**
 * Gets the bonus for starting a round early: the more of the break skipped, and the later the
 * round, the more it pays.
 *
 * @param round The round starting early
 * @param skipped The seconds of the break skipped
 * @param rules The scoring rules
 * @returns The points
 */
export function earlyBonus(round: number, skipped: number, rules: TScoringRules): number {
  return Math.round(Math.max(skipped, 0) * round * rules.earlyBonus);
}

/**
 * Scores starting a round early.
 *
 * @param score The score
 * @param round The round starting early
 * @param skipped The seconds of the break skipped
 * @param rules The scoring rules
 * @returns The new score
 */
export function scoreEarly(score: TScore, round: number, skipped: number, rules: TScoringRules): TScore {
  return gain(score, earlyBonus(round, skipped, rules));
}

/**
 * Advances time: a combo with no kill inside its window ends. Time alone earns nothing.
 *
 * @param score The score
 * @param seconds The time passed
 * @returns The new score
 */
export function tickScore(score: TScore, seconds: number): TScore {
  const comboTimer = Math.max(0, score.comboTimer - seconds);

  return { ...score, comboTimer, combo: comboTimer === 0 ? 0 : score.combo };
}
