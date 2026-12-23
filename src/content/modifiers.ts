import type { TNullable } from "@eoussama/core";
import type { TZombieKind } from "./zombies";
import { t } from "../core/words";



/**
 * A rule a round can come with, changing how it plays for its length.
 */
export type TModifierId = "bloodMoon" | "rushHour" | "stampede" | "heavyweights" | "volatile" | "bounty" | "lightsOut" | "goldenHour" | "leapfrog" | "inferno";

/**
 * What a round modifier is called, what it says it does, the color it's announced in, and what
 * it changes. Every change is a factor on the round as it would be, 1 leaving it be.
 */
export interface TModifierSpec {
  readonly id: TModifierId;
  readonly name: string;
  readonly description: string;
  readonly color: string;
  /** Multiplies how many zombies the round sends */
  readonly zombies: number;
  /** Multiplies their health */
  readonly health: number;
  /** Multiplies the seconds between their arrivals: under 1, they come faster */
  readonly spawns: number;
  /** Multiplies the chance each comes as an elite */
  readonly elites: number;
  /** Multiplies the points kills earn */
  readonly points: number;
  /** Multiplies what coins are worth */
  readonly coins: number;
  /** Multiplies the bonus for clearing the round */
  readonly bonus: number;
  /** The only kinds the round sends, instead of the usual mix, if any */
  readonly kinds: TNullable<readonly TZombieKind[]>;
  /** Whether every zombie bursts as it dies, hurting the zombies around it but never the player */
  readonly volatile: boolean;
  /** Whether one zombie of the round carries a bounty */
  readonly bounty: boolean;
  /** How dark the town falls outside the player's light, from 0 to 1 */
  readonly dark: number;
  /** How strongly the town is tinted its color while the round lasts, from 0 to 1 */
  readonly tint: number;
  /** Whether it can come from the first run, rather than being unlocked by a milestone */
  readonly starter: boolean;
}

/**
 * Builds a modifier, leaving all it doesn't change as it is.
 *
 * @param spec What it is, and what it changes
 * @returns The modifier
 */
function modifier(spec: Pick<TModifierSpec, "id" | "name" | "description" | "color"> & Partial<TModifierSpec>): TModifierSpec {
  return { zombies: 1, health: 1, spawns: 1, elites: 1, points: 1, coins: 1, bonus: 1, kinds: null, volatile: false, bounty: false, dark: 0, tint: 0, starter: false, ...spec };
}

/**
 * Every round modifier. Each makes the round harder in one way and pays for it in another.
 */
export const MODIFIERS: Readonly<Record<TModifierId, TModifierSpec>> = {
  bloodMoon: modifier({ id: "bloodMoon", name: t("Blood Moon"), description: t("Elites everywhere, every coin doubled"), color: "#e0283c", elites: 3, coins: 2, tint: 0.2, starter: true }),
  rushHour: modifier({ id: "rushHour", name: t("Rush Hour"), description: t("Half again as many, twice as fast; triple clear bonus"), color: "#ffb347", zombies: 1.5, spawns: 0.5, bonus: 3, starter: true }),
  stampede: modifier({ id: "stampede", name: t("Stampede"), description: t("Nothing but runners, and more of them; half again the points"), color: "#ffd84a", kinds: ["runner"], zombies: 1.4, points: 1.5, starter: true }),
  heavyweights: modifier({ id: "heavyweights", name: t("Heavyweights"), description: t("Fewer zombies, twice as tough; every coin doubled"), color: "#9fb4c8", zombies: 0.7, health: 2, coins: 2, starter: true }),
  volatile: modifier({ id: "volatile", name: t("Volatile"), description: t("Every zombie bursts as it dies; half again the points"), color: "#ff6a2a", volatile: true, points: 1.5 }),
  bounty: modifier({ id: "bounty", name: t("Bounty"), description: t("Fell the gold one for 1,000 points and a medkit"), color: "#ffd700", bounty: true }),
  lightsOut: modifier({ id: "lightsOut", name: t("Lights Out"), description: t("Darkness past arm's reach hides them; double points"), color: "#7c8cff", dark: 0.82, points: 2, tint: 0.15 }),
  goldenHour: modifier({ id: "goldenHour", name: t("Golden Hour"), description: t("Every coin tripled; zombies a quarter tougher"), color: "#ffcf5a", coins: 3, health: 1.25, tint: 0.2 }),
  leapfrog: modifier({ id: "leapfrog", name: t("Leapfrog"), description: t("Nothing but leapers; half again the points"), color: "#a8ff6a", kinds: ["leaper"], points: 1.5, tint: 0.12, starter: true }),
  inferno: modifier({ id: "inferno", name: t("Inferno"), description: t("Embers in the crowd, and the ground burns; double points"), color: "#ff7a2a", kinds: ["ember", "ember", "walker"], points: 2, tint: 0.22 }),
};
