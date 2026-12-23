import { t } from "../core/words";



/**
 * How a run is played: on and on until the player falls, against the clock, to a target round, or out of
 * town by boat.
 */
export type TModeId = "survival" | "clock" | "target" | "escape";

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
};

/**
 * How long a run against the clock lasts, in seconds, and the round a target run must clear.
 */
export const MODE_RULES = { clockSeconds: 720, targetRound: 15 } as const;
