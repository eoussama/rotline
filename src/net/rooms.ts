import type { TFromRoom, TIceServer, TQuickKind, TRefusal, TToRoom } from "./rooms-protocol";

import { PING, PONG, readFromRoom } from "./rooms-protocol";



/**
 * How often the service is told that a player's still there, how long it may take to answer the first time and
 * from then on, and how long a player whose connection to it was lost waits before trying to get back in, longer
 * every time and at most, or after too many tries, all in milliseconds.
 */
const RULES = { ping: 25_000, answer: 12_000, pong: 5000, again: 1000, longest: 30_000, busy: 15_000 } as const;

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
  /** The player's in the room, with what gets them back in, their number and the host's, who may be themselves, and whether they're back in the one they had */
  readonly entered: (key: TRoomKey, you: number, host: number, back: boolean) => void;
  /** Someone else hosts the room from now on, who may be the player, or only for as long as the player wasn't there, with it lent */
  readonly moved: (host: number, lent: boolean) => void;
  /** Whoever hosted the room before the player came into it, with no one there, is back */
  readonly claimed: (peer: number) => void;
  /** Someone's there to connect to */
  readonly meet: (peer: number, ice: readonly TIceServer[], strangers: boolean) => void;
  /** Someone left */
  readonly left: (peer: number) => void;
  /** What another player says about how to connect */
  readonly signal: (from: number, data: unknown) => void;
  /** The service can't be reached, or let the player into no room, or not back into theirs */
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
  /** Whether trying again any sooner would only be one try more */
  #waits = false;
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
    this.#expect(socket, RULES.answer);
    this.#pinging = window.setInterval(() => this.#check(), RULES.ping);
    socket.addEventListener("message", ({ data }) => socket === this.#socket && this.#hear(String(data)));
    socket.addEventListener("close", () => this.#lost(socket));
  }

  /**
   * Waits for the service to say something. One that never answers is no better than one that can't be reached.
   *
   * @param socket The connection
   * @param within How long it has, in milliseconds
   */
  #expect(socket: WebSocket, within: number): void {
    this.#answering = window.setTimeout(() => this.#lost(socket), within);
  }

  /**
   * Checks that the service still hears the player: a connection may be gone without either end being told.
   */
  #check(): void {
    const socket = this.#socket;

    if (socket?.readyState === WebSocket.OPEN && this.#answering === 0) {
      socket.send(PING);
      this.#expect(socket, RULES.pong);
    }
  }

  /**
   * Hears the service.
   *
   * @param text What it says
   */
  #hear(text: string): void {
    const message = text === PONG ? null : readFromRoom(text);

    window.clearTimeout(this.#answering);
    this.#answering = 0;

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
    switch (message.say) {
      case "in": {
        const back = this.#key !== null;

        this.#tries = 0;
        this.#key = { code: message.code, key: message.key };

        if (!this.#entered) {
          this.#entered = true;
          this.#host = message.host;
          this.#ears.entered(this.#key, message.you, message.host, back);
        }
        else {
          this.#move(message.host, message.lent);
        }

        break;
      }

      case "host":
        this.#move(message.host);
        break;

      case "claim":
        this.#ears.claimed(message.peer);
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
   * @param lent Whether they only are for as long as the player wasn't there
   */
  #move(host: number, lent = false): void {
    if (host !== this.#host) {
      this.#host = host;
      this.#ears.moved(host, lent);
    }
  }

  /**
   * Takes no for an answer, unless it's only that the room they had no longer knows them, or that they're to try
   * again later to get back into it: after too many tries, or as someone else came in the moment they lost the line.
   *
   * @param why Why
   */
  #refuse(why: TRefusal): void {
    const socket = this.#socket;

    if (socket && this.#key && (why === "busy" || (why === "full" && this.#entered))) {
      this.#lost(socket, true);

      return;
    }

    if (this.#key && !this.#entered && this.#way.by !== "opening") {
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
   * @param busy Whether the service has no time or place for them right now
   */
  #lost(socket: WebSocket, busy = false): void {
    if (socket !== this.#socket) {
      return;
    }

    this.#rest();
    this.#socket = null;
    // Closing one that leads nowhere can take a browser a minute, so that isn't waited for.
    socket.close();

    if (this.#closed) {
      return;
    }

    if (!this.#entered && !busy) {
      this.#closed = true;
      this.#ears.refused("unreachable");
    }
    else {
      this.#waits = busy;
      this.#retrying = window.setTimeout(() => this.#knock(), busy ? RULES.busy : Math.min(RULES.longest, RULES.again * 2 ** this.#tries));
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
    this.#answering = 0;
  }

  /**
   * Goes back in now rather than later, as the service is needed, or makes sure that it still hears the player.
   */
  hurry(): void {
    if (this.#socket) {
      this.#check();
    }
    else if (this.#entered && !this.#closed && !this.#waits) {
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
