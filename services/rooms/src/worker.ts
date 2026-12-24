import { makeCode, readCode } from "../../../src/net/rooms-protocol.ts";
import { refuse } from "./room.ts";



export { Room } from "./room.ts";

/**
 * How many codes are tried for a new room before giving up: hardly ever is one taken.
 */
const TRIES = 8;

/**
 * Checks whether a page may use the service.
 *
 * @param origin Where the page is from
 * @param allowed The pages that may, apart from ones on a developer's own machine
 * @returns Whether it may
 */
function mayAsk(origin: string | null, allowed: string): boolean {
  if (!origin || !URL.canParse(origin)) {
    return false;
  }

  return allowed.split(",").includes(origin) || ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
}

/**
 * Sends a player on to a room.
 *
 * @param env What the service is set up with
 * @param request What they asked
 * @param as Whether they host it or come in as a guest
 * @param code The room's code
 * @returns The room's answer
 */
async function sendTo(env: Env, request: Request, as: "host" | "guest", code: string): Promise<Response> {
  const url = new URL(request.url);

  url.searchParams.set("as", as);
  url.searchParams.set("code", code);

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

export default {
  /**
   * Answers a player who hosts a room, comes back to theirs, or comes into someone's.
   *
   * @param request What they asked: `/v1/host`, `/v1/host/CODE?key=…` or `/v1/join/CODE`
   * @param env What the service is set up with
   * @returns Their connection
   */
  async fetch(request, env): Promise<Response> {
    const [, version, what, typed = ""] = new URL(request.url).pathname.split("/");
    const code = readCode(typed);

    if (version !== "v1" || (what !== "host" && what !== "join")) {
      return new Response("Rotline's rooms", { status: 404 });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Rooms are for the game", { status: 426 });
    }

    if (!mayAsk(request.headers.get("Origin"), env.ORIGINS)) {
      return new Response("Rooms are for the game", { status: 403 });
    }

    const { success } = await env.LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "" });

    if (!success) {
      return refuse("busy");
    }

    if (what === "host") {
      const answer = code ? await sendTo(env, request, "host", code) : await open(env, request);

      return answer.status === 409 ? refuse("unknown") : answer;
    }

    return code ? sendTo(env, request, "guest", code) : refuse("unknown");
  },
} satisfies ExportedHandler<Env>;
