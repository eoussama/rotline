/**
 * What the game and the service that brings players together say to each other. The service only introduces
 * them: once they're connected, they play without it. Both ends are built from this file.
 */

/**
 * The letters a room's code is made of: no look-alikes such as 0 and O, or 1 and I.
 */
const CODE_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * How long a room's code is.
 */
export const CODE_LENGTH = 5;

/**
 * How many players fit in a room.
 */
export const ROOM_SEATS = 4;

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
 * Why the service turns someone away: there's no such room, everyone's in it who fits, its players run
 * another version of the game, it's closed to more players, or they asked too often.
 */
export type TRefusal = "unknown" | "full" | "version" | "shut" | "busy";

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
  /** They have a room of their own now, which they get back into with the key should they lose the connection */
  = | { readonly say: "open"; readonly code: string; readonly key: string; readonly you: number }
    /** They're in someone's room */
    | { readonly say: "in"; readonly you: number; readonly host: number }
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
    | { readonly say: "shut"; readonly shut: boolean };

/**
 * Makes up a room's code.
 *
 * @param random Dice from 0 up to 1
 * @returns The code
 */
export function makeCode(random: () => number): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)] ?? "A").join("");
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

  if (said?.say === "signal" && Number.isInteger(said.to)) {
    return { say: "signal", to: Number(said.to), data: said.data ?? null };
  }

  return said?.say === "shut" ? { say: "shut", shut: said.shut === true } : null;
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
  return said && ["open", "in", "meet", "left", "signal", "no"].includes(String(said.say)) ? said as unknown as TFromRoom : null;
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
