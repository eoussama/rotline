import type { TNullable } from "@eoussama/core";
import type { TIntruders, TVersusRules } from "../content/versus";
import type { TBlast, TGunId, TMeleeId } from "../content/weapons";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { MATCH, MATCH_PAY, RIVAL_BLOWS, RIVAL_HARM, RIVAL_SHOTS } from "../content/versus";
import { GUNS, MELEE } from "../content/weapons";
import { pickOne } from "./random";
import { distance } from "./vec";



/**
 * What a match is at: everyone waiting for it to begin, being fought, won and about to go on or end, or over.
 */
export type TMatchPhase = "ready" | "on" | "settled" | "over";

/**
 * How far a match is.
 */
export interface TMatch {
  readonly phase: TMatchPhase;

  /** The round, from 1. A match played against the clock has only the one */
  readonly round: number;

  /** Seconds left of the phase, or, in a round with no clock, how long it's been fought */
  readonly timer: number;

  /** The side that won the round, or `null` while it's fought, and when nobody did */
  readonly winner: TNullable<number>;

  /** Whether the round just won ends the match */
  readonly final: boolean;

  /** Seconds there's been nobody left to fight */
  readonly alone: number;
}

/**
 * How one player does in a match: the side they're on, which is theirs alone but for teams, their kills, how
 * often they fell, the kills they helped with, the damage they dealt others, and the rounds they won.
 */
export interface TDuelist {
  readonly side: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly dealt: number;
  readonly wins: number;
}

/**
 * A player as a match's course depends on them: how they do, whether they're standing, and whether they're
 * still there. What someone who left did still counts for a side with anyone left on it.
 */
export interface TContender extends TDuelist {
  readonly standing: boolean;
  readonly here: boolean;
}

/**
 * What a step of a match brought: its round began, was won, or gives way to the next, or it's over.
 */
export type TMatchEvent = "begun" | "won" | "again" | "over";

/**
 * Opens a match: everyone waits a moment for it to begin.
 *
 * @returns The match
 */
export function createMatch(): TMatch {
  return { phase: "ready", round: 1, timer: MATCH.ready, winner: null, final: false, alone: 0 };
}

/**
 * Opens a player's tally.
 *
 * @param side The side they're on
 * @returns The tally
 */
export function createDuelist(side: number): TDuelist {
  return { side, kills: 0, deaths: 0, assists: 0, dealt: 0, wins: 0 };
}

/**
 * Gets what counts toward winning a match for a side: the rounds it won, or its kills.
 *
 * @param duelists The players
 * @param side The side
 * @param rules The match's rules
 * @returns The score
 */
export function sideScore(duelists: readonly TDuelist[], side: number, rules: TVersusRules): number {
  const own = duelists.filter(duelist => duelist.side === side);

  return rules.wins === null ? own.reduce((sum, { kills }) => sum + kills, 0) : Math.max(0, ...own.map(({ wins }) => wins));
}

/**
 * Orders a match's sides, best first: by rounds won or kills, then by damage dealt. Those that did exactly as
 * well share a place.
 *
 * @param duelists The players
 * @param rules The match's rules
 * @returns The sides, each with its place, from 1
 */
export function placings(duelists: readonly TDuelist[], rules: TVersusRules): { readonly side: number; readonly place: number }[] {
  const sides = [...new Set(duelists.map(({ side }) => side))].map(side => ({
    side,
    score: sideScore(duelists, side, rules),
    dealt: Math.round(duelists.filter(duelist => duelist.side === side).reduce((sum, { dealt }) => sum + dealt, 0)),
  })).sort((one, other) => other.score - one.score || other.dealt - one.dealt);

  return sides.map(({ side, score, dealt }) => ({ side, place: 1 + sides.filter(other => other.score > score || (other.score === score && other.dealt > dealt)).length }));
}

/**
 * Gets the side that's ahead for sure.
 *
 * @param duelists The players
 * @param rules The match's rules
 * @returns The side, or `null` with the first place shared
 */
