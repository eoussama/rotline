import type { TFromRoom, TIceServer, TQuickKind, TRefusal, TToRoom } from "./rooms-protocol";

import { PING, PONG, readFromRoom } from "./rooms-protocol";



/**
 * How often the service is told that a player's still there, how long it may take to answer the first time,
 * and how long a player whose connection to it was lost waits before trying to get back in, longer every time and
 * at most, all in milliseconds.
 */
const RULES = { ping: 25_000, answer: 12_000, again: 1000, longest: 30_000 } as const;

/**
 * How a player gets to a room: by opening one, into someone's by its code, or to wherever strangers wait for
 * someone to play with.
 */
export type TWayIn
  = | { readonly by: "opening" }
    | { readonly by: "code"; readonly code: string }
    | { readonly by: "quick"; readonly kind: TQuickKind };

/**
 * What gets a player back into a room as who they were in it.
 */
export interface TRoomKey {
  readonly code: string;
  readonly key: string;
}

/**
 * What a session is told by the service.
 */
export interface TRoomEars {
  /** The player's in the room, with what gets them back in, their number and the host's, who may be themselves */
  readonly entered: (key: TRoomKey, you: number, host: number) => void;
  /** Someone else hosts the room from now on, who may be the player */
  readonly moved: (host: number) => void;
  /** Someone's there to connect to */
  readonly meet: (peer: number, ice: readonly TIceServer[], strangers: boolean) => void;
  /** Someone left */
  readonly left: (peer: number) => void;
  /** What another player says about how to connect */
  readonly signal: (from: number, data: unknown) => void;
  /** The service can't be reached, or let the player into no room */
  readonly refused: (why: TRefusal | "unreachable") => void;
}

/**
 * The way into a room, kept open for as long as the player is in it: others come in by it, and it's how those
 * in it find each other again once a connection between them is lost.
 */
export class RoomDoor {
  readonly #base: string;
  readonly #version: string;
  readonly #ears: TRoomEars;
  readonly #way: TWayIn;

  #socket: WebSocket | null = null;
  #pinging = 0;
  #answering = 0;
  #retrying = 0;
  #tries = 0;
  /** What gets them back in, once they've been in or when they come back to a page that had been */
  #key: TRoomKey | null;
  #host = -1;
  #entered = false;
  #closed = false;

  /**
   * Knocks.
   *
   * @param base Where the service is
   * @param version The version of the game, which everyone in a room must run
   * @param way How the player gets in
   * @param key What gets them back into the room they had, tried first, if they had one
   * @param ears Told what the service says
   */
  constructor(base: string, version: string, way: TWayIn, key: TRoomKey | null, ears: TRoomEars) {
    this.#base = base;
    this.#version = version;
    this.#ears = ears;
    this.#way = way;
    this.#key = key;
    this.#knock();
  }

  /**
   * Knocks on the door: back into the room they had, or in as they first asked to.
   */
  #knock(): void {
    const way = this.#way;
    const path = this.#key ? `back/${this.#key.code}` : way.by === "opening" ? "host" : way.by === "code" ? `join/${way.code}` : `quick/${way.kind}`;
    // Older browsers take no other kind of address for a socket.
    const url = new URL(`/v1/${path}`, this.#base.replace(/^http/, "ws"));

    url.searchParams.set("version", this.#version);

    if (this.#key) {
      url.searchParams.set("key", this.#key.key);
    }

    const socket = new WebSocket(url);

    this.#socket = socket;
    // One that never answers is no better than one that can't be reached.
    this.#answering = window.setTimeout(() => socket.close(), RULES.answer);
    this.#pinging = window.setInterval(() => socket.readyState === WebSocket.OPEN && socket.send(PING), RULES.ping);
    socket.addEventListener("message", ({ data }) => socket === this.#socket && this.#hear(String(data)));
    socket.addEventListener("close", () => this.#lost(socket));
  }

  /**
   * Hears the service.
   *
   * @param text What it says
   */
  #hear(text: string): void {
    const message = text === PONG ? null : readFromRoom(text);

    if (message && !this.#closed) {
      this.#take(message);
    }
  }

  /**
   * Acts on what the service says.
   *
   * @param message What
   */
  #take(message: TFromRoom): void {
    window.clearTimeout(this.#answering);

    switch (message.say) {
      case "in":
        this.#tries = 0;
        this.#key = { code: message.code, key: message.key };

        if (!this.#entered) {
          this.#entered = true;
          this.#host = message.host;
          this.#ears.entered(this.#key, message.you, message.host);
        }
        else {
          this.#move(message.host);
        }

        break;

      case "host":
        this.#move(message.host);
        break;

      case "there":
        this.say({ say: "here" });
        break;

      case "meet":
        this.#ears.meet(message.peer, message.ice, message.strangers);
        break;

      case "left":
        this.#ears.left(message.peer);
        break;

      case "signal":
        this.#ears.signal(message.from, message.data);
        break;

      case "no":
        this.#refuse(message.why);
        break;
    }
  }

  /**
   * Takes someone else for the host.
   *
   * @param host Their number
   */
  #move(host: number): void {
    if (host !== this.#host) {
      this.#host = host;
      this.#ears.moved(host);
    }
  }

  /**
   * Takes no for an answer, unless it's only that the room they had no longer knows them.
   *
   * @param why Why
   */
  #refuse(why: TRefusal): void {
    if (this.#key && !this.#entered && this.#way.by !== "opening") {
      const socket = this.#socket;

      this.#rest();
      this.#key = null;
      this.#socket = null;
      socket?.close();
      this.#knock();

      return;
    }

    this.close();
    this.#ears.refused(why);
  }

  /**
   * Goes back in once the connection is lost, however long that takes: no one new gets into the room of a host
   * who's not there. Those already playing go on without it.
   *
   * @param socket The connection
   */
  #lost(socket: WebSocket): void {
    if (socket !== this.#socket) {
      return;
    }

    this.#rest();
    this.#socket = null;

    if (this.#closed) {
      return;
    }

    if (!this.#entered) {
      this.#closed = true;
      this.#ears.refused("unreachable");
    }
    else {
      this.#retrying = window.setTimeout(() => this.#knock(), Math.min(RULES.longest, RULES.again * 2 ** this.#tries));
      this.#tries += 1;
    }
  }

  /**
   * Stops every clock.
   */
  #rest(): void {
    window.clearTimeout(this.#answering);
    window.clearTimeout(this.#retrying);
    window.clearInterval(this.#pinging);
  }

  /**
   * Goes back in now rather than later, as the service is needed.
   */
  hurry(): void {
    if (!this.#socket && !this.#closed && this.#entered) {
      this.#rest();
      this.#tries = 0;
      this.#knock();
    }
  }

  /**
   * Says something to the service, if there's a way to right now.
   *
   * @param message What
   * @returns Whether there was
   */
  say(message: TToRoom): boolean {
    const open = this.#socket?.readyState === WebSocket.OPEN;

    if (open) {
      this.#socket?.send(JSON.stringify(message));
    }

    return open;
  }

  /**
   * Closes it for good.
   */
  close(): void {
    this.#closed = true;
    this.#rest();
    this.#socket?.close();
  }
}
