import type { TNullable } from "@eoussama/core";
import type { Versus } from "../systems/versus";
import type { TBanner } from "./hud";
import { points } from "../core/format";
import { t } from "../core/words";



/**
 * How long the word that a match is on stays up, in seconds.
 */
const BEGUN = 1.3;

/**
 * What the title over a match says: how long until it's on, that it is, or who won.
 *
 * @param versus The match
 * @param here The seat of whoever sees it
 * @param since Seconds since it last changed
 * @param nameOf Names the player on a side who's shown for it, on a side of one
 * @returns The title, or `null` for none
 */
export function matchBanner(versus: Versus, here: number, since: number, nameOf: (side: number) => string): TNullable<TBanner> {
  const { state: { phase, round, timer, winner, final }, rules: { paired, wins } } = versus;

  if (phase === "ready") {
    return { title: round > 1 ? t("Round {number}", { number: round }) : t("Get ready"), subtitle: t("Starts in {seconds}", { seconds: Math.max(1, Math.ceil(timer)) }) };
  }

  if (phase === "on") {
    return since < BEGUN ? { title: t("Fight!") } : null;
  }

  if (winner === null) {
    return { title: final ? t("It's a draw") : t("Nobody's left standing") };
  }

  const mine = versus.tally(here).side === winner;
  const subtitle = wins === null ? t("{count} kills", { count: points(versus.score(winner)) }) : undefined;

  if (!final) {
    return { title: mine ? t("You win the round") : t("{name} wins the round", { name: nameOf(winner) }) };
  }

  return { title: paired ? mine ? t("Your side won") : t("The other side won") : mine ? t("You won") : t("{name} won", { name: nameOf(winner) }), subtitle };
}
