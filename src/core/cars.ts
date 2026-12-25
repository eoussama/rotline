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
