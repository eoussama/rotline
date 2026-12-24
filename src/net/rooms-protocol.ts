/**
 * What the game and the service that brings players together say to each other. The service only introduces
 * them: once they're connected, they play without it. Both ends are built from this file.
 */

import { CODE_LETTERS, spellCode } from "../core/code";
import { MOST_SEATS } from "../core/turn";



/**
 * How long a room's code is.
 */
export const CODE_LENGTH = 5;

/**
 * How many players fit in a room: as many as in a run.
 */
export const ROOM_SEATS = MOST_SEATS;

/**
 * The most a message may come to, in characters: a description of a connection is a few thousand.
 */
export const LONGEST_MESSAGE = 16_384;

/**
 * What keeps a quiet connection to the service open, and what it answers.
 */
export const PING = "ping";
export const PONG = "pong";

/**
 * What players who don't know each other are brought together for: to hold out together, or to play against
 * each other.
 */
export const QUICK_KINDS = ["coop", "versus"] as const;

/**
 * One of them.
 */
export type TQuickKind = typeof QUICK_KINDS[number];

/**
 * Why the service turns someone away: there's no such room, everyone's in it who fits, its players run
 * another version of the game, it's closed to more players, they asked too often, or it brings no strangers
 * together, having no relay of its own to keep their addresses from each other with.
 */
export type TRefusal = "unknown" | "full" | "version" | "shut" | "busy" | "apart";

/**
 * A server that helps two players find a way to each other, or passes on what they say when there's none.
 */
export interface TIceServer {
  readonly urls: string | readonly string[];
  readonly username?: string;
  readonly credential?: string;
}

/**
 * What the service says to a player.
 */
export type TFromRoom
  /**
   * They're in a room, whose host may be themselves, and which they get back into with the key should they lose the
   * connection
   */
  = | { readonly say: "in"; readonly code: string; readonly key: string; readonly you: number; readonly host: number }
    /** Someone else hosts the room from now on, and everyone's about to meet them, with whoever did so far gone if they left */
    | { readonly say: "host"; readonly host: number; readonly left: boolean }
    /** The host they wait for isn't there right now */
    | { readonly say: "away" }
    /** Someone can't get through to them anymore, so are they there? */
    | { readonly say: "there" }
    /** Someone's there to connect to, or for the host, came in: with what helps the two connect, and whether they're strangers, who only ever do through a relay */
    | { readonly say: "meet"; readonly peer: number; readonly ice: readonly TIceServer[]; readonly strangers: boolean }
    /** Someone left */
    | { readonly say: "left"; readonly peer: number }
    /** What another player says about how to connect */
    | { readonly say: "signal"; readonly from: number; readonly data: unknown }
    /** They can't come in, and why */
    | { readonly say: "no"; readonly why: TRefusal };

/**
 * What a player says to the service.
 */
export type TToRoom
  /** Something for another player, about how to connect */
  = | { readonly say: "signal"; readonly to: number; readonly data: unknown }
    /** The host's room takes no more players, or does again */
    | { readonly say: "shut"; readonly shut: boolean }
    /** There's no getting through to whoever hosts, whom they either wait for or need someone else to host for */
    | { readonly say: "lost"; readonly host: number; readonly waits: boolean }
    /** The host let them in, so they know what's going on in the room by now */
    | { readonly say: "met" }
    /** The host has someone else host, whoever comes next if it's no one in particular */
    | { readonly say: "hand"; readonly to: number | null }
    /** They leave, for good unless only their page closed, and have someone else host if they did */
    | { readonly say: "leave"; readonly to: number | null; readonly slips: boolean }
    /** They're there, as asked */
    | { readonly say: "here" };

/**
 * Makes up a room's code.
 *
 * @param random Dice from 0 up to 1
 * @returns The code
 */
export function makeCode(random: () => number): string {
  return spellCode(CODE_LENGTH, random);
}

/**
 * Reads a room's code as someone types it, however they space it and whatever case it's in.
 *
 * @param text What they typed
 * @returns The code, or `null` when it can't be one
 */
export function readCode(text: string): string | null {
  const code = text.toUpperCase().replaceAll(/[\s-]/g, "");

  return code.length === CODE_LENGTH && [...code].every(letter => CODE_LETTERS.includes(letter)) ? code : null;
}

/**
 * Reads what a player says to the service.
 *
 * @param text The message
 * @returns It, or `null` for nonsense
 */
export function readToRoom(text: string): TToRoom | null {
  const said = text.length <= LONGEST_MESSAGE ? parse(text) : null;

  switch (said?.say) {
    case "signal":
      return Number.isInteger(said.to) ? { say: "signal", to: Number(said.to), data: said.data ?? null } : null;

    case "shut":
      return { say: "shut", shut: said.shut === true };

    case "lost":
      return Number.isInteger(said.host) ? { say: "lost", host: Number(said.host), waits: said.waits === true } : null;

    case "hand":
      return { say: "hand", to: Number.isInteger(said.to) ? Number(said.to) : null };

    case "leave":
      return { say: "leave", to: Number.isInteger(said.to) ? Number(said.to) : null, slips: said.slips === true };

    case "here":

    case "met":
      return { say: said.say };

    default:
      return null;
  }
}

/**
 * Reads what strangers are to be brought together for.
 *
 * @param text What was asked for
 * @returns It, or `null` for nothing there is
 */
export function readQuick(text: string): TQuickKind | null {
  return QUICK_KINDS.find(kind => kind === text) ?? null;
}

/**
 * Reads what the service says to a player.
 *
 * @param text The message
 * @returns It, or `null` for nonsense
 */
export function readFromRoom(text: string): TFromRoom | null {
  const said = parse(text);

  // The service is the game's own, so it's taken at its word past the kind of message.
  return said && ["in", "host", "away", "there", "meet", "left", "signal", "no"].includes(String(said.say)) ? said as unknown as TFromRoom : null;
}

/**
 * Reads a message's fields.
 *
 * @param text The message
 * @returns The fields, or `null` when it isn't made of any
 */
function parse(text: string): Readonly<Record<string, unknown>> | null {
  try {
    const value: unknown = JSON.parse(text);

    return typeof value === "object" && value !== null ? value as Readonly<Record<string, unknown>> : null;
  }
  catch {
    return null;
  }
}
