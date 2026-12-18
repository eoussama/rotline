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
  /** Points per round number for clearing a round */
  readonly roundBonus: number;
  /** Points for every second survived */
  readonly pointsPerSecond: number;
  /** Points for each board nailed back onto a window */
  readonly boardPoints: number;
  /** The most points boards earn between round clears, so rebuilding can't be farmed */
  readonly boardPointsPerRound: number;
}

/**
 * The score and the combo that multiplies it.
 */
export interface TScore {
  readonly score: number;
  readonly kills: number;
  /** Kills in the current combo */
  readonly combo: number;
  /** Seconds left before the combo ends */
  readonly comboTimer: number;
  readonly bestCombo: number;
  /** Survival time not yet turned into whole points */
  readonly survivalCarry: number;
  /** Points earned from boards since the last round clear */
  readonly boardPoints: number;
}

/**
 * An empty score.
 *
 * @returns The score
 */
export function createScore(): TScore {
  return { score: 0, kills: 0, combo: 0, comboTimer: 0, bestCombo: 0, survivalCarry: 0, boardPoints: 0 };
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
 * @returns The new score
 */
export function scoreKill(score: TScore, rules: TScoringRules): TScore {
  const combo = score.combo + 1;
  const extended = { ...score, combo, comboTimer: rules.comboWindow, bestCombo: Math.max(score.bestCombo, combo), kills: score.kills + 1 };

  return { ...extended, score: extended.score + Math.round(rules.killPoints * multiplier(extended, rules)) };
}

/**
 * Scores clearing a round, and opens a fresh allowance of board points.
 *
 * @param score The score
 * @param round The round cleared
 * @param rules The scoring rules
 * @returns The new score
 */
export function scoreRound(score: TScore, round: number, rules: TScoringRules): TScore {
  return { ...score, score: score.score + round * rules.roundBonus, boardPoints: 0 };
}

/**
 * Scores a board nailed back onto a window, up to the cap for the round.
 *
 * @param score The score
 * @param rules The scoring rules
 * @returns The new score
 */
export function scoreBoard(score: TScore, rules: TScoringRules): TScore {
  const earned = Math.min(rules.boardPoints, Math.max(rules.boardPointsPerRound - score.boardPoints, 0));

  return { ...score, score: score.score + earned, boardPoints: score.boardPoints + earned };
}

/**
 * Advances time: survival earns points, and a combo with no kill inside its window ends.
 *
 * @param score The score
 * @param seconds The time passed
 * @param rules The scoring rules
 * @returns The new score
 */
export function tickScore(score: TScore, seconds: number, rules: TScoringRules): TScore {
  const earned = score.survivalCarry + seconds * rules.pointsPerSecond;
  const whole = Math.floor(earned);
  const comboTimer = Math.max(0, score.comboTimer - seconds);

  return {
    ...score,
    score: score.score + whole,
    survivalCarry: earned - whole,
    comboTimer,
    combo: comboTimer === 0 ? 0 : score.combo,
  };
}
