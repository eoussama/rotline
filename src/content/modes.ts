import { t } from "../core/words";



/**
 * How a run is played: on and on until the player falls, against the clock, to a target round, out of
 * town by boat, or in a race by car through it.
 */
export type TRunModeId = "survival" | "clock" | "target" | "escape" | "race";

/**
 * How a match against other players is played: for the most kills, for the most with zombies about, for the
 * most kills two against two, or round after round to the last one standing.
 */
export type TVersusId = "deathmatch" | "infested" | "teams" | "lastStanding";

/**
 * Everything there is to play.
 */
export type TModeId = TRunModeId | TVersusId;

/**
 * A mode: its name, and what it asks of the player.
 */
export interface TModeSpec {
  readonly id: TModeId;
  readonly name: string;
  readonly description: string;
}

/**
 * Every mode, in the order they're shown.
 */
export const MODES: Readonly<Record<TModeId, TModeSpec>> = {
  survival: { id: "survival", name: t("Survival"), description: t("Hold the line as long as you can") },
  clock: { id: "clock", name: t("Against the clock"), description: t("Score all you can in 12 minutes") },
  target: { id: "target", name: t("Target round"), description: t("Clear round 15 to win") },
  escape: { id: "escape", name: t("Escape by boat"), description: t("Find three parts, start the engine and sail away") },
  race: { id: "race", name: t("Race through town"), description: t("Drive across town to the finish before time runs out") },
  deathmatch: { id: "deathmatch", name: t("Deathmatch"), description: t("Most kills in 8 minutes wins") },
  infested: { id: "infested", name: t("Infested deathmatch"), description: t("Most kills in 8 minutes, with zombies about") },
  teams: { id: "teams", name: t("Team deathmatch"), description: t("Two against two, most kills in 8 minutes") },
  lastStanding: { id: "lastStanding", name: t("Last one standing"), description: t("One life a round, first to win 3 rounds") },
};

/**
 * The modes played alone or together against the zombies, in the order they're shown.
 */
export const RUN_MODES: readonly TRunModeId[] = ["survival", "clock", "target", "escape", "race"];

/**
 * The modes players play against each other, in the order they're shown.
 */
export const VERSUS_MODES: readonly TVersusId[] = ["deathmatch", "infested", "teams", "lastStanding"];

/**
 * Checks whether a mode is played against other players.
 *
 * @param mode The mode
 * @returns Whether it is
 */
export function isVersus(mode: TModeId): mode is TVersusId {
  return (VERSUS_MODES as readonly TModeId[]).includes(mode);
}

/**
 * How long a run against the clock lasts, in seconds, and the round a target run must clear.
 */
export const MODE_RULES = { clockSeconds: 720, targetRound: 15 } as const;
