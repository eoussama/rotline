/**
 * What's wrong with a car, from how much it has left: nothing that shows, smoke, or fire.
 */
export type TCarTrouble = "none" | "smoke" | "fire";

/**
 * The share of its health below which a car smokes, and below which it catches fire.
 */
export interface TTroubleRules {
  readonly smokes: number;
  readonly burns: number;
}

/**
 * Tells what's wrong with a car. Nothing burns in the rain, so there one only smokes, however little it has left.
 *
 * @param health The health it has left
 * @param most Its health when whole
 * @param wet Whether it's raining
 * @param rules When it smokes and burns
 * @returns What's wrong with it
 */
export function carTrouble(health: number, most: number, wet: boolean, rules: TTroubleRules): TCarTrouble {
  const share = health / most;

  if (share > rules.smokes) {
    return "none";
  }

  return share > rules.burns || wet ? "smoke" : "fire";
}

/**
 * How a car that blew up leaps off the ground: how high, in world units, and for how many seconds.
 */
export interface TLeapRules {
  readonly height: number;
  readonly seconds: number;
}

/**
 * Finds how high off the ground a car that blew up is, up and back down.
 *
 * @param left How many seconds until it's down again
 * @param rules How it leaps
 * @returns How high, in world units
 */
export function leapHeight(left: number, rules: TLeapRules): number {
  const { height, seconds } = rules;
  const share = Math.min(1, Math.max(0, left / seconds));

  return height * 4 * share * (1 - share);
}