export function winnerOf(duelists: readonly TDuelist[], rules: TVersusRules): TNullable<number> {
  const first = placings(duelists, rules).filter(({ place }) => place === 1);

  return first.length === 1 ? first[0]?.side ?? null : null;
}

/**
 * Gets who leads by kills, whom it pays more to fell: no one while the lead is shared, or nothing to speak of.
 *
 * @param duelists Everyone's kills
 * @returns The place in the list of whoever leads, or `null`
 */
export function leaderOf(duelists: readonly Pick<TDuelist, "kills">[]): TNullable<number> {
  const most = Math.max(0, ...duelists.map(({ kills }) => kills));
  const leads = duelists.flatMap(({ kills }, index) => (kills === most ? [index] : []));

  return most >= 3 && leads.length === 1 ? leads[0] ?? null : null;
}

/**
 * Moves a match along. A round against the clock ends with it; one without goes on until at most one side has
 * anyone standing. Once won, it's shown for a moment, and the next begins, or the match is over. With nobody
 * left to fight, it's over soon.
 *
 * @param match The match
 * @param rules The match's rules
 * @param contenders Everyone in it
 * @param seconds The seconds that passed
 * @returns The match, and what the step brought, or `null` for nothing
 */
export function stepMatch(match: TMatch, rules: TVersusRules, contenders: readonly TContender[], seconds: number): { readonly match: TMatch; readonly event: TNullable<TMatchEvent> } {
  const sides = new Set(contenders.filter(({ here }) => here).map(({ side }) => side));
  const counted = contenders.filter(({ side }) => sides.has(side));
  const alone = sides.size > 1 ? 0 : match.alone + seconds;

  if (match.phase === "over") {
    return { match, event: null };
  }

  if (alone >= MATCH.alone && match.phase !== "settled") {
    return { match: { ...match, phase: "settled", timer: MATCH.settled, winner: winnerOf(counted, rules), final: true, alone }, event: "won" };
  }

  if (match.phase === "on" && rules.seconds === null) {
    const standing = new Set(counted.filter(contender => contender.here && contender.standing).map(({ side }) => side));
    const timer = match.timer + seconds;

    if (standing.size > 1 || sides.size < 2) {
      return { match: { ...match, timer, alone }, event: null };
    }

    const [winner = null] = standing;
    const wins = Math.max(0, ...counted.filter(({ side }) => side === winner).map(contender => contender.wins)) + 1;

    return { match: { ...match, phase: "settled", timer: MATCH.settled, winner, final: winner !== null && wins >= (rules.wins ?? Infinity), alone }, event: "won" };
  }

  const timer = Math.max(0, match.timer - seconds);

  if (timer > 0) {
    return { match: { ...match, timer, alone }, event: null };
  }

  switch (match.phase) {
    case "ready":
      return { match: { ...match, phase: "on", timer: rules.seconds ?? 0, alone }, event: "begun" };

    case "on":
      return { match: { ...match, phase: "settled", timer: MATCH.settled, winner: winnerOf(counted, rules), final: true, alone }, event: "won" };

    case "settled":
      return match.final
        ? { match: { ...match, phase: "over", timer: 0, alone }, event: "over" }
        : { match: { ...match, phase: "ready", round: match.round + 1, timer: MATCH.ready, winner: null, alone }, event: "again" };
  }
}

/**
 * Puts the players of a match on sides: each on their own, or in twos. Of two there's no pairing up; of three,
 * one is alone in the last of the pairings.
 *
 * @param seats Everyone's seat, in order
 * @param paired Whether they play in twos
 * @param pairing Which of the others the first is with, from 0
 * @returns The side of each seat
 */
export function sidesOf(seats: readonly number[], paired: boolean, pairing: number): ReadonlyMap<number, number> {
  const [first, ...others] = seats;
  const partner = others.length > 1 ? others[pairing] : undefined;

  return new Map(seats.map(seat => [seat, paired ? (seat === first || seat === partner ? 0 : 1) : seat]));
}

