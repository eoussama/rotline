import type { perkEffect } from "../content/perks";



/**
 * What a frenzy does at a perk's rank: how much faster each kill makes the guns fire, how much
 * faster at most, and how long it lasts after the last kill.
 */
export type TFrenzyRules = ReturnType<typeof perkEffect<"frenzy">>;

/**
 * A frenzy: the kills feeding it, and the seconds before it dies down without another.
 */
export interface TFrenzy {
  readonly kills: number;
  readonly left: number;
}

/**
 * No frenzy at all.
 */
export const CALM: TFrenzy = { kills: 0, left: 0 };

/**
 * Feeds a frenzy with a kill.
 *
 * @param frenzy The frenzy
 * @param rules The perk's rules at its rank
 * @returns The frenzy, one kill deeper and fresh again
 */
export function feedFrenzy(frenzy: TFrenzy, rules: TFrenzyRules): TFrenzy {
  return { kills: Math.min(frenzy.kills + 1, Math.ceil(rules.most / rules.perKill)), left: rules.seconds };
}

/**
 * Lets time pass on a frenzy: it's over all at once when no kill feeds it in time.
 *
 * @param frenzy The frenzy
 * @param seconds Seconds since the last step
 * @returns The frenzy left
 */
export function coolFrenzy(frenzy: TFrenzy, seconds: number): TFrenzy {
  const left = frenzy.left - seconds;

  return left > 0 ? { ...frenzy, left } : CALM;
}

/**
 * How much faster the guns fire in a frenzy.
 *
 * @param frenzy The frenzy
 * @param rules The perk's rules at its rank
 * @returns What multiplies the fire rate, 1 or more
 */
export function frenzyRate(frenzy: TFrenzy, rules: TFrenzyRules): number {
  return 1 + Math.min(rules.most, frenzy.kills * rules.perKill);
}
