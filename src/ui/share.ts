import type { TNullable } from "@eoussama/core";

import { isDefined, tryCatch, tryCatchSync } from "@eoussama/core";

import { points, reached } from "../core/format";
import { t } from "../core/words";
import { touchScreen } from "../input/touch-screen";
import { readCode } from "../net/rooms-protocol";



/**
 * What there is to share of a run.
 */
export interface TShareable {
  /** The round reached, or in a race the leg, one past the last for whoever got home, or `null` with no rounds to reach */
  readonly round: TNullable<number>;
  /** Whether it was a race */
  readonly raced: boolean;
  /** How long it took */
  readonly seconds: number;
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
  const { round, raced, seconds, score, kills, mode, day, threat } = run;

  return [
    isDefined(day) ? t("I scored {score} in Rotline's daily run of {day}.", { score: points(score), day }) : t("I scored {score} in Rotline.", { score: points(score) }),
    [mode, ...(isDefined(round) ? [reached(raced, round, seconds)] : []), t("{kills} kills", { kills: points(kills) }), ...(threat > 0 ? [t("Threat {tier}", { tier: threat })] : [])].join(" · "),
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
 * Links to a room, for others to come in by. One in dev mode only takes others in it.
 *
 * @param code The room's code
 * @returns The link
 */
export function roomLink(code: string): string {
  const { origin, pathname, search } = window.location;

  return `${origin}${pathname}?room=${encodeURIComponent(code)}${new URLSearchParams(search).has("dev") ? "&dev" : ""}`;
}

/**
 * Reads the code of the room a link leads to.
 *
 * @param search The page address's query string, such as `?room=AB2CD`
 * @returns The code, or `null` with none
 */
export function readRoom(search: string): TNullable<string> {
  return readCode(new URLSearchParams(search).get("room") ?? "");
}

/**
 * Puts the room a player is in on the page's address, so a refresh leads back in, or takes it off.
 *
 * @param code The room's code, or `null` when they're in none
 */
export function markRoom(code: TNullable<string>): void {
  const { href } = window.location;
  const url = new URL(href);

  if (url.searchParams.get("room") === code) {
    return;
  }

  if (isDefined(code)) {
    url.searchParams.set("room", code);
  }
  else {
    url.searchParams.delete("room");
  }

  // Inside another page, the address may not be the game's to change.
  tryCatchSync(() => window.history.replaceState(null, "", url));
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
