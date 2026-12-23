import type { TPartId } from "../content/getaway";

import { GETAWAY, PART_IDS } from "../content/getaway";
import { t } from "./words";



/**
 * How far along getting away is: gathering the boat's parts, all of them fitted, its engine warming up,
 * warm and waiting for the player, sailing, or gone.
 */
export type TGetawayPhase = "parts" | "ready" | "warming" | "boarding" | "sailing" | "gone";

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
}

/**
 * What happened to the getaway in a frame: something big is on its way, or the engine is warm.
 */
export type TGetawayEvent = "boss" | "warm";

/**
 * The start of a run: the boat lies there with nothing fitted.
 */
export const MOORED: TGetawayState = { phase: "parts", fitted: [], warmth: 0, minded: true, sailed: 0 };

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
 * Casts off, once the engine is warm.
 *
 * @param state How the getaway stands
 * @returns How it stands after
 */
export function castOff(state: TGetawayState): TGetawayState {
  return state.phase === "boarding" ? { ...state, phase: "sailing" } : state;
}

/**
 * Moves the getaway on a frame: the engine warms up while the player stays near, and the boat sails until
 * it's clear.
 *
 * @param state How the getaway stands
 * @param seconds The frame time
 * @param near Whether the player is near the boat
 * @returns How it stands after, and what happened
 */
export function stepGetaway(state: TGetawayState, seconds: number, near: boolean): { readonly state: TGetawayState; readonly events: readonly TGetawayEvent[] } {
  if (state.phase === "warming") {
    const warmth = near ? Math.min(1, state.warmth + seconds / GETAWAY.warmSeconds) : state.warmth;
    const warm = warmth >= 1;

    return {
      state: { ...state, warmth, minded: near, phase: warm ? "boarding" : "warming" },
      events: [...(state.warmth < GETAWAY.bossAt && warmth >= GETAWAY.bossAt ? ["boss" as const] : []), ...(warm ? ["warm" as const] : [])],
    };
  }

  if (state.phase === "sailing") {
    const sailed = state.sailed + seconds;

    return { state: { ...state, sailed, phase: sailed >= GETAWAY.sail.seconds ? "gone" : "sailing" }, events: [] };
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
 * @returns The text
 */
export function getawayGoal(state: TGetawayState): string {
  switch (state.phase) {
    case "parts":
      return t("Parts {count}/{all}", { count: state.fitted.length, all: PART_IDS.length });

    case "ready":
      return t("Start the engine");

    case "warming":
      return state.minded ? t("Engine {share}%", { share: Math.floor(state.warmth * 100) }) : t("Back to the boat!");

    case "boarding":
      return t("Get on board!");

    case "sailing":

    case "gone":
      return t("Away");
  }
}
