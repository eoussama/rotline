import type { TQuickKind } from "../../../src/net/rooms-protocol.ts";

import { DurableObject } from "cloudflare:workers";
import { makeCode, ROOM_SEATS } from "../../../src/net/rooms-protocol.ts";



/**
 * The name of the one finder there is: there are never so many players at once that one can't know every room.
 */
export const FINDER = "all";

/**
 * The parts of the world whose players are near enough to each other to be brought together.
 */
const ZONES = ["america", "europe", "asia"] as const;

/**
 * One of them.
 */
export type TZone = typeof ZONES[number];

/**
 * Which part of the world each continent is in.
 */
const CONTINENTS: Readonly<Record<string, TZone>> = { NA: "america", SA: "america", EU: "europe", AF: "europe", AS: "asia", OC: "asia", AN: "asia" };

/**
 * How long a room that isn't heard of stays listed, in milliseconds.
 */
const FORGOTTEN = 30 * 60_000;

/**
 * How many rooms can be struck off at a time.
 */
const BATCH = 128;

/**
 * What the finder knows of a room of strangers.
 */
export interface TListed {
  /** The version of the game its players run */
  readonly version: string;
  readonly kind: TQuickKind;
  readonly zone: TZone;
  /** How many of its seats are taken, which is all of them for one that takes no one else */
  readonly seats: number;
}

/**
 * Makes up a room's code that no one can guess.
 *
 * @returns The code
 */
export function newCode(): string {
  return makeCode(() => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32);
}

/**
 * Gets the part of the world a player is in.
 *
 * @param place A continent's code, or a part of the world already
 * @returns It, somewhere when nobody knows
 */
export function zoneOf(place: string | null | undefined): TZone {
  return ZONES.find(zone => zone === place) ?? CONTINENTS[place ?? ""] ?? "europe";
}

/**
 * Knows every room of strangers there is, and sends whoever looks for one to where someone waits.
 */
export class Finder extends DurableObject<Env> {
  /** Each room listed, and when it was last heard of */
  readonly #rooms = new Map<string, TListed & { readonly at: number }>();

  /**
   * Wakes the finder, with what it knew.
   *
   * @param ctx Its state
   * @param env What it's set up with
   */
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      for (const [code, room] of await ctx.storage.list<TListed & { readonly at: number }>()) {
        this.#rooms.set(code, room);
      }
    });
  }

  /**
   * Finds a room for a player: the fullest there is with a seat left, near them, or somewhere far off when
   * they're to play together, which bears a slower connection. With none, it's a new one.
   *
   * @param wish What they look for
   * @param not Rooms that turned out not to do
   * @returns The room's code
   */
  async find(wish: Omit<TListed, "seats">, not: readonly string[]): Promise<string> {
    const { version, kind, zone } = wish;
    const now = Date.now();
    const gone = [...this.#rooms].filter(([, { at }]) => now - at > FORGOTTEN).map(([code]) => code);

    gone.forEach(old => this.#rooms.delete(old));

    for (let from = 0; from < gone.length; from += BATCH) {
      await this.ctx.storage.delete(gone.slice(from, from + BATCH));
    }

    const free = [...this.#rooms].filter(([code, room]) => !not.includes(code) && room.version === version && room.kind === kind && room.seats < ROOM_SEATS);
    const near = free.filter(([, room]) => room.zone === zone);
    const [found] = (near.length > 0 || kind === "versus" ? near : free).toSorted(([, one], [, other]) => other.seats - one.seats || one.at - other.at);
    const code = found?.[0] ?? newCode();

    // Their seat is taken from here on, for no one else to be sent to it.
    await this.list(code, { version, kind, zone: found?.[1].zone ?? zone, seats: (found?.[1].seats ?? 0) + 1 });

    return code;
  }

  /**
   * Takes down how full a room is.
   *
   * @param code The room's code
   * @param room What's to be known of it
   * @returns When it's down
   */
  async list(code: string, room: TListed): Promise<void> {
    if (room.seats === 0) {
      this.#rooms.delete(code);
      await this.ctx.storage.delete(code);

      return;
    }

    const listed = { ...room, at: Date.now() };

    this.#rooms.set(code, listed);
    await this.ctx.storage.put(code, listed);
  }
}
