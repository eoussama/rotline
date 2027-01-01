import type { GuestParty } from "../src/net/guest";
import type { TRoomEars, TRoomKey, TWayIn } from "../src/net/rooms";
import type { TFromRoom, TToRoom } from "../src/net/rooms-protocol";
import type { TGathering, TMeans, TParting, TSessionNeeds } from "../src/net/session";
import type { TCompany, TMuster, TStage } from "../src/systems/company";
import type { TProfile } from "../src/systems/seat";

import { afterEach, describe, expect, it, vi } from "vitest";
import { callerOf } from "../services/rooms/src/callers";
import { MOST_KEYS, withKey } from "../services/rooms/src/keys";
import { USUAL_MATCH } from "../src/content/versus";
import { BARE_STOCK, FULL_STOCK } from "../src/core/armory";
import { seededRandom } from "../src/core/random";
import { HostParty } from "../src/net/host";
import { RoomDoor } from "../src/net/rooms";
import { CODE_LENGTH, LONGEST_MESSAGE, makeCode, PING, PONG, readCode, readFromRoom, readToRoom } from "../src/net/rooms-protocol";
import { RtcLink } from "../src/net/rtc";
import { Session } from "../src/net/session";
import { readProfile, readStock } from "../src/systems/profiles";
import { matchStock } from "../src/world/arena";
import { loopback } from "./fixtures/loopback";



/**
 * A made-up service with one room, whose players are connected without a network.
 *
 * @returns How a session gets to the others by it, what each said to it, and ways to have a player drop out without a
 * word, to have them told to connect to the host again before the host is, and to tell them anything
 */
function serviceOf(): TMeans & { readonly said: (readonly [peer: number, message: TToRoom])[]; readonly vanish: (peer: number) => void; readonly meet: (peer: number) => void; readonly ears: ReadonlyMap<number, TRoomEars> } {
  const said: (readonly [peer: number, message: TToRoom])[] = [];
  const ears = new Map<number, TRoomEars>();
  const ends: { readonly peers: readonly number[]; readonly hang: () => void }[] = [];
  const opened: (() => void)[] = [];
  let next = 0;
  let host = 0;
  let pair = loopback();
  const introduce = (peer: number): void => {
    const [ours] = pair = loopback();

    ends.push({ peers: [host, peer], hang: () => ours.close() });
    ears.get(host)?.meet(peer, [], false);
    ears.get(peer)?.meet(host, [], false);
    opened.splice(0).forEach(act => act());
  };
  const elect = (to: number | null, leaving: boolean): void => {
    const before = host;
    const others = [...ears.keys()].filter(peer => peer !== before);

    host = others.find(peer => peer === to) ?? others[0] ?? before;

    if (host !== before) {
      [...ears.values()].forEach(({ moved }) => moved(host, leaving));
      [...ears.keys()].filter(peer => peer !== host && !(leaving && peer === before)).forEach(introduce);
    }
  };

  return {
    knock: (_base, _version, way, key, theirs) => {
      const you = next;
      const code = way.by === "code" ? way.code : "ABCDE";

      next += 1;
      queueMicrotask(() => {
        if (code !== "ABCDE") {
          theirs.refused("unknown");

          return;
        }

        ears.set(you, theirs);
        host = ears.has(host) ? host : you;
        theirs.entered(key ?? { code, key: `${you}` }, you, host, key !== null);

        if (you !== host) {
          introduce(you);
        }
      });

      return {
        say: (message) => {
          said.push([you, message]);
          queueMicrotask(() => {
            if ((message.say === "hand" || message.say === "leave") && you === host) {
              elect(message.to, message.say === "leave");
            }
            else if (message.say === "lost" && message.host === host) {
              if (ears.has(host)) {
                introduce(you);
              }
              else {
                elect(null, false);
              }
            }
          });

          return true;
        },
        hurry: () => {},
        close: () => ears.delete(you),
      };
    },
    dial: ({ calls, opened: act }) => {
      opened.push(act);

      return Object.assign(pair[calls ? 1 : 0], { hear: () => {} });
    },
    said,
    meet: peer => ears.get(peer)?.meet(host, [], false),
    ears,
    vanish: (peer) => {
      ears.delete(peer);
      [...ears.values()].forEach(({ left }) => left(peer));
      ends.filter(({ peers }) => peers.includes(peer)).forEach(({ hang }) => hang());
    },
  };
}

/**
 * Has a run begin on a made-up stage.
 *
 * @param party Those who play it
 * @param seated Whom it lets in, added to as it does
 * @returns The seats on it
 */
function begin(party: TCompany | undefined, seated: number[] = []) {
  const seats = [0, 1, 2, 3].map(id => ({ id, away: false, profile: { survivor: "sam", rank: 1, boons: new Set(), stock: FULL_STOCK } }));

  party?.begin({ turn: { lags: [], as: () => {} }, seats, ledger: { shared: new Map(), own: new Map() }, admit: async (seat: number) => seated.push(seat) > 0 } as unknown as TStage);

  return seats;
}

/**
 * A player who goes into a room.
 *
 * @param means How they get there
 * @param to The room's code, or what they look for strangers to play, or `null` to open a room
 * @param survivor Who they play as
 * @param who What tells them from anyone else
 * @returns Their session, and what they're told of it
 */
