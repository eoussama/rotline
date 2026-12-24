import type { TFromRoom, TIceServer, TRefusal } from "../../../src/net/rooms-protocol.ts";

import { DurableObject } from "cloudflare:workers";
import { LONGEST_MESSAGE, PING, PONG, readToRoom, ROOM_SEATS } from "../../../src/net/rooms-protocol.ts";



/**
 * How long a room is kept with no one in it, for a host who lost their connection to come back to, and the
 * longest one is kept at all, in milliseconds. How long what players connect through a relay with works, in
 * seconds. And how many messages one player may send: connecting takes a few dozen.
 */
const RULES = { empty: 60_000, oldest: 12 * 3_600_000, relay: 6 * 3600, messages: 2000 } as const;

/**
 * Where Cloudflare's relay hands out what players connect through it with.
 */
const RELAY = "https://rtc.live.cloudflare.com/v1/turn/keys";

/**
 * What helps two players who can reach each other find out how, for a service without a relay of its own.
 */
const PLAIN_ICE: readonly TIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478"] }];

/**
 * What a room remembers while it sleeps.
 */
interface TRecord {
  readonly code: string;
  /** What gets the host back into their own room */
  readonly key: string;
  /** The version of the game its players run */
  readonly version: string;
  /** The number of the player who hosts */
  readonly host: number;
  /** Whether it takes no more players */
  readonly shut: boolean;
  /** Whether its players don't know each other, and never see each other's addresses */
  readonly strangers: boolean;
  /** The number the next player gets */
  readonly next: number;
  readonly opened: number;
}

/**
 * What's known of each player's connection.
 */
interface TCaller {
  readonly peer: number;
  /** How many messages they sent */
  readonly said: number;
}

/**
 * One room: it introduces whoever comes in to its host, and passes on what the two say about how to connect.
 * It sleeps the rest of the time, with their connections kept open.
 */
export class Room extends DurableObject<Env> {
  /**
   * Readies a room, or wakes it.
   *
   * @param ctx Its state
   * @param env What it's set up with
   */
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /**
   * Lets a player in, or turns them away.
   *
   * @param request What they came with: whether they host, the room's code, their game's version, and a
   * host's key to a room they had
   * @returns Their connection, or 409 when a room to open is someone else's
   */
  override async fetch(request: Request): Promise<Response> {
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version") ?? "";
    const record = await this.ctx.storage.get<TRecord>("record");

    if (searchParams.get("as") === "host") {
      return this.#host(record, searchParams.get("code") ?? "", version, searchParams.get("key"));
    }

    const why = this.#refusal(record, version);

    if (why || !record) {
      return refuse(why ?? "unknown");
    }

    return this.#admit(record);
  }

  /**
   * Opens the room for its host, or lets them back in.
   *
   * @param record What the room remembers, if it's open
   * @param code Its code
   * @param version The version of the host's game
   * @param key The key they came with, if any
   * @returns Their connection, or 409 when it's someone else's
   */
  async #host(record: TRecord | undefined, code: string, version: string, key: string | null): Promise<Response> {
    if (record && record.key !== key) {
      return new Response(null, { status: 409 });
    }

    const room = record ?? { code, key: crypto.randomUUID(), version, host: 0, shut: false, strangers: false, next: 1, opened: Date.now() };

    if (!record) {
      await this.ctx.storage.put("record", room);
      await this.ctx.storage.setAlarm(Date.now() + RULES.oldest);
    }

    // They may be back before their last connection is known to be gone.
    this.#socketOf(room.host)?.close(1000, "again");

