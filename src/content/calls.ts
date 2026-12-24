import { t } from "../core/words";



/**
 * Something a player can call to their team.
 */
export type TCallId = "here" | "help" | "thanks";

/**
 * What each call says, and how long it shows over whoever called it, in seconds.
 */
export const TEAM_CALLS: Readonly<Record<TCallId, { readonly text: string; readonly seconds: number }>> = {
  here: { text: t("Over here!"), seconds: 4 },
  help: { text: t("Help!"), seconds: 6 },
  thanks: { text: t("Thanks!"), seconds: 2.5 },
};