function playerIn(means: TMeans, to: string | null, survivor: TProfile["survivor"], who = `${Math.random()}`) {
  const told: { gathering: TGathering | null; musters: TMuster[]; parted: TParting[]; carried: TCompany[]; ended: number; waited: number; knownBy: string[] } = { gathering: null, musters: [], parted: [], carried: [], ended: 0, waited: 0, knownBy: [] };
  const way: TWayIn = to === null ? { by: "opening" } : to === "coop" || to === "versus" ? { by: "quick", kind: to } : { by: "code", code: to };
  const needs: TSessionNeeds = {
    base: "ws://nowhere",
    version: "1",
    who: (code, host) => {
      told.knownBy.push(`${code}/${host}`);

      return `${who} to ${code}/${host}`;
    },
    power: 1,
    profile: { survivor, rank: 2, boons: new Set(), stock: FULL_STOCK },
    setup: { mode: "survival", threat: 0, seed: "", match: USUAL_MATCH, car: "pickup", off: [] },
    kept: () => {},
    changed: gathering => (told.gathering = gathering),
    start: muster => told.musters.push(muster),
    carryOn: (party) => {
      told.carried.push(party);
      begin(party);
    },
    ended: () => (told.ended += 1),
    waits: () => (told.waited += 1),
    parted: why => told.parted.push(why),
  };

  return { session: new Session(way, null, needs, means), told };
}

/**
 * Lets everything that's on its way arrive, and what that sets off in turn. A few short waits, as on a busy computer one
 * long one can be over before what comes in between had its turn.
 *
 * @returns When it has
 */
async function settle(): Promise<void> {
  for (let wait = 0; wait < 6; wait++) {
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

describe("a room's code", () => {
  it("is easy to read out, and read back however it's typed", () => {
    const code = makeCode(seededRandom(4));

    expect(code).toHaveLength(CODE_LENGTH);
    expect(readCode(` ${code.toLowerCase().slice(0, 2)}-${code.slice(2)} `)).toBe(code);
    expect(readCode("ABC")).toBeNull();
    expect(readCode("ABCD0")).toBeNull();
    expect(readCode("ABCD/")).toBeNull();
  });
});

describe("what's said to the service", () => {
  it("is taken only when it makes sense", () => {
    expect(readToRoom("{\"say\":\"signal\",\"to\":1,\"data\":{\"a\":1}}")).toEqual({ say: "signal", to: 1, data: { a: 1 } });
    expect(readToRoom("{\"say\":\"shut\",\"shut\":\"yes\"}")).toEqual({ say: "shut", shut: false });
    expect(readToRoom("{\"say\":\"hand\",\"to\":\"all\"}")).toEqual({ say: "hand", to: null });
    expect(readToRoom("{\"say\":\"leave\",\"to\":2}")).toEqual({ say: "leave", to: 2, slips: false });
    expect(readToRoom("{\"say\":\"signal\",\"to\":\"all\"}")).toBeNull();
    expect(readToRoom("null")).toBeNull();
    expect(readToRoom("{")).toBeNull();
    expect(readToRoom(JSON.stringify({ say: "signal", to: 1, data: "x".repeat(LONGEST_MESSAGE) }))).toBeNull();
    expect(readFromRoom("{\"say\":\"no\",\"why\":\"full\"}")).toEqual({ say: "no", why: "full" });
    expect(readFromRoom("{\"say\":\"boo\"}")).toBeNull();
  });
});

describe("the way into a room", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const ROOM = { code: "ABCDE", key: "key" };

  /**
   * Knocks on the door of a service that says only what it's told to.
   *
   * @param way How the player gets in
   * @param key What gets them back in
   * @returns The door, what's heard of it, where it knocked, and a way to have the service say something
   */
  function knock(way: TWayIn, key: TRoomKey | null = null) {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);

    const sockets: (EventTarget & { readonly url: URL; readonly sent: string[] })[] = [];

    vi.stubGlobal("WebSocket", class extends EventTarget {
      static readonly OPEN = 1;
      readonly readyState = 1;
      readonly sent: string[] = [];
      readonly url: URL;

      constructor(url: URL) {
        super();
        this.url = url;
        sockets.push(this);
      }

      send(text: string): void {
        this.sent.push(text);
      }

      close(): void {}
    });

    const refused = vi.fn();
    const entered = vi.fn();
    const returned = vi.fn();
    const nothing = (): void => {};
    const door = new RoomDoor("https://rooms", "1", way, key, { entered, returned, moved: nothing, away: nothing, meet: nothing, left: nothing, signal: nothing, refused });
    const say = (what: TFromRoom | typeof PONG): unknown => sockets.at(-1)?.dispatchEvent(new MessageEvent("message", { data: what === PONG ? PONG : JSON.stringify(what) }));

    return { door, refused, entered, returned, sockets, say };
  }

  it("is tried again for as long as it takes", () => {
    const { door, refused, sockets, say } = knock({ by: "opening" });

    say({ say: "in", ...ROOM, you: 0, host: 0 });

    for (let tries = 0; tries < 40; tries++) {
      sockets.at(-1)?.dispatchEvent(new Event("close"));
      vi.advanceTimersByTime(30_000);
    }

    expect(sockets.length).toBeGreaterThan(40);
    expect(refused).not.toHaveBeenCalled();
    door.close();
  });

  it("is taken anew once the service goes quiet, at once when it's needed", () => {
    const { door, sockets, say } = knock({ by: "opening" });

    say({ say: "in", ...ROOM, you: 0, host: 0 });

    for (let pings = 0; pings < 4; pings++) {
      vi.advanceTimersByTime(25_000);
      say(PONG);
    }

    expect(sockets.map(({ sent }) => sent)).toEqual([[PING, PING, PING, PING]]);
    // From here on, nothing comes through anymore.
    door.hurry();
    door.hurry();
    vi.advanceTimersByTime(7000);
    expect(sockets.map(({ url, sent }) => [url.pathname, sent.length])).toEqual([["/v1/host", 5], ["/v1/back/ABCDE", 0]]);
    door.close();
  });

  it("isn't given up on when there were too many tries, nor tried any sooner", () => {
    const { door, refused, sockets, say } = knock({ by: "opening" });

    say({ say: "in", ...ROOM, you: 0, host: 0 });
    sockets[0]?.dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(1000);
    say({ say: "no", why: "busy" });

    for (let seconds = 0; seconds < 14; seconds++) {
      door.hurry();
      vi.advanceTimersByTime(1000);
    }

    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(2000);
    expect(sockets).toHaveLength(3);
    expect(sockets[2]?.url.searchParams.get("key")).toBe("key");
    expect(refused).not.toHaveBeenCalled();
    door.close();
  });

  it("keeps the way back into a room for later when a page that was loaded again tried too often", () => {
    const { door, refused, entered, sockets, say } = knock({ by: "quick", kind: "coop" }, ROOM);

    say({ say: "no", why: "busy" });
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(16_000);
    expect(sockets.map(({ url }) => url.pathname)).toEqual(["/v1/back/ABCDE", "/v1/back/ABCDE"]);
    say({ say: "in", ...ROOM, you: 1, host: 0 });
    expect(entered).toHaveBeenCalledWith(ROOM, 1, 0, true);
    expect(refused).not.toHaveBeenCalled();
    door.close();

    const anew = knock({ by: "code", code: "ABCDE" });

    anew.say({ say: "no", why: "busy" });
    expect(anew.refused).toHaveBeenCalledWith("busy");
    anew.door.close();
  });

  it("isn't given up on when others took every place in the room of a player who's in it, though they're told", () => {
    const { door, refused, returned, sockets, say } = knock({ by: "code", code: "ABCDE" });

    say({ say: "in", ...ROOM, you: 1, host: 0 });
    sockets[0]?.dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(1000);
    say({ say: "no", why: "full" });
    vi.advanceTimersByTime(16_000);
    expect(sockets.map(({ url }) => url.pathname)).toEqual(["/v1/join/ABCDE", "/v1/back/ABCDE", "/v1/back/ABCDE"]);
    expect(refused.mock.calls).toEqual([["full"]]);
    // Someone left meanwhile.
    say({ say: "in", ...ROOM, you: 1, host: 2 });
    expect(returned.mock.calls).toEqual([[2]]);
    door.close();
  });

  it("tells whether the player's back in the room they had", () => {
    const back = knock({ by: "code", code: "ABCDE" }, ROOM);

    back.say({ say: "in", ...ROOM, you: 1, host: 0 });
    expect(back.entered).toHaveBeenCalledWith(ROOM, 1, 0, true);
    back.door.close();

    const anew = knock({ by: "quick", kind: "coop" }, ROOM);

    anew.say({ say: "no", why: "unknown" });
    anew.say({ say: "in", code: "FGHJK", key: "new", you: 2, host: 0 });
    expect(anew.sockets.map(({ url }) => url.pathname)).toEqual(["/v1/back/ABCDE", "/v1/quick/coop"]);
    expect(anew.entered).toHaveBeenCalledWith({ code: "FGHJK", key: "new" }, 2, 0, false);
    anew.door.close();
  });
});

