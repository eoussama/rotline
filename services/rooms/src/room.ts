import type { TFromRoom, TIceServer, TQuickKind, TRefusal } from "../../../src/net/rooms-protocol.ts";
import type { TZone } from "./finder.ts";

import { DurableObject } from "cloudflare:workers";
import { PING, PONG, readQuick, readToRoom, ROOM_SEATS } from "../../../src/net/rooms-protocol.ts";
import { FINDER, zoneOf } from "./finder.ts";
import { withKey } from "./keys.ts";



/**
 * How long a room is kept with no one in it, for a player who lost their connection to come back to, or whose phone put
 * the game away as they sent someone the room's code, and the longest one is kept at all, in milliseconds. How long what players connect through a relay with works, in
 * seconds. How many messages one player may send: connecting takes a few dozen. And how long a host has to say
 * they're still there, in milliseconds.
 */
const RULES = { empty: 15 * 60_000, oldest: 12 * 3_600_000, relay: 6 * 3600, messages: 2000, answer: 3000 } as const;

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
  /** What gets each player back in as who they were, by their number */
  readonly keys: Readonly<Record<number, string>>;
  /** The version of the game its players run */
  readonly version: string;
  /** The number of the player who hosts */
  readonly host: number;
  /** Whether it takes no more players */
  readonly shut: boolean;
  /** What its players were brought together for and where they are, when they don't know each other and never see each other's addresses */
  readonly strangers: { readonly kind: TQuickKind; readonly zone: TZone } | null;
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
  /** When they came */
  readonly since: number;
  /** Whether a host ever let them in, as they say, or they're one: only they know what's going on in the room */
  readonly met: boolean;
}

/**
 * One room: it introduces whoever comes in to its host, passes on what the two say about how to connect, and
 * has someone else host when the host is gone. It sleeps the rest of the time, with their connections kept open.
 */
export class Room extends DurableObject<Env> {
  /** The host being asked whether they're still there, what comes of it, and whether someone else hosts if they aren't */
  #asking: { readonly host: number; readonly answer: Promise<boolean>; readonly heard: () => void; elects: boolean } | null = null;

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
   * @param request What they came with: whether they open it, come in by its code, come back to it, or were
   * sent to it to meet strangers, and with that its code, their game's version, their key, and what for
   * @returns Their connection, or 409 when a room to open is someone else's, or one to meet strangers in won't do
   */
  override async fetch(request: Request): Promise<Response> {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code") ?? "";
    const version = searchParams.get("version") ?? "";
    const kind = readQuick(searchParams.get("kind") ?? "");
    const record = await this.#remembered();

    switch (searchParams.get("as")) {
      case "host":
        return record ? new Response(null, { status: 409 }) : this.#open({ code, version, strangers: null });

      case "back":
        return this.#back(record, version, searchParams.get("key"));

      case "stranger":
        // Nobody's left in it, so it's as good as new.
        if (kind && (!record || (record.strangers && this.#there.length === 0))) {
          return this.#open({ code, version, strangers: { kind, zone: zoneOf(searchParams.get("zone")) } });
        }

        return this.#admit(record?.strangers ? record : undefined, version, () => new Response(null, { status: 409 }));

      default:
        return this.#admit(record, version, refuse);
    }
  }

  /**
   * Looks up what the room remembers.
   *
   * @returns It, if it's open
   */
  async #remembered(): Promise<TRecord | undefined> {
    return this.ctx.storage.get<TRecord>("record");
  }

  /**
   * What's noted of everyone who's there, whoever has been the longest first: they know more of what's going on than
   * someone who just came, or whose page was just loaded again.
   *
   * @returns What's noted of each connection
   */
  get #callers(): readonly TCaller[] {
    return this.ctx.getWebSockets()
      .filter(({ readyState }) => readyState === WebSocket.OPEN)
      .map(socket => socket.deserializeAttachment() as TCaller)
      .toSorted((one, other) => one.since - other.since || one.peer - other.peer);
  }

