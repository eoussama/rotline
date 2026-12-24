import type { TNullable } from "@eoussama/core";
import type { TPartId } from "../content/getaway";
import type { TVec } from "./vec";

import { GETAWAY, PART_IDS } from "../content/getaway";
import { t } from "./words";



/**
 * How far along getting away is: gathering the boat's parts, all of them fitted, its engine warming up,
 * warm and waiting for everyone to get on, sailing, or gone.
 */
export type TGetawayPhase = "parts" | "ready" | "warming" | "boarding" | "sailing" | "gone";

/**
 * Someone on board: their seat in the run, where on the pier they hopped over from, their place on deck,
 * counted from the first, and the seconds since.
 */
export interface TRider {
  readonly seat: number;
  readonly from: TVec;
  readonly place: number;
  readonly on: number;
}

/**
 * How getting away by boat stands.
 */
export interface TGetawayState {
  readonly phase: TGetawayPhase;
  readonly fitted: readonly TPartId[];
  /** How warm the engine is, from 0 to 1, and whether it's warming now rather than waiting for the player to come back */
  readonly warmth: number;
  readonly minded: boolean;
  /** How long the boat has been sailing, in seconds */
  readonly sailed: number;
  /** Who's on board, in the order they got on, and how long the boat has waited with anyone on it, in seconds */
  readonly riders: readonly TRider[];
  readonly waited: number;
}

/**
 * What happened to the getaway in a frame: something big is on its way, the engine is warm, or the boat
 * waited long enough and cast off.
 */
export type TGetawayEvent = "boss" | "warm" | "off";

/**
 * The start of a run: the boat lies there with nothing fitted.
 */
export const MOORED: TGetawayState = { phase: "parts", fitted: [], warmth: 0, minded: true, sailed: 0, riders: [], waited: 0 };

/**
 * Fits a part, once. With the last one, the engine can be started.
 *
 * @param state How the getaway stands
 * @param part The part
 * @returns How it stands after
 */
export function fitPart(state: TGetawayState, part: TPartId): TGetawayState {
  if (state.phase !== "parts" || state.fitted.includes(part)) {
    return state;
  }

  const fitted = [...state.fitted, part];

  return { ...state, fitted, phase: fitted.length === PART_IDS.length ? "ready" : "parts" };
}

/**
 * Starts the engine, once everything is fitted.
 *
 * @param state How the getaway stands
 * @returns How it stands after
 */
export function startEngine(state: TGetawayState): TGetawayState {
  return state.phase === "ready" ? { ...state, phase: "warming" } : state;
}

/**
 * Finds someone on board.
 *
 * @param state How the getaway stands
 * @param seat Their seat
 * @returns Where they are on it, or `null` if they aren't
 */
export function riderOf(state: TGetawayState, seat: number): TNullable<TRider> {
  return state.riders.find(rider => rider.seat === seat) ?? null;
}

/**
 * Gets someone on board, once the engine is warm. The boat casts off with the last who can still make it.
 *
 * @param state How the getaway stands
 * @param seat Their seat
 * @param from Where they stand
 * @param ashore How many others could still get on
 * @returns How it stands after
 */
export function getOn(state: TGetawayState, seat: number, from: TVec, ashore: number): TGetawayState {
  if (state.phase !== "boarding" || riderOf(state, seat)) {
    return state;
  }

  const taken = new Set(state.riders.map(({ place }) => place));
  const free = state.riders.findIndex((_, place) => !taken.has(place));
  const riders = [...state.riders, { seat, from, place: free === -1 ? state.riders.length : free, on: 0 }];

  return { ...state, riders, phase: ashore === 0 ? "sailing" : "boarding" };
}

/**
 * Gets someone off again, while the boat still waits.
 *
 * @param state How the getaway stands
 * @param seat Their seat
 * @returns How it stands after
 */
export function getOff(state: TGetawayState, seat: number): TGetawayState {
  return state.phase === "boarding" && riderOf(state, seat) ? { ...state, riders: state.riders.filter(rider => rider.seat !== seat) } : state;
}

/**
 * Moves the getaway on a frame: the engine warms up while anyone stays near, the boat waits a while for the
 * others once someone's on board, and then sails until it's clear.
 *
 * @param state How the getaway stands
 * @param seconds The frame time
 * @param near Whether anyone is near the boat
 * @param ashore How many could still get on
 * @returns How it stands after, and what happened
 */
export function stepGetaway(state: TGetawayState, seconds: number, near: boolean, ashore = 1): { readonly state: TGetawayState; readonly events: readonly TGetawayEvent[] } {
  if (state.phase === "warming") {
    const warmth = near ? Math.min(1, state.warmth + seconds / GETAWAY.warmSeconds) : state.warmth;
    const warm = warmth >= 1;

    return {
      state: { ...state, warmth, minded: near, phase: warm ? "boarding" : "warming" },
      events: [...(state.warmth < GETAWAY.bossAt && warmth >= GETAWAY.bossAt ? ["boss" as const] : []), ...(warm ? ["warm" as const] : [])],
    };
  }

  const riders = state.riders.map(rider => ({ ...rider, on: rider.on + seconds }));

  if (state.phase === "boarding" && riders.length > 0) {
    const waited = state.waited + seconds;
    const off = ashore === 0 || waited >= GETAWAY.waitSeconds;

    return { state: { ...state, riders, waited, phase: off ? "sailing" : "boarding" }, events: off ? ["off"] : [] };
  }

  if (state.phase === "sailing") {
    const sailed = state.sailed + seconds;

    return { state: { ...state, riders, sailed, phase: sailed >= GETAWAY.sail.seconds ? "gone" : "sailing" }, events: [] };
  }

  return { state, events: [] };
}

/**
 * Finds how far the boat has sailed: slowly off its berth, then ever faster up to its best.
 *
 * @param seconds How long it's been sailing
 * @returns How far, in world units
 */
export function sailedBy(seconds: number): number {
  const { speed, seconds: whole } = GETAWAY.sail;
  // It takes half the way to come up to speed.
  const gaining = whole / 2;
  const time = Math.max(0, seconds);

  return time < gaining ? (speed * time * time) / (2 * gaining) : (speed * gaining) / 2 + speed * (time - gaining);
}

/**
 * Whether the run is at its last stand: the engine running and the boat not off yet, when the dead come
 * on without a break.
 *
 * @param state How the getaway stands
 * @returns Whether it is
 */
export function lastStand(state: TGetawayState): boolean {
  return state.phase === "warming" || state.phase === "boarding";
}

/**
 * Says what's next, in a word or two, for beside the round.
 *
 * @param state How the getaway stands
 * @param seat Who for
 * @returns The text
 */
export function getawayGoal(state: TGetawayState, seat = 0): string {
  switch (state.phase) {
    case "parts":
      return t("Parts {count}/{all}", { count: state.fitted.length, all: PART_IDS.length });

    case "ready":
      return t("Start the engine");

    case "warming":
      return state.minded ? t("Engine {share}%", { share: Math.floor(state.warmth * 100) }) : t("Back to the boat!");

    case "boarding": {
      const left = Math.ceil(GETAWAY.waitSeconds - state.waited);

      return state.riders.length === 0 ? t("Get on board!") : riderOf(state, seat) ? t("Leaving in {seconds}", { seconds: left }) : t("Get on board! {seconds}", { seconds: left });
    }

    case "sailing":

    case "gone":
      return t("Away");
  }
}
