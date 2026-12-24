import type { TQuickKind } from "../../../src/net/rooms-protocol.ts";

import { makeCode, readCode, readQuick } from "../../../src/net/rooms-protocol.ts";
import { FINDER, zoneOf } from "./finder.ts";
import { refuse, relayOf } from "./room.ts";



export { Finder } from "./finder.ts";
export { Room } from "./room.ts";

/**
 * How many codes are tried for a new room before giving up, as hardly ever is one taken, and how many rooms
 * of strangers, which may have filled up meanwhile.
 */
const TRIES = 8;

/**
 * How a player gets to a room: by opening it, by its code, back into it, or sent there to meet strangers.
 */
type TWay = "host" | "guest" | "back" | "stranger";

/**
 * Checks whether a page may use the service.
 *
 * @param origin Where the page is from
 * @param allowed The pages that may, apart from ones on a developer's own machine
 * @returns Whether it may
 */
function mayAsk(origin: string | null, allowed: string): origin is string {
  if (!origin || !URL.canParse(origin)) {
    return false;
  }

  return allowed.split(",").includes(origin) || ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
}

/**
 * Checks whether the service brings strangers together, which takes a relay to keep their addresses from
 * each other.
 *
 * @param env What the service is set up with
 * @returns Whether it does
 */
function meetsStrangers(env: Env): boolean {
  return relayOf(env) !== null || Boolean(env.DIRECT);
}

/**
 * Sends a player on to a room.
 *
 * @param env What the service is set up with
 * @param request What they asked
 * @param as How they get there
 * @param code The room's code
 * @param more What else the room is to know
 * @returns The room's answer
 */
async function sendTo(env: Env, request: Request, as: TWay, code: string, more: Readonly<Record<string, string>> = {}): Promise<Response> {
  const url = new URL(request.url);

  Object.entries({ ...more, as, code }).forEach(([name, value]) => url.searchParams.set(name, value));

  return env.ROOMS.getByName(code).fetch(new Request(url, request));
}

/**
 * Opens a room no one has.
 *
 * @param env What the service is set up with
 * @param request What the host asked
 * @returns The host's connection
 */
async function open(env: Env, request: Request): Promise<Response> {
  for (let tries = 0; tries < TRIES; tries++) {
    const answer = await sendTo(env, request, "host", makeCode(() => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32));

    if (answer.status !== 409) {
      return answer;
    }
  }

  return refuse("busy");
}

/**
 * Brings a player together with strangers: in a room where some wait, or in a new one for others to be sent to.
 *
 * @param env What the service is set up with
 * @param request What the player asked
 * @param kind What for
 * @returns Their connection
 */
async function meet(env: Env, request: Request, kind: TQuickKind): Promise<Response> {
  if (!meetsStrangers(env)) {
    return refuse("apart");
  }

  const version = new URL(request.url).searchParams.get("version") ?? "";
  const zone = zoneOf(typeof request.cf?.continent === "string" ? request.cf.continent : null);
  const finder = env.FINDER.getByName(FINDER);
  const tried: string[] = [];

  while (tried.length < TRIES) {
    const code = await finder.find({ version, kind, zone }, tried);
    const answer = await sendTo(env, request, "stranger", code, { kind, zone });

    if (answer.status !== 409) {
      return answer;
    }

    tried.push(code);
  }

  return refuse("busy");
}

export default {
  /**
   * Answers a player who opens a room, comes into someone's or back into theirs, or looks for strangers to play
   * with, and a page that asks whether it can offer the last.
   *
   * @param request What they asked: `/v1/host`, `/v1/join/CODE`, `/v1/back/CODE?key=…`, `/v1/quick/KIND` or `/v1/about`
   * @param env What the service is set up with
   * @returns Their connection, or what there is to know
   */
  async fetch(request, env): Promise<Response> {
    const [, version, what, about = ""] = new URL(request.url).pathname.split("/");
    const origin = request.headers.get("Origin");

    if (version !== "v1" || !["host", "join", "back", "quick", "about"].includes(what ?? "")) {
      return new Response("Rotline's rooms", { status: 404 });
    }

    if (!mayAsk(origin, env.ORIGINS)) {
      return new Response("Rooms are for the game", { status: 403 });
    }

    if (what === "about") {
      return Response.json({ quick: meetsStrangers(env) }, { headers: { "Access-Control-Allow-Origin": origin, "Cache-Control": "public, max-age=300", "Vary": "Origin" } });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Rooms are for the game", { status: 426 });
    }

    const { success } = await env.LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "" });

    if (!success) {
      return refuse("busy");
    }

    if (what === "host") {
      return open(env, request);
    }

    if (what === "quick") {
      const kind = readQuick(about);

      return kind ? meet(env, request, kind) : refuse("unknown");
    }

    const code = readCode(about);

    return code ? sendTo(env, request, what === "back" ? "back" : "guest", code) : refuse("unknown");
  },
} satisfies ExportedHandler<Env>;
