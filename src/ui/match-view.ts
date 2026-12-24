import type { TNullable } from "@eoussama/core";
import type { TMeans } from "../content/versus";
import type { TFeedLine } from "../core/kill-feed";
import type { Versus } from "../systems/versus";
import type { TBanner } from "./hud";
import type { TFeedView } from "./kill-feed";
import type { TPlayerView, TScoreboard } from "./scoreboard";

import { isDefined } from "@eoussama/core";
import FireUrl from "../../assets/ui/feed-fire.svg?url";
import SkullUrl from "../../assets/ui/feed-skull.svg?url";
import ThrownUrl from "../../assets/ui/feed-thrown.svg?url";
import TrapUrl from "../../assets/ui/feed-trap.svg?url";

import { explosiveIcon } from "../art/explosives";
import { clock, ordinal, points } from "../core/format";
import { FEED } from "../core/kill-feed";
import { t } from "../core/words";
import { IconUrls } from "../resources";



/**
 * How long the word that a match is on stays up, and with how much of its time left the clock hurries everyone,
 * in seconds.
 */
const BEGUN = 1.3;
const HURRY = 30;

/**
 * How a match stands, for the HUD to show in place of what only a run has.
 */
export interface THudMatch {
  /** The time left, or the round and how many it takes, in place of a run's round */
  readonly line: string;
  /** Whether it's nearly over */
  readonly hurry: boolean;
  readonly kills: number;
  readonly deaths: number;
  readonly feed: readonly TFeedView[];
}

/**
 * How a match went for the player, for the screen after it.
 */
export interface TMatchEnd {
  readonly title: string;
  readonly tagline: string;
  readonly won: boolean;
  /** What they did in it, by name */
  readonly rows: readonly (readonly [string, string])[];
}

/**
 * What the title over a match says: how long until it's on, that it is, or who won.
 *
 * @param versus The match
 * @param players Who's in it, or was, as whoever won may be gone by now
 * @param since Seconds since it last changed
 * @returns The title, or `null` for none
 */
export function matchBanner(versus: Versus, players: readonly TPlayerView[], since: number): TNullable<TBanner> {
  const { state: { phase, round, timer, winner, final }, rules: { wins } } = versus;

  if (phase === "ready") {
    // It's no wave of the dead, so it goes by a word of its own where languages have two.
    return { title: round > 1 ? t("Round {number}", { number: round }) : t("Get ready"), subtitle: t("Starts in {seconds}", { seconds: Math.max(1, Math.ceil(timer)) }) };
  }

  if (phase === "on") {
    return since < BEGUN ? { title: t("Fight!") } : null;
  }

  if (winner === null) {
    return { title: final ? t("It's a draw") : t("Nobody's left standing") };
  }

  if (!final) {
    return { title: winsIt(versus, players) ? t("You win the round") : t("{name} wins the round", { name: nameOn(versus, players, winner) }) };
  }

  return { title: wonBy(versus, players), subtitle: wins === null ? t("{count} kills", { count: points(versus.score(winner)) }) : undefined };
}

/**
 * How a match stands, for the HUD.
 *
 * @param versus The match
 * @param players Who's in it, or was
 * @param feed Who took out whom
 * @returns It
 */
export function matchHud(versus: Versus, players: readonly TPlayerView[], feed: readonly TFeedLine[]): THudMatch {
  const { left, state: { round }, rules: { wins, paired } } = versus;
  const here = ownSeat(players);
  const { kills, deaths, side } = versus.tally(here);
  const scores = paired ? [side, 1 - side].map(one => points(versus.score(one))) : null;

  return {
    line: isDefined(left)
      ? [t("{time} left", { time: clock(Math.ceil(left)) }), ...(scores ? [t("{ours} to {theirs}", { ours: scores[0] ?? "", theirs: scores[1] ?? "" })] : [])].join(" · ")
      : `${t("Round {number}", { number: round })} · ${t("First to {wins}", { wins: wins ?? 1 })}`,
    hurry: versus.on && isDefined(left) && left <= HURRY,
    kills,
    deaths,
    feed: feed.flatMap(({ id, by, seat, means, age }) => {
      const to = players.find(player => player.seat === seat);

      return to ? [{ id, by: players.find(player => player.seat === by) ?? null, to, ...pictureOf(means), own: by === here || seat === here, leaving: age > FEED.seconds - FEED.leaves }] : [];
    }),
  };
}

/**
 * Sets how everyone does in a match side by side, whoever leads it first.
 *
 * @param versus The match
 * @param players Who's in it
 * @returns The table
 */
