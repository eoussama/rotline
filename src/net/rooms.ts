import type { TFromRoom, TIceServer, TRefusal, TToRoom } from "./rooms-protocol";

import { PING, PONG, readFromRoom } from "./rooms-protocol";



/**
 * How often the service is told that a player's still there, how long it may take to answer the first time,
 * and how long a host waits before trying to get back in, longer every time, all in milliseconds. And how
 * often they try.
 */
const RULES = { ping: 25_000, answer: 12_000, again: 1000, longest: 30_000, tries: 12 } as const;

/**
 * What the service had to say to whoever's in a room.
 */
export interface TRoomEars {
  /** They're in: the room's code for a host, or `null` for a guest, and their own number */
  readonly entered: (code: string | null, you: number, host: number) => void;
  /** There's someone to connect to */
  readonly meet: (peer: number, ice: readonly TIceServer[], strangers: boolean) => void;
  /** Someone's connection to the service ended, which doesn't mean that the one to them did */
  readonly left: (peer: number) => void;
  /** Someone says how to connect to them */
  readonly signal: (from: number, data: unknown) => void;
  /** They can't come in, or the service can't be reached */
  readonly refused: (why: TRefusal | "unreachable") => void;
}

/**
 * A player's place in a room, by the service that introduces them to the others in it. A host who loses it
 * gets it back; a guest only needs it until they're connected.
 */
export class RoomDoor {
  readonly #base: string;
  readonly #version: string;
  readonly #ears: TRoomEars;
  #socket: WebSocket | null = null;
  #pinging = 0;
  #answering = 0;
  #retrying = 0;
  #tries = 0;
  #own: { readonly code: string; readonly key: string } | null = null;
  #entered = false;
  #closed = false;

  /**
   * Goes to a room.
   *
   * @param base Where the service is, such as `wss://rooms.example.com`
   * @param version The version of the game, which everyone in a room shares
   * @param code The code of the room to go into as a guest, or `null` to open one
   * @param ears What to tell of it
   */
  constructor(base: string, version: string, code: string | null, ears: TRoomEars) {
    this.#base = base;
    this.#version = version;
    this.#ears = ears;
    this.#knock(code === null ? "host" : `join/${code}`);
  }

  /**
   * Whether there's a way to say something to the others by the service.
   *
   * @returns Whether there is
   */
  get open(): boolean {
    return this.#entered && this.#socket?.readyState === WebSocket.OPEN;
  }

  /**
   * Connects to the service.
   *
   * @param path What to ask of it
   */
  #knock(path: string): void {
    const url = new URL(`/v1/${path}`, this.#base);

    url.searchParams.set("version", this.#version);

    if (this.#own) {
      url.searchParams.set("key", this.#own.key);
    }

    const socket = new WebSocket(url);

    this.#socket = socket;
    // One that never answers is no better than one that can't be reached.
    this.#answering = window.setTimeout(() => socket.close(), RULES.answer);
    this.#pinging = window.setInterval(() => socket.readyState === WebSocket.OPEN && socket.send(PING), RULES.ping);
    socket.addEventListener("message", ({ data }) => this.#hear(String(data)));
    socket.addEventListener("close", () => this.#lost(socket));
  }

  /**
   * Takes what the service says.
   *
   * @param text The message
   */
  #hear(text: string): void {
    const message = text === PONG ? null : readFromRoom(text);

    if (message && !this.#closed) {
      this.#take(message);
    }
  }

  /**
   * Passes on what the service says.
   *
   * @param message What it says
   */
  #take(message: TFromRoom): void {
    window.clearTimeout(this.#answering);

    switch (message.say) {
      case "open":
        this.#tries = 0;
        this.#own = { code: message.code, key: message.key };
        this.#enter(message.code, message.you, message.you);
        break;

      case "in":
        this.#enter(null, message.you, message.host);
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
        this.close();
        this.#ears.refused(message.why);
        break;
    }
  }

  /**
   * Lets it be known, once, that they're in.
   *
   * @param code The room's code, for its host
   * @param you Their number
   * @param host The host's
   */
  #enter(code: string | null, you: number, host: number): void {
    if (!this.#entered) {
      this.#entered = true;
      this.#ears.entered(code, you, host);
    }
  }

  /**
   * Has a host whose connection to the service ended get back into their room, and a player who never got in
   * know that they can't.
   *
   * @param socket The connection
   */
  #lost(socket: WebSocket): void {
    if (socket !== this.#socket) {
      return;
    }

    window.clearTimeout(this.#answering);
    window.clearInterval(this.#pinging);
    this.#socket = null;

    if (this.#closed) {
      return;
    }

    if (!this.#entered) {
      this.#closed = true;
      this.#ears.refused("unreachable");
    }
    else if (this.#own && this.#tries < RULES.tries) {
      const { code } = this.#own;

      this.#retrying = window.setTimeout(() => this.#knock(`host/${code}`), Math.min(RULES.longest, RULES.again * 2 ** this.#tries));
      this.#tries += 1;
    }
  }

  /**
   * Says something to the service, or to another player by it.
   *
   * @param message What
   */
  say(message: TToRoom): void {
    if (this.#socket?.readyState === WebSocket.OPEN) {
      this.#socket.send(JSON.stringify(message));
    }
  }

  /**
   * Leaves for good.
   */
  close(): void {
    this.#closed = true;
    window.clearTimeout(this.#answering);
    window.clearTimeout(this.#retrying);
    window.clearInterval(this.#pinging);
    this.#socket?.close();
  }
}