/**
 * How many ways there are to pair up so many players.
 *
 * @param players How many
 * @returns The ways, 1 for no choice
 */
export function pairingsOf(players: number): number {
  return players > 2 ? 3 : 1;
}

/**
 * Finds a side for someone who joins a match that's on: the one with fewer players, or their own.
 *
 * @param taken The sides of those in it
 * @param paired Whether they play in twos
 * @param seat The seat of who joins
 * @returns The side
 */
export function sideForLate(taken: readonly number[], paired: boolean, seat: number): number {
  const [first, second] = [0, 1].map(side => taken.filter(found => found === side).length);

  return paired ? ((first ?? 0) <= (second ?? 0) ? 0 : 1) : seat;
}

/**
 * A wound someone took: from which seat, when, in seconds, and how bad it was.
 */
export interface TBlame {
  readonly by: number;
  readonly at: number;
  readonly amount: number;
}

/**
 * How much of someone's health a wound takes before whoever dealt it counts as having helped.
 */
const HELPED = 20;

/**
 * Works out whose kill a death is: of whoever wounded them last, with those who hurt them enough before that
 * having helped.
 *
 * @param blames The wounds, oldest first
 * @param now The seconds now
 * @returns Whose kill it is, or `null` for no one's, and who helped
 */
export function creditOf(blames: readonly TBlame[], now: number): { readonly by: TNullable<number>; readonly helped: readonly number[] } {
  const recent = blames.filter(({ at }) => now - at <= MATCH.blame);
  const by = recent.at(-1)?.by ?? null;
  const helped = [...new Set(recent.map(blame => blame.by))].filter(seat => seat !== by && recent.filter(blame => blame.by === seat).reduce((sum, { amount }) => sum + amount, 0) >= HELPED);

  return { by, helped };
}

/**
 * Tempers what makes a player stronger, so it counts for less against others than against zombies.
 *
 * @param factor How many times stronger
 * @returns What it counts for
 */
export function temper(factor: number): number {
  return factor <= 1 ? Math.max(0, factor) : Math.min(RIVAL_HARM.most, factor ** RIVAL_HARM.temper);
}

/**
 * Works out what a round does to another player.
 *
 * @param gun The gun
 * @param damage The round's damage as it would do to a zombie
 * @param critical Whether it hit for more
 * @returns The damage
 */
export function shotHarm(gun: TGunId, damage: number, critical = false): number {
  return RIVAL_SHOTS[gun] * temper(damage / Math.max(GUNS[gun].damage, Number.EPSILON)) * (critical ? RIVAL_HARM.critical : 1);
}

/**
 * Works out what a blow does to another player.
 *
 * @param melee The weapon
 * @param damage The blow's damage as it would do to a zombie
 * @param critical Whether it hit for more
 * @returns The damage
 */
export function blowHarm(melee: TMeleeId, damage: number, critical = false): number {
  return RIVAL_BLOWS[melee] * temper(damage / MELEE[melee].damage) * (critical ? RIVAL_HARM.critical : 1);
}

/**
 * Works out what a blast does to another player at its middle.
 *
 * @param blast The blast
 * @returns The damage
 */
export function blastHarm(blast: Pick<TBlast, "playerDamage" | "rivalDamage">): number {
  return blast.rivalDamage ?? Math.min(RIVAL_HARM.blast.most, blast.playerDamage * RIVAL_HARM.blast.times);
}

/**
 * Works out what a shove of air does to another player at its middle, such as an ability's.
 *
 * @param damage What it does to a zombie, in pistol hits
 * @returns The damage
 */
export function waveHarm(damage: number): number {
  return RIVAL_SHOTS.pistol * temper(damage);
}

/**
 * Works out how long something keeps a player from harm: for less in a match, where those shooting at them wait it out.
 *
 * @param seconds How long it does in a run
 * @param match Whether they're in a match
 * @returns How long it does here, in seconds
 */