export function matchTable(versus: Versus, players: readonly TPlayerView[]): TScoreboard {
  const rounds = versus.rules.wins !== null;

  return {
    heads: rounds ? [t("Rounds won"), t("Kills"), t("Deaths")] : [t("Kills"), t("Deaths"), t("Assists")],
    lines: inPlace(versus, players).map((player) => {
      const { kills, deaths, assists, wins } = versus.tally(player.seat);

      return { ...player, figures: (rounds ? [wins, kills, deaths] : [kills, deaths, assists]).map(points) };
    }),
  };
}

/**
 * Tells how a match went for the player.
 *
 * @param versus The match
 * @param players Who's in it, or was
 * @returns It
 */
export function matchEnd(versus: Versus, players: readonly TPlayerView[]): TMatchEnd {
  const { state: { winner, final }, rules } = versus;
  const here = ownSeat(players);
  const { kills, deaths, assists, dealt, wins } = versus.tally(here);
  const place = versus.place(here);
  const won = winner !== null && winsIt(versus, players);
  const sides = versus.sides.size;

  return {
    // One that was cut short has no winner, whoever was ahead.
    title: !final ? t("Match over") : winner === null ? t("It's a draw") : wonBy(versus, players),
    tagline: won ? t("The town is yours.") : place !== null && place > 1 && sides > 2 ? t("You came in {nth} of {all}.", { nth: ordinal(place), all: sides }) : t("There's always the next one."),
    won,
    rows: [
      ...(rules.wins === null ? [] : [[t("Rounds won"), points(wins)] as const]),
      [t("Kills"), points(kills)],
      [t("Deaths"), points(deaths)],
      ...(rules.wins === null ? [[t("Assists"), points(assists)] as const] : []),
      [t("Damage"), points(dealt)],
    ],
  };
}

/**
 * Puts everyone in a match in order: by their side's place, then by their own part in it.
 *
 * @param versus The match
 * @param players Who's in it
 * @returns They, whoever leads first
 */
export function inPlace(versus: Versus, players: readonly TPlayerView[]): readonly TPlayerView[] {
  return players
    .map(player => ({ player, place: versus.place(player.seat) ?? players.length, ...versus.tally(player.seat) }))
    .sort((one, other) => one.place - other.place || other.kills - one.kills || one.deaths - other.deaths || one.player.seat - other.player.seat)
    .map(({ player }) => player);
}

/**
 * Finds the seat of who plays here.
 *
 * @param players Everyone in the match
 * @returns Their seat
 */
function ownSeat(players: readonly TPlayerView[]): number {
  return players.find(({ own }) => own)?.seat ?? 0;
}

/**
 * Tells whether the player is on the side that won.
 *
 * @param versus The match
 * @param players Who's in it
 * @returns Whether they are
 */
function winsIt(versus: Versus, players: readonly TPlayerView[]): boolean {
  return versus.tally(ownSeat(players)).side === versus.state.winner;
}

/**
 * Names whoever plays on a side, on a side of one.
 *
 * @param versus The match
 * @param players Who's in it
 * @param side The side
 * @returns Their name
 */
function nameOn(versus: Versus, players: readonly TPlayerView[], side: number): string {
  return players.find(({ seat }) => versus.tally(seat).side === side)?.name ?? "";
}

/**
 * Says who won a match.
 *
 * @param versus The match
 * @param players Who's in it
 * @returns The words
 */
function wonBy(versus: Versus, players: readonly TPlayerView[]): string {
  const { state: { winner }, rules: { paired } } = versus;
  const won = winsIt(versus, players);

  return paired ? won ? t("Your side won") : t("The other side won") : won ? t("You won") : t("{name} won", { name: nameOn(versus, players, winner ?? 0) });
}

/**
 * Pictures what took someone out.
 *
 * @param means What did, or `null` for nothing anyone knows of
 * @returns The picture, and whether it points at whom it hit
 */
function pictureOf(means: TNullable<TMeans>): Pick<TFeedView, "picture" | "aimed"> {
  switch (means) {
    case null:

    case "horde":
      return { picture: SkullUrl, aimed: false };

    case "blast":
      return { picture: explosiveIcon("grenade"), aimed: false };

    case "fire":
      return { picture: FireUrl, aimed: false };

    case "trap":
      return { picture: TrapUrl, aimed: false };

    case "thrown":
      return { picture: ThrownUrl, aimed: true };

    default:
      return { picture: IconUrls[means], aimed: true };
  }
}
