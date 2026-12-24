import type { TNullable } from "@eoussama/core";

import { isDefined, tryCatch } from "@eoussama/core";

import { points } from "../core/format";
import { t } from "../core/words";
import { touchScreen } from "../input/touch-screen";



/**
 * What there is to share of a run.
 */
export interface TShareable {
  /** The round reached, or `null` with no rounds to reach */
  readonly round: TNullable<number>;
  readonly score: number;
  readonly kills: number;
  /** The mode played, by name */
  readonly mode: string;
  /** The day, for a daily run, or `null` */
  readonly day: TNullable<string>;
  /** The tier of threat, 0 for none */
  readonly threat: number;
}

/**
 * How sharing went: handed to the device's own sharing, copied, dropped by the player, or neither.
 */
export type TShared = "shared" | "copied" | "dropped" | "failed";

/**
 * Puts a run in a message to friends, daring them to beat it.
 *
 * @param run The run
 * @returns The message, without a link
 */
export function shareText(run: TShareable): string {
  const { round, score, kills, mode, day, threat } = run;

  return [
    isDefined(day) ? t("I scored {score} in Rotline's daily run of {day}.", { score: points(score), day }) : t("I scored {score} in Rotline.", { score: points(score) }),
    [mode, ...(isDefined(round) ? [t("Round {round}", { round })] : []), t("{kills} kills", { kills: points(kills) }), ...(threat > 0 ? [t("Threat {tier}", { tier: threat })] : [])].join(" · "),
    isDefined(day) ? t("Can you beat it today?") : t("Can you beat it in the same town?"),
  ].join("\n");
}

/**
 * Links to the game, in the town a run was played in. A daily run's is found from the title, the same for
 * everyone.
 *
 * @param run The run
 * @param seed The town's seed
 * @returns The link
 */
export function shareLink(run: TShareable, seed: string): string {
  const { origin, pathname } = window.location;

  return `${origin}${pathname}${isDefined(run.day) ? "" : `?seed=${encodeURIComponent(seed)}`}`;
}

/**
 * Reads the town's seed from a link to a shared run. Sites add keys of their own to the links shared on
 * them, which mean nothing here.
 *
 * @param search The page address's query string, such as `?seed=rot`
 * @returns The seed, or `null` with none
 */
export function readLink(search: string): TNullable<string> {
  return new URLSearchParams(search).get("seed")?.trim() || null;
}

/**
 * Shares a message and a link: with the device's own sharing on a phone, or by copying them.
 *
 * @param text The message
 * @param url The link
 * @returns How it went
 */
export async function share(text: string, url: string): Promise<TShared> {
  if ("share" in navigator && touchScreen()) {
    const [refused] = await tryCatch(async () => navigator.share({ text, url }));

    if (!refused) {
      return "shared";
    }

    if (refused.name === "AbortError") {
      return "dropped";
    }
    // It wasn't allowed, such as from a gamepad's button: it's copied instead.
  }

  // Without a secure page there's no clipboard at all.
  const [failed] = await tryCatch(async () => navigator.clipboard.writeText(`${text}\n${url}`));

  return failed ? "failed" : "copied";
}
