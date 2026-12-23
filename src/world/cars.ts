/**
 * Which way something lies: down the screen, or across it.
 */
export type TLie = "down" | "across";

/**
 * A car left in town.
 */
export interface TCar {
  readonly prop: string;
  /** How it looks burned out, or `null` for one that doesn't burn */
  readonly burnt: string | null;
  readonly lies: TLie;
}

/**
 * The models there are, and the views each is drawn from, by the way it lies.
 */
const MODELS = ["pickup", "sports", "truck"] as const;
const VIEWS: Readonly<Record<TLie, number>> = { down: 0, across: 1 };

/**
 * Lists every model lying one way.
 *
 * @param lies Which way
 * @param armored Whether they're armored, which don't burn
 * @returns The cars
 */
function modelsOf(lies: TLie, armored = false): readonly TCar[] {
  return MODELS.map(model => ({
    prop: `car-${model}${armored ? "-armored" : ""}-${VIEWS[lies]}`,
    burnt: armored ? null : `car-${model}-burnt-${VIEWS[lies]}`,
    lies,
  }));
}

/**
 * Cars parked or left around town, by the way they lie, and the armored ones a district at war leaves.
 */
export const CARS: Readonly<Record<TLie, readonly TCar[]>> = { down: modelsOf("down"), across: modelsOf("across") };
export const ARMORED: Readonly<Record<TLie, readonly TCar[]>> = { down: modelsOf("down", true), across: modelsOf("across", true) };
