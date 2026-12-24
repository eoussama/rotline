import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Seat } from "./seat";

import { goDown, stepDown, UP } from "../core/downs";
import { GRATEFUL } from "../core/team-call";
import { nearestTo } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";



/**
 * What the player can do about a teammate who's down beside them.
 */
export interface TMateInReach {
  readonly offer: TOffer;
  readonly distance: number;
  /** Who it is, which lights up */
  readonly view: Actor;
  readonly seat: number;
}

/**
 * What downs bring about, each in the turn of whoever it's about.
 */
export interface TDownListeners {
  /** Called as they go down */
  readonly down: () => void;
  /** Called as they get up, helped by a teammate or as a round brings them back */
  readonly up: () => void;
  /** Called as they bleed out */
  readonly out: () => void;
  /** They got a teammate back up */
  readonly helped: () => void;
  /** They turn up beside a teammate */
  readonly beside: (mate: Seat) => void;
}

/**
 * How those who fall with teammates still standing go down, are helped back up, bleed out, and come back with
 * the next round. Someone playing alone never goes down: their run is over.
 */
export class Downs {
  readonly #turn: Turn;
  readonly #on: TDownListeners;
  readonly #nameOf: (seat: Seat) => string;
  /** Who a round that began brings back, as soon as anyone stands for them to turn up beside */
  readonly #due = new Set<number>();

  /**
   * Has no one down.
   *
   * @param turn Whose turn it is
   * @param on Called as things happen
   * @param nameOf What a player goes by, which tells two of the same survivor apart
   */
  constructor(turn: Turn, on: TDownListeners, nameOf: (seat: Seat) => string) {
    this.#turn = turn;
    this.#on = on;
    this.#nameOf = nameOf;
  }

  /**
   * Has whoever just fell go down, and lets those who are bleed, or get up as teammates help them.
   *
   * @param seats Everyone in the run
   * @param seconds The time passed
   */
  update(seats: readonly Seat[], seconds: number): void {
    const { downs } = SETTINGS.crew;

    this.#return(seats);

    for (const seat of seats) {
      if (!seat.player.dead) {
        seat.standing = UP;
        continue;
      }

      if (seat.standing.state === "up") {
        seat.standing = goDown(downs);
        this.#turn.as(seat.id, this.#on.down);
        continue;
      }

      const helpers = seats.filter(({ helping, player }) => helping === seat.id && !player.dead);
      const { standing, up } = stepDown(seat.standing, seconds, helpers.length > 0, downs);

      if (up) {
        for (const { id } of helpers) {
          this.#turn.as(id, this.#on.helped);
        }

        this.#raise(seat, downs.keep);
        seat.grateful = GRATEFUL;
      }
      else {
        const bledOut = standing.state !== seat.standing.state;

        seat.standing = standing;

        if (bledOut) {
          this.#turn.as(seat.id, this.#on.out);
        }
      }
    }
  }

  /**
   * Brings back everyone who bled out, beside a teammate who's standing, with all their health. With everyone down,
   * that waits until one of them got up.
   *
   * @param seats Everyone in the run
   */
  bringBack(seats: readonly Seat[]): void {
    this.#due.clear();
    seats.filter(({ standing }) => standing.state === "out").forEach(({ id }) => this.#due.add(id));
    this.#return(seats);
  }

  /**
   * Brings back whoever is due, once there's someone to turn up beside.
   *
   * @param seats Everyone in the run
   */
  #return(seats: readonly Seat[]): void {
    const mate = this.#due.size > 0 ? seats.find(({ player }) => !player.dead) : null;

    if (!mate) {
      return;
    }

    for (const seat of seats.filter(({ id, standing }) => standing.state === "out" && this.#due.has(id))) {
      this.#turn.as(seat.id, () => this.#on.beside(mate));
      this.#raise(seat, 1);
    }

    this.#due.clear();
  }

  /**
   * Gets someone who fell back on their feet.
   *
   * @param seat Their seat
   * @param keep The share of their health they get up with
   */
  #raise(seat: Seat, keep: number): void {
    rise(seat, keep, SETTINGS.crew.downs.guard);
    this.#turn.as(seat.id, this.#on.up);
  }

  /**
   * Finds the teammate nearest the player who's down and can be helped up.
   *
   * @param seats Everyone in the run
   * @param feet Where the player stands
   * @returns The teammate, or `null` with none near enough
   */
  nearest(seats: readonly Seat[], feet: TVec): TNullable<TMateInReach> {
    const fallen = seats.filter(({ id, standing }) => id !== this.#turn.seat && standing.state === "down");
    const found = nearestTo(fallen, ({ player }) => player.pos, feet, SETTINGS.crew.reach);

    if (!found) {
      return null;
    }

    const { item, distance } = found;
    const { id, player } = item;

    return {
      offer: { action: "helpUp", label: t("Help {name} up", { name: this.#nameOf(item) }), price: 0, scoreGate: 0, blocked: null, hold: true },
      distance,
      view: player,
      seat: id,
    };
  }
}

/**
 * Gets a player back on their feet.
 *
 * @param seat Whose they are
 * @param keep How much of their health they get up with, from 0 to 1
 * @param guard How long nothing hurts them, in seconds
 */
export function rise(seat: Pick<Seat, "player" | "standing" | "triggerSpent">, keep: number, guard: number): void {
  seat.standing = UP;
  // A trigger held through it doesn't fire.
  seat.triggerSpent = true;
  seat.player.revive(keep, guard);
}