describe("what players are told of how to reach each other", () => {
  const HOME = "203.0.113.7";
  const way = `candidate:1 1 udp 41885439 198.51.100.4 50000 typ relay raddr ${HOME} rport 61234 generation 0`;

  /**
   * Has a made-up browser find a way to be reached, and offer it.
   *
   * @param strangers Whether it's to a stranger
   * @returns All it said, as text
   */
  async function told(strangers: boolean): Promise<string> {
    const said: unknown[] = [];

    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("RTCPeerConnection", class extends EventTarget {
      readonly localDescription = { toJSON: () => ({ type: "offer", sdp: `v=0\r\na=${way}\r\na=end-of-candidates\r\n` }) };
      createDataChannel = (): EventTarget => new EventTarget();
      setLocalDescription = async (): Promise<void> => {
        this.dispatchEvent(Object.assign(new Event("icecandidate"), { candidate: { toJSON: () => ({ candidate: way, sdpMid: "0", sdpMLineIndex: 0 }) } }));
        this.dispatchEvent(Object.assign(new Event("icecandidate"), { candidate: null }));
      };

      close = (): void => {};
    });

    const link = new RtcLink({ ice: [], strangers, calls: true, signal: data => said.push(data), opened: () => {}, failed: () => {} });

    await vi.waitFor(() => expect(said).toHaveLength(3));
    link.close();

    return JSON.stringify(said);
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("leaves out where a stranger is, but not how the relay reaches them", async () => {
    const said = await told(true);

    expect(said).not.toContain(HOME);
    expect(said.match(/198\.51\.100\.4 50000 typ relay raddr 0\.0\.0\.0 rport 9/g)).toHaveLength(2);
    expect(said).toContain("a=end-of-candidates");
    expect(said).toContain("\"sdpMid\":\"0\"");
  });

  it("is all there is among friends", async () => {
    expect((await told(false)).match(/raddr 203\.0\.113\.7 rport 61234/g)).toHaveLength(2);
  });
});

describe("what a caller's tries are counted by", () => {
  it("is their address, or the network it's in where one has more than anyone could count", () => {
    expect(callerOf("203.0.113.7")).toBe("203.0.113.7");
    expect(callerOf("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
    expect(["2001:db8:1:2::1", "2001:db8:1:2:ffff::"].map(callerOf)).toEqual(["2001:db8:1:2", "2001:db8:1:2"]);
    expect(["2001:db8::9", "2001:db8::7:0:0:9", "::1"].map(callerOf)).toEqual(["2001:db8:0:0", "2001:db8:0:0", "0:0:0:0"]);
    expect(callerOf("")).toBe("");
  });
});

describe("the keys a room keeps", () => {
  it("work for everyone there, however many came and went", () => {
    let keys: Readonly<Record<number, string>> = { 0: "host" };

    for (let peer = 1; peer < 60; peer++) {
      keys = withKey(keys, peer, `key ${peer}`, [0, 7]);
    }

    expect(Object.keys(keys)).toHaveLength(MOST_KEYS);
    expect(keys).toMatchObject({ 0: "host", 7: "key 7", 59: "key 59", 58: "key 58" });
    expect(keys).not.toHaveProperty("8");
  });
});

describe("a session", () => {
  it("has everyone in the room know who's there and what's next", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const guest = playerIn(means, "ABCDE", "lis");
    const other = playerIn(means, "ABCDE", "sam");

    await settle();
    host.session.plan({ mode: "clock", threat: 1, seed: "rot", match: USUAL_MATCH, car: "pickup", off: ["cars", "runner"] });
    guest.session.play({ survivor: "matt", rank: 9, boons: new Set(), stock: FULL_STOCK });
    await settle();

    const members = [{ seat: 0, survivor: "sam", rank: 2 }, { seat: 1, survivor: "matt", rank: 5 }, { seat: 2, survivor: "sam", rank: 2 }].map(member => ({ ...member, peer: member.seat, aboard: false }));
    const room = { code: "ABCDE", strangers: null, host: 0, members, setup: { mode: "clock", threat: 1, seed: "rot", match: USUAL_MATCH, car: "pickup", off: ["cars", "runner"] }, playing: null, startsIn: null, seeking: false };

    // A busy machine may take longer to pass it all on.
    await vi.waitFor(() => {
      expect(host.told.gathering).toEqual({ ...room, hosting: true, here: 0 });
      expect(guest.told.gathering).toEqual({ ...room, hosting: false, here: 1 });
      expect(other.told.gathering).toEqual({ ...room, hosting: false, here: 2 });
    });
  });

  it("starts the same run for everyone, in the seats they have in the room", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const first = playerIn(means, "ABCDE", "lis");

    await settle();

    const second = playerIn(means, "ABCDE", "nia");

    await settle();
    first.session.leave();
    await new Promise(resolve => setTimeout(resolve, 260));
    // A link can lead to any seed, but none gets longer than one that's typed.
    host.session.plan({ mode: "survival", threat: 0, seed: "a town".repeat(1000), match: USUAL_MATCH, car: "pickup", off: [] });
    host.session.start();
    await settle();

    const [ours] = host.told.musters;
    const [theirs] = second.told.musters;

    expect(host.told.gathering?.members.map(({ seat }) => seat)).toEqual([0, 2]);
    expect(first.told.musters).toEqual([]);
    expect(theirs?.seed).toEqual(ours?.seed);
    expect(theirs?.seed.text).toHaveLength(24);
    expect(theirs?.party.here).toBe(2);
    expect(theirs?.party.profiles).toEqual(ours?.party.profiles);
    expect(theirs?.party.profiles.map(profile => profile?.survivor)).toEqual(["sam", undefined, "nia"]);
    // What's next is something else by now, which isn't what's on.
    host.session.plan({ mode: "deathmatch", threat: 0, seed: "", match: USUAL_MATCH, car: "pickup", off: [] });
    await vi.waitFor(() => expect(second.told.gathering).toMatchObject({ playing: "survival", setup: { mode: "deathmatch" } }));

    host.session.rest();
    await settle();
    expect(second.told.gathering?.playing).toBeNull();
  });

  it("starts a match only with someone to play against, and the same one for everyone", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");
    const match = { place: "docks", even: true, pairing: 0 } as const;

    // The bosses were left out of a run before, and a match has none.
    const setup = { mode: "deathmatch", threat: 0, seed: "rot", match, car: "pickup", off: ["perks", "bosses"] } as const;

    await settle();
    host.session.plan(setup);
    host.session.start();
    await settle();
    expect(host.told.musters).toEqual([]);

    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    await vi.waitFor(() => expect(guest.told.gathering?.setup).toEqual(setup));
    host.session.start();
    await settle();

    const [ours] = host.told.musters;
    const [theirs] = guest.told.musters;

    expect(theirs?.off).toEqual(["perks"]);
    expect(ours).toMatchObject({ mode: "deathmatch", off: ["perks"], match: { ...match, players: 2 } });
    expect(theirs).toMatchObject({ mode: "deathmatch", match: { ...match, players: 2 } });
    expect(theirs?.party.profiles).toEqual(ours?.party.profiles);
    // On equal footing, nobody's rank counts.
    expect(ours?.party.profiles.map(profile => profile?.rank)).toEqual([1, 1]);
  });

  it("lets a guest into the run that's on, and gives back their seat to one who comes back", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const first = playerIn(means, "ABCDE", "lis", "lis");

    await vi.waitFor(() => expect(host.told.gathering?.members).toHaveLength(2));
    host.session.start();
    await settle();

    const [ours] = host.told.musters;
    const seated: number[] = [];

    const seats = begin(ours?.party, seated);

    const second = playerIn(means, "ABCDE", "nia");

    await vi.waitFor(() => expect(second.told.gathering).toMatchObject({ here: 2, playing: "survival" }));
    expect(second.told.musters).toEqual([]);
    second.session.join();
    await vi.waitFor(() => expect(second.told.musters).toHaveLength(1));

    const [theirs] = second.told.musters;

    expect(theirs?.party).toMatchObject({ here: 2, late: true });
    expect(theirs?.party.profiles.map(profile => profile?.survivor)).toEqual(["sam", "lis", "nia"]);
    first.session.leave();
    await vi.waitFor(() => expect(host.told.gathering?.members).toHaveLength(2));
    Object.assign(seats[1] ?? {}, { away: true });

    const back = playerIn(means, "ABCDE", "lis", "lis");

    await vi.waitFor(() => expect(back.told.gathering).toMatchObject({ here: 1, playing: "survival" }));
    back.session.join();
    await vi.waitFor(() => expect(back.told.musters[0]?.party.here).toBe(1));
    expect(seated).toEqual([2, 1]);
  });

  it("looks for the host again when a second way to them comes to nothing", async () => {
    const means = serviceOf();

    playerIn(means, null, "sam");
    await settle();

    const { told } = playerIn(means, "ABCDE", "lis");

    await vi.waitFor(() => expect(told.gathering).toMatchObject({ here: 1, host: 0 }));

    const fails: (() => void)[] = [];
    const dial = vi.spyOn(means, "dial").mockImplementation(({ failed }) => {
      fails.push(failed);

      return Object.assign(loopback()[0], { hear: () => {} });
    });

    // Asked for twice while the connection was in trouble, and answered twice.
    means.meet(1);
    dial.mockRestore();
    fails.forEach(fail => fail());
    expect(means.said).toContainEqual([1, { say: "lost", host: 0, waits: false }]);
    expect(told.gathering).toMatchObject({ seeking: true });
    await vi.waitFor(() => expect(told.gathering).toMatchObject({ seeking: false, here: 1, host: 0 }));
    expect(told.parted).toEqual([]);
  });

  it("tells a player why they're not in the room", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const lost = playerIn(means, "22222", "lis");

    await settle();
    host.session.leave();
    await settle();

    expect(lost.told.parted).toEqual(["unknown"]);
    expect(host.told.parted).toEqual([]);
  });

  it("has someone else host when the host leaves, with the room as it was", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const heir = playerIn(means, "ABCDE", "lis");

    await settle();

    const other = playerIn(means, "ABCDE", "nia");

    await settle();
    host.session.plan({ mode: "clock", threat: 1, seed: "rot", match: USUAL_MATCH, car: "pickup", off: ["cars", "runner"] });
    await settle();
    host.session.leave();

    await vi.waitFor(() => {
      expect(heir.told.gathering).toMatchObject({ hosting: true, host: 1, here: 1, setup: { mode: "clock", threat: 1, seed: "rot", off: ["cars", "runner"] } });
      expect(other.told.gathering).toMatchObject({ hosting: false, host: 1, here: 2, setup: { mode: "clock", threat: 1, seed: "rot" } });
      expect(other.told.gathering?.members.map(({ seat, survivor }) => [seat, survivor])).toEqual([[1, "lis"], [2, "nia"]]);
    });

    expect([...heir.told.parted, ...other.told.parted]).toEqual([]);
    heir.session.start();
    await settle();
    expect(other.told.musters).toHaveLength(1);
  });

  it("has a run go on in place, decided by a guest, when its host drops out", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const heir = playerIn(means, "ABCDE", "lis");

    await settle();

    const other = playerIn(means, "ABCDE", "nia");

    await settle();
    host.session.start();
    await settle();
    begin(host.told.musters[0]?.party);

    // Both are in it, and have been for a while.
    for (const { told } of [heir, other]) {
      const party = told.musters[0]?.party ?? {};

      vi.spyOn(party as GuestParty, "ready", "get").mockReturnValue(true);
      begin(party as GuestParty);
    }

    await settle();
    vi.spyOn(host.told.musters[0]?.party as HostParty, "aboard").mockReturnValue(true);
    await vi.waitFor(() => expect(heir.told.gathering?.members.map(({ aboard }) => aboard)).toEqual([true, true, true]), 3000);
    means.vanish(0);
    await vi.waitFor(() => expect(heir.told.carried).toHaveLength(1));

    const [led] = heir.told.carried;

    expect(led).toMatchObject({ follows: false, here: 1 });
    // The other one is back in it as who they were, in the town they have.
    await vi.waitFor(() => expect(other.told.carried).toHaveLength(1));
    expect(other.told.carried[0]).toMatchObject({ follows: true, here: 2 });
    expect([heir, other].map(({ told }) => [told.musters.length, told.ended, told.parted])).toEqual([[1, 0, []], [1, 0, []]]);
    // What the one before knows them by is no use with the next.
    expect([...new Set(other.told.knownBy)]).toEqual(["ABCDE/0", "ABCDE/1"]);
  });

  it("goes on with a run its host left for good when others took the room over from whoever plays it by themselves now", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const heir = playerIn(means, "ABCDE", "lis");

    await settle();
    host.session.start();
    await settle();
    begin(host.told.musters[0]?.party);

    const party = heir.told.musters[0]?.party as GuestParty;

    vi.spyOn(party, "ready", "get").mockReturnValue(true);
    begin(party);
    vi.spyOn(host.told.musters[0]?.party as HostParty, "aboard").mockReturnValue(true);
    await vi.waitFor(() => expect(heir.told.gathering?.members.map(({ aboard }) => aboard)).toEqual([true, true]), 3000);
    host.session.leave();
    await vi.waitFor(() => expect(heir.told.carried).toHaveLength(1));
    means.ears.get(1)?.returned(7);
    expect(heir.told).toMatchObject({ ended: 0, gathering: { hosting: true, playing: "survival" } });
    heir.session.leave();
  });

  it("still knows someone who dropped out and is back in the room, but not in the run, as its host goes", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const heir = playerIn(means, "ABCDE", "lis");

    await settle();
    playerIn(means, "ABCDE", "nia", "nia");
    await settle();
    host.session.start();
    await settle();
    begin(host.told.musters[0]?.party);

    const aboard = vi.spyOn(host.told.musters[0]?.party as HostParty, "aboard").mockReturnValue(true);
    const party = heir.told.musters[0]?.party as GuestParty;
    const recognize = vi.spyOn(HostParty.prototype, "recognize");

    vi.spyOn(party, "ready", "get").mockReturnValue(true);
    begin(party);
    await vi.waitFor(() => expect(heir.told.gathering?.members.map(member => member.aboard)).toEqual([true, true, true]), 3000);
    aboard.mockImplementation(seat => seat !== 2);
    await vi.waitFor(() => expect(heir.told.gathering?.members.map(member => member.aboard)).toEqual([true, true, false]), 3000);
    means.vanish(0);
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledWith(2, "nia to ABCDE/1"), 3000);
    recognize.mockRestore();
  });

  it("knows someone who dropped out before whoever hosts by now ever came along", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();
    playerIn(means, "ABCDE", "nia", "nia");
    await settle();
    host.session.start();
    await settle();
    begin(host.told.musters[0]?.party);

    const aboard = vi.spyOn(host.told.musters[0]?.party as HostParty, "aboard").mockReturnValue(true);

    // They're on the run for a moment, and then aren't.
    await vi.waitFor(() => expect(host.told.gathering?.members.map(member => member.aboard)).toEqual([true, true]), 3000);
    aboard.mockImplementation(seat => seat !== 1);
    await vi.waitFor(() => expect(host.told.gathering?.members.map(member => member.aboard)).toEqual([true, false]), 3000);

    const heir = playerIn(means, "ABCDE", "lis");

    await vi.waitFor(() => expect(heir.told.gathering?.members).toHaveLength(3), 3000);
    heir.session.join();
    await vi.waitFor(() => expect(heir.told.musters).toHaveLength(1), 3000);

    const party = heir.told.musters[0]?.party as GuestParty;
    const recognize = vi.spyOn(HostParty.prototype, "recognize");

    vi.spyOn(party, "ready", "get").mockReturnValue(true);
    begin(party);
    means.vanish(0);
    await vi.waitFor(() => expect(recognize).toHaveBeenCalledWith(1, "nia to ABCDE/2"), 3000);
    recognize.mockRestore();
  });

  it("doesn't wait for someone who drops out before they're back in a run that was taken over", async () => {
    const means = serviceOf();
    const { session, told } = playerIn(means, null, "sam");

    await settle();

    const heir = playerIn(means, "ABCDE", "lis");

    await settle();
    playerIn(means, "ABCDE", "nia");
    await settle();
    session.start();
    await settle();
    begin(told.musters[0]?.party);
    vi.spyOn(told.musters[0]?.party as HostParty, "aboard").mockReturnValue(true);

    const party = heir.told.musters[0]?.party as GuestParty;

    vi.spyOn(party, "ready", "get").mockReturnValue(true);
    begin(party);
    await vi.waitFor(() => expect(heir.told.gathering?.members.map(({ aboard }) => aboard)).toEqual([true, true, true]), 3000);

    // Both go before either could connect to the one who's left.
    const dial = vi.spyOn(means, "dial").mockImplementation(() => Object.assign(loopback()[0], { hear: () => {} }));

    means.vanish(0);
    await vi.waitFor(() => expect(heir.told.carried).toHaveLength(1));
    expect(heir.told.carried[0]?.held).toBe("gathering");
    means.vanish(2);
    expect(heir.told.carried[0]?.held).toBeNull();
    dial.mockRestore();
  });

  it("has someone who lost the line while the run loads on the host's device wait for it, not be told it's over", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const guest = playerIn(means, "ABCDE", "lis", "lis");

    await settle();
    host.session.start();
    await settle();
    expect(guest.told.musters).toHaveLength(1);
    // Theirs stands already, and the host's doesn't.
    begin(guest.told.musters[0]?.party);
    means.vanish(1);
    means.meet(1);

    const back = playerIn(means, "ABCDE", "lis", "lis");

    await vi.waitFor(() => expect(back.told.gathering).toMatchObject({ here: 1, playing: "survival" }));
    back.session.join();
    await settle();
    expect(back.told.musters).toEqual([]);
    begin(host.told.musters[0]?.party);
    await vi.waitFor(() => expect(back.told.musters[0]?.party.here).toBe(1));
  });

  it("waits for a friend who hosts but isn't there right now, and goes on without them only after a while", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const said: TToRoom[] = [];
    let ears: TRoomEars | undefined;
    const { session, told } = playerIn({
      knock: (_base, _version, _way, _key, theirs) => {
        ears = theirs;

        return { say: message => said.push(message) > 0, hurry: () => {}, close: () => {} };
      },
      dial: () => {
        throw new Error("There's no one to connect to");
      },
    }, "ABCDE", "lis");

    ears?.entered({ code: "ABCDE", key: "1" }, 1, 0, false);

    for (let waited = 0; waited < 56; waited += 4) {
      await vi.advanceTimersByTimeAsync(4000);
      ears?.away();
    }

    expect(said.length).toBeGreaterThan(10);
    expect(said.every(message => message.say === "lost" && message.waits)).toBe(true);
    expect(told).toMatchObject({ gathering: null, parted: [] });
    expect(told.waited).toBeGreaterThan(10);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(said.at(-1)).toEqual({ say: "lost", host: 0, waits: false });
    ears?.moved(1, false);
    expect(told.gathering).toMatchObject({ hosting: true, playing: null });
    session.leave();
    vi.useRealTimers();
  });

  it.each([
    ["before they came in", 0],
    ["a while after", 24],
  ])("waits no longer and no shorter for an absent host whose friend's page stood still %s", async (_when, before) => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });

    const start = Date.now();
    let stood = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => Date.now() - start + stood);
    const said: TToRoom[] = [];
    let ears: TRoomEars | undefined;
    const { session, told } = playerIn({
      knock: (_base, _version, _way, _key, theirs) => {
        ears = theirs;

        return { say: message => said.push(message) > 0, hurry: () => {}, close: () => {} };
      },
      dial: () => {
        throw new Error("There's no one to connect to");
      },
    }, "ABCDE", "lis");
    const waitFor = async (seconds: number): Promise<void> => {
      for (let waited = 0; waited < seconds; waited += 4) {
        await vi.advanceTimersByTimeAsync(4000);
        ears?.away();
      }
    };

    if (before > 0) {
      ears?.entered({ code: "ABCDE", key: "1" }, 1, 0, false);
      await waitFor(before);
      stood = 600_000;
    }
    else {
      stood = 600_000;
      ears?.entered({ code: "ABCDE", key: "1" }, 1, 0, false);
    }

    await waitFor(52 - before);
    expect(said.at(-1)).toEqual({ say: "lost", host: 0, waits: true });
    await waitFor(16);
    expect(said.at(-1)).toEqual({ say: "lost", host: 0, waits: false });
    expect(told.parted).toEqual([]);
    session.leave();
    clock.mockRestore();
    vi.useRealTimers();
  });

  it("goes on with a run someone was on by themselves when others took the room over meanwhile", async () => {
    const means = serviceOf();
    const { session, told } = playerIn(means, null, "sam");

    await settle();
    session.start();
    await settle();
    begin(told.musters[0]?.party);
    means.ears.get(0)?.returned(7);
    await new Promise(resolve => setTimeout(resolve, 1200));
    expect(told).toMatchObject({ ended: 0, parted: [], gathering: { hosting: true, playing: "survival" } });
    // The room's someone else's by the time it's over.
    session.rest();
    await vi.waitFor(() => expect(told.parted).toEqual(["closed"]), 3000);
  });

  it("goes on with a run everyone else left, but not with one someone else still has, or is only just loading", async () => {
    const means = serviceOf();
    const { session, told } = playerIn(means, null, "sam");

    await settle();

    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    session.start();
    await settle();
    begin(told.musters[0]?.party);
    guest.session.leave();
    await vi.waitFor(() => expect(told.gathering?.members).toHaveLength(1));
    means.ears.get(0)?.returned(7);
    expect(told.gathering).toMatchObject({ hosting: true, playing: "survival" });
    session.leave();

    const others = serviceOf();
    const host = playerIn(others, null, "sam");

    await settle();
    playerIn(others, "ABCDE", "lis");
    await settle();
    host.session.start();
    await settle();
    // The guest's town isn't built yet.
    begin(host.told.musters[0]?.party);
    others.ears.get(0)?.returned(1);
    expect(host.told.gathering).toMatchObject({ hosting: false });
    host.session.leave();
  });

  it("has a host who comes back to a room someone else hosts by now be a guest in it", async () => {
    const means = serviceOf();
    const { session, told } = playerIn(means, null, "sam");

    await settle();
    means.ears.get(0)?.returned(7);
    expect(told.gathering).toMatchObject({ hosting: false, seeking: true });
    // No one introduces them to someone who's been there for a while.
    expect(means.said).toEqual([[0, { say: "met" }], [0, { say: "lost", host: 7, waits: false }]]);
    session.leave();
  });

  it("tells the service who leaves for good and whose page only closed", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const [slips, leaves] = [playerIn(means, "ABCDE", "lis"), playerIn(means, "ABCDE", "rook")];

    await settle();
    slips.session.leave(true);
    leaves.session.leave();
    host.session.leave(true);
    expect(means.said).toEqual([
      // Whoever the host let in knows the room by then.
      [1, { say: "met" }],
      [2, { say: "met" }],
      [2, { say: "leave", to: null, slips: false }],
      [0, { say: "leave", to: 1, slips: true }],
    ]);
  });

  it("tells whoever hosts next of a run they weren't in that it's over", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    host.session.start();
    await settle();
    // They were still loading as the host dropped out.
    means.vanish(0);
    await vi.waitFor(() => expect(guest.told.ended).toBe(1));
    expect(guest.told.gathering).toMatchObject({ hosting: true, playing: null });
    expect(guest.told.carried).toEqual([]);
  });

  it("starts by itself among strangers, a while after there are two of them", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const means = serviceOf();
    const first = playerIn(means, "versus", "sam");

    await vi.advanceTimersByTimeAsync(5000);
    expect(first.told.gathering).toMatchObject({ code: null, strangers: "versus", startsIn: null, playing: null });

    const second = playerIn(means, "versus", "lis");

    await vi.advanceTimersByTimeAsync(2000);
    expect(first.told.gathering?.startsIn).toBeGreaterThan(5);
    expect(second.told.gathering).toMatchObject({ strangers: "versus", hosting: false });
    expect(second.told.gathering?.startsIn).toBeGreaterThan(5);
    // Nobody settles what they play.
    first.session.plan({ mode: "clock", threat: 3, seed: "mine", match: USUAL_MATCH, car: "pickup", off: [] });
    await vi.advanceTimersByTimeAsync(20_000);
    expect([first, second].map(({ told }) => told.musters.map(({ mode, match }) => [mode, match.even, match.players]))).toEqual([[["deathmatch", true, 2]], [["deathmatch", true, 2]]]);
    first.session.leave();
    second.session.leave();
    vi.useRealTimers();
  });

  it("has a stranger come into a run that started without them, however long it takes to", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const means = serviceOf();
    const { session, told } = playerIn(means, "coop", "sam");

    await vi.advanceTimersByTimeAsync(100);
    playerIn(means, "coop", "nia");

    for (let second = 0; second < 90 && told.musters.length === 0; second++) {
      await vi.advanceTimersByTimeAsync(1000);
    }

    const [ours] = told.musters;
    const party = ours?.party as HostParty;

    begin(party);

    const admit = vi.spyOn(party, "admit").mockResolvedValue(null);
    const late = playerIn(means, "coop", "lis");

    await vi.advanceTimersByTimeAsync(20_000);
    expect(admit.mock.calls.length).toBeGreaterThan(2);
    expect(late.told.musters).toEqual([]);
    admit.mockRestore();
    await vi.advanceTimersByTimeAsync(6000);
    expect(late.told.musters).toHaveLength(1);
    session.leave();
    late.session.leave();
    vi.useRealTimers();
  });

  it("tells a player waiting by themselves that no one can come in anymore, and leaves those who play alone", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await vi.advanceTimersByTimeAsync(100);

    const guest = playerIn(means, "ABCDE", "lis");

    await vi.advanceTimersByTimeAsync(100);
    means.ears.get(0)?.refused("unknown");
    await vi.advanceTimersByTimeAsync(5000);
    expect(host.told.parted).toEqual([]);
    guest.session.leave();
    await vi.advanceTimersByTimeAsync(2000);
    expect(host.told.parted).toEqual(["closed"]);
    vi.useRealTimers();
  });

  it("goes on looking for a way back while every place in the room is taken for now", async () => {
    const means = serviceOf();

    playerIn(means, null, "sam");
    await settle();

    const guest = playerIn(means, "ABCDE", "lis");

    await vi.waitFor(() => expect(guest.told.gathering?.members).toHaveLength(2));
    means.ears.get(1)?.refused("full");
    means.vanish(0);
    await vi.waitFor(() => expect(guest.told.gathering).toMatchObject({ hosting: true }), 3000);
    expect(guest.told.parted).toEqual([]);
    guest.session.leave();
  });

  it("lets no more strangers in late in a run, and lets them in again after it, whoever hosts by then", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const means = serviceOf();
    const shuts = (): unknown[] => means.said.flatMap(([peer, message]) => (message.say === "shut" ? [[peer, message.shut]] : []));
    const { told } = playerIn(means, "coop", "sam");

    await vi.advanceTimersByTimeAsync(100);
    playerIn(means, "coop", "nia");

    for (let second = 0; second < 90 && told.musters.length === 0; second++) {
      await vi.advanceTimersByTimeAsync(1000);
    }

    begin(told.musters[0]?.party);
    vi.spyOn(told.musters[0]?.party as HostParty, "stood", "get").mockReturnValue(0);
    means.said.length = 0;
    means.vanish(1);
    await vi.advanceTimersByTimeAsync(200_000);

    // Someone comes in late, so the run began later for them.
    const heir = playerIn(means, "coop", "lis");

    await vi.advanceTimersByTimeAsync(10_000);

    const party = heir.told.musters[0]?.party as GuestParty;

    vi.spyOn(party, "ready", "get").mockReturnValue(true);
    begin(party);
    expect(shuts()).toEqual([]);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(shuts()).toEqual([[0, true]]);
    means.vanish(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(heir.told.carried).toHaveLength(1);
    // It stays shut for as long as the run is on.
    expect(shuts()).toEqual([[0, true]]);
    heir.session.rest();
    await vi.advanceTimersByTimeAsync(2000);
    expect(shuts()).toEqual([[0, true], [2, false]]);
    heir.session.leave();
    vi.useRealTimers();
  });

  it("hands hosting on when no one's at the host's device for long", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });

    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await vi.advanceTimersByTimeAsync(100);

    const guest = playerIn(means, "ABCDE", "lis");

    await vi.advanceTimersByTimeAsync(2000);
    host.session.hide(true);
    // Friends in a room wait for each other.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(host.told.gathering?.hosting).toBe(true);
    host.session.start();
    await vi.advanceTimersByTimeAsync(100);

    const party = host.told.musters[0]?.party as HostParty;

    begin(party);
    vi.spyOn(party, "aboard").mockReturnValue(true);
    vi.spyOn(party, "silence").mockReturnValue(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(guest.told.gathering?.hosting).toBe(true);
    expect(host.told.gathering?.hosting).toBe(false);
    host.session.leave();
    guest.session.leave();
    vi.useRealTimers();
  });

  it("never seats someone who plays as no one there is", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const fake = playerIn(means, "ABCDE", "constructor" as "sam");

    await settle();
    expect(host.told.gathering?.members).toHaveLength(1);
    expect(fake.told).toMatchObject({ gathering: null, musters: [] });
    fake.session.leave();
    warn.mockRestore();
  });

  it("shows nothing a host has to say for themselves", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    expect(guest.told.gathering?.members).toHaveLength(2);
    host.session.play({ survivor: "sam", rank: "free points at example.com" as unknown as number, boons: new Set(), stock: FULL_STOCK });
    await vi.waitFor(() => expect(guest.told.gathering?.members.map(({ survivor }) => survivor)).toEqual(["lis"]));
    host.session.leave();
    guest.session.leave();
  });

  it("leaves a host of strangers nothing to settle but which way they play", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const means = serviceOf();
    // Someone who made a game of their own, in which it's a room like any other.
    const host = playerIn(means, null, "sam");

    await settle();
    host.session.plan({ mode: "infested", threat: 3, seed: "buy my things", match: { place: "park", even: false, pairing: 1 }, car: "pickup", off: ["guns"] });

    const guest = playerIn(means, "versus", "lis");

    await vi.waitFor(() => expect(guest.told.gathering?.setup).toEqual({ mode: "infested", threat: 0, seed: "", match: { ...USUAL_MATCH, pairing: 1 }, car: "pickup", off: [] }));
    host.session.start();
    await settle();
    expect(guest.told.musters).toHaveLength(0);
    host.session.leave();
    guest.session.leave();
    warn.mockRestore();
  });

  it("passes on nothing a guest brings that there's no such thing as", () => {
    const { stock } = readProfile({ survivor: "sam", rank: 1, boons: [], locked: ["gun:shotgun", "wall:wood", "Buy my things"], fresh: ["gun:smg", "gun:none"] });

    expect(stock).toEqual({ locked: new Set(["gun:shotgun", "wall:wood"]), fresh: ["gun:smg"] });

    // All there is to do without, in a run or a match, gets across.
    for (const { locked } of [BARE_STOCK, matchStock(BARE_STOCK)]) {
      expect(readStock({ locked: [...locked], fresh: [] }).locked).toEqual(locked);
    }
  });
});