    return this.#accept(room.host, { say: "open", code: room.code, key: room.key, you: room.host });
  }

  /**
   * Says why a player can't come in, if they can't.
   *
   * @param record What the room remembers, if it's open
   * @param version The version of their game
   * @returns Why, or `null` when they can
   */
  #refusal(record: TRecord | undefined, version: string): TRefusal | null {
    if (!record || !this.#socketOf(record.host)) {
      return "unknown";
    }

    if (record.version !== version) {
      return "version";
    }

    if (record.shut) {
      return "shut";
    }

    return this.ctx.getWebSockets().length >= ROOM_SEATS ? "full" : null;
  }

  /**
   * Lets a player in, and introduces them and the host to each other.
   *
   * @param record What the room remembers
   * @returns Their connection
   */
  async #admit(record: TRecord): Promise<Response> {
    const { host, next: peer, strangers } = record;

    await this.ctx.storage.put("record", { ...record, next: peer + 1 });

    const ice = await this.#ice();
    const answer = this.#accept(peer, { say: "in", you: peer, host });

    this.#say(peer, { say: "meet", peer: host, ice, strangers });
    this.#say(host, { say: "meet", peer, ice, strangers });

    return answer;
  }

  /**
   * Gets what helps two players connect: with a relay of the service's own, one that passes on what they say
   * when there's no other way.
   *
   * @returns The servers
   */
  async #ice(): Promise<readonly TIceServer[]> {
    const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = this.env as Env & { readonly TURN_KEY_ID?: string; readonly TURN_KEY_API_TOKEN?: string };

    if (!id || !token) {
      return PLAIN_ICE;
    }

    try {
      const answer = await fetch(`${RELAY}/${id}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: RULES.relay }),
      });
      const { iceServers } = await answer.json<{ readonly iceServers?: readonly TIceServer[] }>();

      return iceServers ?? PLAIN_ICE;
    }
    catch (error) {
      console.error("The relay gave nothing to connect with.", error);

      return PLAIN_ICE;
    }
  }

  /**
   * Takes a player's connection.
   *
   * @param peer The player's number
   * @param first What they're told first
   * @returns The connection
   */
  #accept(peer: number, first: TFromRoom): Response {
    const { 0: theirs, 1: ours } = new WebSocketPair();

    this.ctx.acceptWebSocket(ours, [String(peer)]);
    ours.serializeAttachment({ peer, said: 0 } satisfies TCaller);
    ours.send(JSON.stringify(first));

    return new Response(null, { status: 101, webSocket: theirs });
  }

  /**
   * Finds a player's connection.
   *
   * @param peer The player's number
   * @returns It, if they have one
   */
  #socketOf(peer: number): WebSocket | undefined {
    return this.ctx.getWebSockets(String(peer)).find(({ readyState }) => readyState === WebSocket.OPEN);
  }

  /**
   * Tells a player something, if they're there.
   *
   * @param peer The player's number
   * @param message What
   */
  #say(peer: number, message: TFromRoom): void {
    this.#socketOf(peer)?.send(JSON.stringify(message));
  }

  /**
   * Passes on what a player says to another. Guests only ever talk to the host.
   *
   * @param socket The player's connection
   * @param text What they said
   * @returns When it's passed on
   */
  override async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer): Promise<void> {
    const { peer, said } = socket.deserializeAttachment() as TCaller;
    const message = typeof text === "string" && text.length <= LONGEST_MESSAGE ? readToRoom(text) : null;
    const record = await this.ctx.storage.get<TRecord>("record");

    if (!message || !record || said >= RULES.messages) {
      socket.close(1008, "nonsense");

      return;
    }

    const hosts = peer === record.host;

    socket.serializeAttachment({ peer, said: said + 1 } satisfies TCaller);

    if (message.say === "shut") {
      if (hosts) {
        await this.ctx.storage.put("record", { ...record, shut: message.shut });
      }
    }
    else if (hosts || message.to === record.host) {
      this.#say(message.to, { say: "signal", from: peer, data: message.data });
    }
  }

  /**
   * Lets the others know that a player is gone, and forgets the room a while after the last one is.
   *
   * @param socket Their connection
   * @returns When the others know
   */
  override async webSocketClose(socket: WebSocket): Promise<void> {
    const { peer } = socket.deserializeAttachment() as TCaller;

    // One who came back meanwhile isn't gone.
    if (this.#socketOf(peer)) {
      return;
    }

    const record = await this.ctx.storage.get<TRecord>("record");
    const others = this.ctx.getWebSockets().filter(other => other !== socket && other.readyState === WebSocket.OPEN);

    for (const other of others) {
      const { peer: to } = other.deserializeAttachment() as TCaller;

      if (to === record?.host || peer === record?.host) {
        other.send(JSON.stringify({ say: "left", peer } satisfies TFromRoom));
      }
    }

    if (others.length === 0) {
      await this.ctx.storage.setAlarm(Date.now() + RULES.empty);
    }
  }

  /**
   * Forgets a room that's empty or too old.
   *
   * @returns When it's forgotten
   */
  override async alarm(): Promise<void> {
    const record = await this.ctx.storage.get<TRecord>("record");
    const left = record ? record.opened + RULES.oldest - Date.now() : 0;

    if (left > 0 && this.ctx.getWebSockets().length > 0) {
      await this.ctx.storage.setAlarm(Date.now() + left);

      return;
    }

    this.ctx.getWebSockets().forEach(socket => socket.close(1000, "over"));
    await this.ctx.storage.deleteAll();
  }
}

/**
 * Turns a player away. A page isn't told why a connection wasn't made, so it's made, and then says.
 *
 * @param why Why
 * @returns The connection
 */
export function refuse(why: TRefusal): Response {
  const { 0: theirs, 1: ours } = new WebSocketPair();

  ours.accept();
  ours.send(JSON.stringify({ say: "no", why } satisfies TFromRoom));
  ours.close(4000, why);

  return new Response(null, { status: 101, webSocket: theirs });
}