export function guardFor(seconds: number, match: boolean): number {
  return match ? Math.min(RIVAL_HARM.guard, seconds) : seconds;
}

/**
 * Works out how long something leaves another player reeling.
 *
 * @param seconds How long it holds a zombie
 * @returns How long it holds them, in seconds
 */
export function reelsFor(seconds: number): number {
  const { share, most } = RIVAL_HARM.stun;

  return Math.min(most, seconds * share);
}

/**
 * The share of the spots, the best of them, that someone comes back at one of.
 */
const CHOICE = 0.25;

/**
 * Picks where someone comes back: one of the spots farthest from everyone they'd have to fear.
 *
 * @param spots The spots
 * @param threats Where those are
 * @param random The dice
 * @returns The spot, or `null` with none
 */
export function safestSpot<T extends TVec>(spots: readonly T[], threats: readonly TVec[], random: TRandom): TNullable<T> {
  const nearest = (spot: TVec): number => Math.min(...threats.map(threat => distance(threat, spot)), Number.MAX_VALUE);
  const best = spots.map(spot => ({ spot, far: nearest(spot) })).sort((one, other) => other.far - one.far);

  return pickOne(best.slice(0, Math.max(1, Math.ceil(best.length * CHOICE))), random)?.spot ?? null;
}

/**
 * Spreads players over the spots they can come in at, each as far as can be from those not on their side, and
 * partners side by side.
 *
 * @param spots The spots
 * @param sides The side of each player
 * @param random The dice
 * @returns The spot of each, in the same order, with fewer when there aren't enough
 */
export function spreadSpots<T extends TVec>(spots: readonly T[], sides: readonly number[], random: TRandom): T[] {
  const taken: { readonly side: number; readonly spot: T }[] = [];

  for (const side of sides) {
    const free = spots.filter(spot => taken.every(({ spot: other }) => other !== spot));
    const partner = taken.find(other => other.side === side);
    const spot = partner
      ? free.toSorted((one, other) => distance(one, partner.spot) - distance(other, partner.spot))[0]
      : safestSpot(free, taken.map(({ spot: other }) => other), random);

    if (spot) {
      taken.push({ side, spot });
    }
  }

  return taken.map(({ spot }) => spot);
}

/**
 * Works out how many zombies there may be in a match at once, and the round they're as tough as.
 *
 * @param intruders How they come into it
 * @param players How many players there are
 * @param seconds The seconds the round's been fought
 * @returns The most at once, and the round
 */
export function intrusion(intruders: TIntruders, players: number, seconds: number): { readonly most: number; readonly round: number } {
  const { each, round, tougher, more } = intruders;
  const steps = Math.floor(seconds / tougher);

  return { most: Math.round((each + more * steps) * players), round: round + steps };
}

/**
 * How someone's part in a match counts toward its pay: the seconds they were in it, the damage they dealt to
 * rivals, the zombies they killed, and the place they came in, from 1, or `null` with the match not over.
 */
export interface TPart {
  readonly seconds: number;
  readonly dealt: number;
  readonly zombies: number;
  readonly place: TNullable<number>;
}

/**
 * Works out what a match puts in the bank of someone in it: by the time they played and the place they came
 * in, and only as far as they took part.
 *
 * @param part Their part in it
 * @returns The points
 */
export function matchPay(part: TPart): number {
  const { seconds, dealt, zombies, place } = part;
  const minutes = seconds / 60;
  const effort = minutes > 0 ? Math.min(1, (dealt + zombies * MATCH_PAY.zombie) / (MATCH_PAY.effort * minutes)) : 0;
  const prize = place === null ? 0 : (MATCH_PAY.places[place - 1] ?? 0) * Math.min(1, minutes / MATCH_PAY.full);

  return Math.round(effort * (minutes * MATCH_PAY.minute + prize));
}