  /**
   * The numbers of everyone who's there, whoever has been the longest first.
   *
   * @returns The numbers
   */
  get #there(): readonly number[] {
    return [...new Set(this.#callers.map(({ peer }) => peer))];
  }

  /**
   * Opens the room for the first to come in, who hosts it.
   *
   * @param room What sets it apart
   * @returns Their connection
   */
  async #open(room: Pick<TRecord, "code" | "version" | "strangers">): Promise<Response> {
    const record: TRecord = { ...room, keys: { 0: crypto.randomUUID() }, host: 0, shut: false, next: 1, opened: Date.now() };

    await this.ctx.storage.put("record", record);
    await this.ctx.storage.setAlarm(Date.now() + RULES.oldest);

    const answer = this.#accept(record, 0);

    await this.#list(record);

    return answer;
  }

  /**
   * Lets a player back in as who they were. They may be back before their last connection is known to be gone.
   *
   * @param record What the room remembers, if it's open
   * @param version The version of their game, which may be a newer one by now
   * @param key The key they came with
   * @returns Their connection, or why they can't come in
   */
  async #back(record: TRecord | undefined, version: string, key: string | null): Promise<Response> {
    const [peer] = Object.entries(record?.keys ?? {}).find(([, theirs]) => theirs === key) ?? [];

    if (!record || peer === undefined) {
      return refuse("unknown");
    }

    if (record.version !== version) {
      return refuse("version");
    }

    // Someone else may have taken their place while they were away.
    if (this.#taken(record, Number(peer)) >= ROOM_SEATS) {
      return refuse("full");
    }

    this.ctx.getWebSockets(peer).forEach(socket => socket.close(1000, "again"));

    // Whoever hosted it may have left for good meanwhile, with no one there to take over.
    const next = { ...record, host: this.#hostFor(record, Number(peer)) };

    if (next.host !== record.host) {
      await this.ctx.storage.put("record", next);
    }

    const answer = this.#accept(next, Number(peer));

    await this.#list(next);

    return answer;
  }

