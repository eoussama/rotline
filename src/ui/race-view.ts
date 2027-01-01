import type { TNullable } from "@eoussama/core";
import type { Race } from "../systems/race";
import type { TBanner } from "./hud";
import type { TPlayerView, TScoreboard } from "./scoreboard";

import { RACE } from "../content/race";
import { ordinal, points } from "../core/format";
import { inOrder, t } from "../core/words";
import { ownSeat } from "./scoreboard";



/**
 * How long the word that they're off stays up, in seconds.
 */
const OFF = 1.2;

/**
 * With how much of its time left the clock hurries everyone, in seconds.
 */
const HURRY = 10;

/**
 * One of those in a race, and how much of the way they have behind them, from 0 to 1.
 */
export interface TRacerView extends TPlayerView {
  readonly share: number;
}

/**
 * One of those in a race, and the points they have.
 */
export interface TScorer extends TPlayerView {
  readonly score: number;
}

/**
 * What the end screen says of how a race with others ended.
 */
export interface TRaceEnd {
  readonly title: string;
  readonly tagline: string;
}

/**
 * How a race stands, for the HUD to show.
 */
export interface THudRace {
  /** The leg the player's on, and how they're placed, in place of a run's round */
  readonly line: string;
  /** Whether they're off */
  readonly on: boolean;
  /** What's on the clock */
  readonly seconds: number;
  /** Whether it's nearly up */
  readonly hurry: boolean;
  /** How far along the way each checkpoint is, from 0 to 1 */
  readonly checkpoints: readonly number[];
  readonly racers: readonly TRacerView[];
}

/**
 * Writes how many checkpoints someone got through, of those on the way: the finish isn't one.
 *
 * @param passed How many they got through, the finish too
 * @returns It, such as `8/9`
 */
export function checkpointsOf(passed: number): string {
  const most = RACE.legs - 1;

  return inOrder(`${Math.min(passed, most)}/${most}`);
}

/**
 * How a race stands, for the HUD.
 *
 * @param race The race
 * @param players Who's in it
 * @returns It
 */
export function raceHud(race: Race, players: readonly TPlayerView[]): THudRace {
  const { clock, checkpoints, order, state: { phase } } = race;
  const here = ownSeat(players);
  const leg = t("Leg {leg} of {all}", { leg: Math.min(race.racer(here).passed + 1, RACE.legs), all: RACE.legs });

  return {
    line: order.length > 1 ? `${leg} · ${ordinal(order.indexOf(here) + 1)}` : leg,
    on: phase === "on",
    seconds: clock,
    hurry: phase === "on" && clock <= HURRY,
    checkpoints,
    racers: players.map(player => ({ ...player, share: race.share(player.seat) })),
  };
}

/**
 * What the title over a race says: how long until they're off, or the player's wheels are let go of again, that they
 * are, or that the player's home and waits for the rest.
 *
 * @param race The race
 * @param here The seat of who plays here
 * @param since Seconds since they were off
 * @returns The title, or `null` for none
 */
export function raceBanner(race: Race, here: number, since: number): TNullable<TBanner> {
  const { state: { phase, timer } } = race;
  const { held } = race.racer(here);
  const waits = phase === "ready" ? timer : held;

  if (waits > 0) {
    return { title: t("Get ready"), subtitle: t("Starts in {seconds}", { seconds: Math.max(1, Math.ceil(waits)) }) };
  }

  if (phase !== "on") {
    return null;
  }

  if (race.isHome(here)) {
    return { title: t("You made it"), subtitle: t("Waiting for the others") };
  }

  return since < OFF ? { title: t("Go!") } : null;
}

/**
 * Lists everyone in a race, whoever's ahead first.
 *
 * @param race The race
 * @param players Them
 * @returns The table: their place, how many checkpoints they got through and their points
 */
export function raceTable(race: Race, players: readonly TScorer[]): TScoreboard {
  return {
    heads: [t("Place"), t("Checkpoints"), t("Score")],
    // Those who left since aren't listed, but came in ahead all the same.
    lines: race.order.flatMap((seat, index) => players.filter(player => player.seat === seat).map(player => ({
      ...player,
      figures: [ordinal(index + 1), checkpointsOf(race.racer(seat).passed), points(player.score)],
    }))),
  };
}

/**
 * Says how a race with others ended for the player.
 *
 * @param race The race
 * @param here Their seat
 * @returns It, or `null` when no one got home, or there was no one else in it
 */
export function raceEnd(race: Race, here: number): TNullable<TRaceEnd> {
  const { order, state: { home } } = race;
  const nth = order.indexOf(here) + 1;

  if (home.length === 0 || order.length < 2) {
    return null;
  }

  return {
    title: nth === 1 ? t("You won") : home.includes(here) ? t("You made it") : t("Out of time"),
    tagline: nth === 1 ? t("First all the way across town.") : t("You came in {nth} of {all}.", { nth: ordinal(nth), all: order.length }),
  };
}