  /**
   * Finds out who hosts the room as someone comes in: whoever does, even if they aren't there right now, unless they left
   * for good and there's no one else.
   *
   * @param record What the room remembers
   * @param peer The number of whoever comes in
   * @returns The host's number
   */
  #hostFor(record: TRecord, peer: number): number {
    return record.keys[record.host] === undefined && this.#there.every(other => other === peer) ? peer : record.host;
  }

  /**
   * Counts the places taken in the room. Among friends, a host who isn't there right now keeps theirs.
   *
   * @param record What the room remembers
   * @param besides Whose place doesn't count, if they have one, or `null` to count everyone's
   * @returns How many
   */
  #taken(record: TRecord, besides: number | null): number {
    const { host, keys, strangers } = record;
    const there = new Set([...this.#there, ...(strangers === null && keys[host] !== undefined ? [host] : [])]);

    return [...there].filter(peer => peer !== besides).length;
  }

  /**
   * Checks whether a player can come in. A room among friends that no one's in right now is still open: its host may only
   * have put the game away for a moment.
   *
   * @param record What the room remembers, if it's open
   * @param version The version of their game
   * @returns What the room remembers when they can, or why they can't
   */
  #openTo(record: TRecord | undefined, version: string): TRecord | TRefusal {
    if (!record || (this.#there.length === 0 && record.strangers)) {
      return "unknown";
    }

    if (record.version !== version) {
      return "version";
    }

    if (record.shut) {
      return "shut";
    }

    return this.#taken(record, null) >= ROOM_SEATS ? "full" : record;
  }

  /**
   * Lets a player in, and introduces them and the host to each other. A host who isn't there right now may be back
   * any moment, and only once they left for good does whoever comes into the empty room host it.
   *
   * @param was What the room remembers, if it's open
   * @param version The version of their game
   * @param turnAway What they're answered when they can't come in, given why
   * @returns Their connection
   */
  async #admit(was: TRecord | undefined, version: string, turnAway: (why: TRefusal) => Response): Promise<Response> {
    const open = this.#openTo(was, version);

    if (typeof open === "string") {
      return turnAway(open);
    }

    // Friends who come in while the host's away have no one to connect to yet. Strangers never go without the relay.
    const ice = open.strangers || this.#socketOf(open.host) ? await this.#ice(open.strangers !== null) : PLAIN_ICE;
    // Others may have come in while the relay answered, or the room been shut, or handed to someone else. From
    // here on nothing's waited for but the room's own memory, which lets no one else in between.
    const now = this.#openTo(await this.#remembered(), version);

    if (typeof now === "string") {
      return turnAway(now);
    }

    if (!ice) {
      // Whoever sent them here counted them in already.
      await this.#list(now);

      return refuse("apart");
    }

    const { next: peer, keys } = now;
    const host = this.#hostFor(now, peer);
    const next = { ...now, next: peer + 1, host, keys: withKey(keys, peer, crypto.randomUUID(), [...this.#there, host]) };

    await this.ctx.storage.put("record", next);

    const answer = this.#accept(next, peer);

    if (host !== peer && this.#socketOf(host)) {
      this.#introduce(next, peer, ice);
    }

    await this.#list(next);

    return answer;
  }

  /**
   * Has the host and someone else in the room connect to each other.
   *
   * @param record What the room remembers
   * @param peer The other's number
   * @param ice What helps them
   */
  #introduce(record: TRecord, peer: number, ice: readonly TIceServer[]): void {
    const { host } = record;
    // Only a service on a developer's own machine has strangers meet with no relay.
    const strangers = record.strangers !== null && ice !== PLAIN_ICE;

    this.#say(peer, { say: "meet", peer: host, ice, strangers });
    this.#say(host, { say: "meet", peer, ice, strangers });
  }

  /**
   * Notes something about a player's connection.
   *
   * @param socket Their connection, if they have one
   * @param what What
   */
  #note(socket: WebSocket | undefined, what: Partial<TCaller>): void {
    socket?.serializeAttachment({ ...socket.deserializeAttachment() as TCaller, ...what } satisfies TCaller);
  }

  /**
   * Has someone else host the room, and everyone else there connect to them: whoever's named, or else whoever has been
   * there the longest of those who know what's going on in it.
   *
   * @param was What the room remembers right now
   * @param to Who's to host it, or `null` for whoever comes next
   * @param leaving Whether the one who hosted it won't be there
   * @param anyone Whether someone who only waits for the host will do as well, though they have nothing to go on with
   * @returns When they're about to, or at once with no one there who'd do
   */
  async #elect(was: TRecord, to: number | null, leaving: boolean, anyone: boolean): Promise<void> {
    const others = this.#callers.filter(({ peer }) => peer !== was.host);
    const { peer: host } = others.find(({ peer }) => peer === to) ?? others.find(({ met }) => met) ?? (anyone ? others[0] : undefined) ?? {};

    if (host === undefined) {
      return;
    }

    const guests = this.#there.filter(peer => peer !== host && !(leaving && peer === was.host));

    this.#note(this.#socketOf(host), { met: true });
    await this.ctx.storage.put("record", { ...was, host });
    this.#there.forEach(peer => this.#say(peer, { say: "host", host, left: leaving }));

    if (guests.length === 0) {
      return;
    }

    const ice = await this.#ice(was.strangers !== null);
    const record = await this.#remembered();

    // Someone else may have been named while the relay answered. With none to be had right now, strangers ask again in a
    // while rather than connect without one.
    if (ice && record?.host === host) {
      guests.filter(peer => this.#socketOf(peer)).forEach(peer => this.#introduce(record, peer, ice));
    }
  }

  /**
   * Has a player leave: someone else hosts if they did, and they don't get back in as who they were unless only their
   * page closed. One who may be back hosts on when no one there knows the room yet. Among friends, a room no one can
   * come back to is done with.
   *
   * @param was What the room remembers
   * @param peer The player's number
   * @param to Who's to host it after them, or `null` for whoever comes next
   * @param slips Whether they may be back
   * @returns When they're gone
   */
  async #leave(was: TRecord, peer: number, to: number | null, slips: boolean): Promise<void> {
    const keys = slips ? was.keys : Object.fromEntries(Object.entries(was.keys).filter(([number]) => Number(number) !== peer));

    if (Object.keys(keys).length === 0 && !was.strangers) {
      await this.#forget();

      return;
    }

    if (!slips) {
      await this.ctx.storage.put("record", { ...was, keys });
    }

    if (peer === was.host) {
      await this.#elect({ ...was, keys }, to, true, !slips);
    }
  }

  /**
   * Forgets the room, and lets go of whoever's still connected to it.
   *
   * @returns When it's forgotten
   */
  async #forget(): Promise<void> {
    this.ctx.getWebSockets().forEach(socket => socket.close(1000, "over"));
    await this.ctx.storage.deleteAll();
  }

  /**
   * Finds out whether the host still answers: a page that's frozen, as a phone does to one out of sight, keeps its
   * connection and says nothing. Everyone who asks meanwhile waits for the one answer.
   *
   * @param host Their number
   * @param elects Whether someone else is to host should they not
   * @returns Whether they do
   */
  async #answers(host: number, elects: boolean): Promise<boolean> {
    if (this.#asking?.host !== host) {
      let heard = (): void => {};
      const said = this.#socketOf(host)
        ? new Promise<boolean>((resolve) => {
            // A room with nothing left to wait for costs nothing.
            const timer = setTimeout(resolve, RULES.answer, false);

            heard = () => {
              clearTimeout(timer);
              resolve(true);
            };
          })
        : Promise.resolve(false);

      this.#asking = { host, answer: this.#settle(host, said), heard, elects };
      this.#say(host, { say: "there" });
    }

    this.#asking.elects ||= elects;

    return this.#asking.answer;
  }

  /**
   * Has someone else host the room should its host not answer, and anyone need them to.
   *
   * @param host The host's number
   * @param said Whether they do, once it's known
   * @returns Whether they do
   */
  async #settle(host: number, said: Promise<boolean>): Promise<boolean> {
    const there = await said;
    const record = await this.#remembered();

    // Whoever hosts by now may have been asked meanwhile.
    const elects = this.#asking?.host === host && this.#asking.elects;

    if (!there && elects && record?.host === host) {
      await this.#elect(record, null, false, true);
    }

    if (this.#asking?.host === host) {
      this.#asking = null;
    }

    return there;
  }

  /**
   * Lets the finder know how full a room of strangers is, for more of them to be sent there.
   *
   * @param record What the room remembers
   * @returns When it knows
   */
  async #list(record: TRecord): Promise<void> {
    const { code, version, strangers, shut } = record;

    if (strangers) {
      await this.env.FINDER.getByName(FINDER).list(code, { ...strangers, version, seats: shut ? ROOM_SEATS : this.#there.length });
    }
  }

  /**
   * Gets what helps two players connect: with a relay of the service's own, one that passes on what they say
   * when there's no other way.
   *
   * @param strangers Whether they're strangers, who only connect through a relay
   * @returns The servers, or `null` for strangers with no relay to be had
   */
  async #ice(strangers: boolean): Promise<readonly TIceServer[] | null> {
    const without = strangers && !this.env.DIRECT ? null : PLAIN_ICE;
    const relay = relayOf(this.env);

    if (!relay) {
      return without;
    }

    try {
      const answer = await fetch(`${RELAY}/${relay.id}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${relay.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: RULES.relay }),
      });
      const { iceServers } = await answer.json<{ readonly iceServers?: readonly TIceServer[] }>();

      return iceServers ?? without;
    }
    catch (error) {
      console.error("The relay gave nothing to connect with.", error);

      return without;
    }
  }

  /**
   * Takes a player's connection, and tells them where they are.
   *
   * @param record What the room remembers
   * @param peer The player's number
   * @returns The connection
   */
  #accept(record: TRecord, peer: number): Response {
    const { code, host, keys } = record;
    const { 0: theirs, 1: ours } = new WebSocketPair();

    this.ctx.acceptWebSocket(ours, [String(peer)]);
    ours.serializeAttachment({ peer, said: 0, since: Date.now(), met: peer === host } satisfies TCaller);
    ours.send(JSON.stringify({ say: "in", code, key: keys[peer] ?? "", you: peer, host } satisfies TFromRoom));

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
    const message = typeof text === "string" ? readToRoom(text) : null;
    const record = await this.#remembered();

    if (!message || !record || said >= RULES.messages) {
      socket.close(1008, "nonsense");

      return;
    }

    const hosts = peer === record.host;

    this.#note(socket, { said: said + 1 });

    switch (message.say) {
      case "signal":
        if (hosts || message.to === record.host) {
          this.#say(message.to, { say: "signal", from: peer, data: message.data });
        }

        break;

      case "shut":
        if (hosts) {
          await this.ctx.storage.put("record", { ...record, shut: message.shut });
          await this.#list({ ...record, shut: message.shut });
        }

        break;

      case "here":
        if (this.#asking?.host === peer) {
          this.#asking.heard();
        }

        break;

      case "hand":
        if (hosts) {
          await this.#elect(record, message.to, false, false);
        }

        break;

      case "met":
        this.#note(socket, { met: true });
        break;

      case "leave":
        await this.#leave(record, peer, message.to, message.slips);
        break;

      case "lost":
        if (!hosts && message.host === record.host) {
          await this.#lost(peer, record, message.waits);
        }

        break;
    }
  }

  /**
   * Has a player who can't get through to the host connect to them again, or to someone else with the host gone, unless
   * they'd rather wait for them.
   *
   * @param peer The player's number
   * @param was What the room remembers
   * @param waits Whether they would
   * @returns When they're about to
   */
  async #lost(peer: number, was: TRecord, waits: boolean): Promise<void> {
    const there = await this.#answers(was.host, !waits);
    const ice = there ? await this.#ice(was.strangers !== null) : null;
    const record = await this.#remembered();

    // With someone else hosting, everyone's been told whom to connect to.
    if (record?.host !== was.host) {
      return;
    }

    if (!there) {
      this.#say(peer, { say: "away" });
    }
    else if (ice) {
      this.#introduce(record, peer, ice);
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

    const record = await this.#remembered();

    // A room that was let go of already isn't kept, and there's no one to tell.
    if (!record) {
      return;
    }

    const others = this.ctx.getWebSockets().filter(other => other !== socket && other.readyState === WebSocket.OPEN);

    for (const other of others) {
      const { peer: to } = other.deserializeAttachment() as TCaller;

      if (to === record.host || peer === record.host) {
        other.send(JSON.stringify({ say: "left", peer } satisfies TFromRoom));
      }
    }

    if (others.length === 0) {
      await this.ctx.storage.setAlarm(Date.now() + RULES.empty);
    }

    await this.#list(record);
  }

  /**
   * Takes a connection that broke for one that closed.
   *
   * @param socket The connection
   * @returns When the others know
   */
  override async webSocketError(socket: WebSocket): Promise<void> {
    await this.webSocketClose(socket);
  }

  /**
   * Forgets a room that's empty or too old.
   *
   * @returns When it's forgotten
   */
  override async alarm(): Promise<void> {
    const record = await this.#remembered();
    const left = record ? record.opened + RULES.oldest - Date.now() : 0;

    if (left > 0 && this.ctx.getWebSockets().length > 0) {
      await this.ctx.storage.setAlarm(Date.now() + left);

      return;
    }

    await this.#forget();
  }
}

/**
 * Gets what the service's own relay is used with.
 *
 * @param env What the service is set up with
 * @returns It, or `null` for a service without one
 */
export function relayOf(env: Env): { readonly id: string; readonly token: string } | null {
  const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = env as Env & { readonly TURN_KEY_ID?: string; readonly TURN_KEY_API_TOKEN?: string };

  return id && token ? { id, token } : null;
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
