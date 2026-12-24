import type { TRoomEars } from "../src/net/rooms";
import type { TGathering, TMeans, TParting, TSessionNeeds } from "../src/net/session";
import type { TMuster, TStage } from "../src/systems/company";
import type { TProfile } from "../src/systems/seat";

import { describe, expect, it, vi } from "vitest";
import { USUAL_MATCH } from "../src/content/versus";
import { FULL_STOCK } from "../src/core/armory";
import { seededRandom } from "../src/core/random";
import { loopback } from "../src/net/link";
import { CODE_LENGTH, LONGEST_MESSAGE, makeCode, readCode, readFromRoom, readToRoom } from "../src/net/rooms-protocol";

import { Session } from "../src/net/session";



/**
 * A made-up service with one room, whose players are connected without a network.
 *
 * @returns How a session gets to the others by it
 */
function serviceOf(): TMeans {
  const ears = new Map<number, TRoomEars>();
  const links = new Map<number, ReturnType<typeof loopback>>();
  const opened: (() => void)[] = [];
  let next = 0;
  let meeting = 0;

  return {
    knock: (_base, _version, code, theirs) => {
      const you = next;

      next += 1;
      ears.set(you, theirs);
      queueMicrotask(() => {
        if (code !== null && code !== "ABCDE") {
          theirs.refused("unknown");

          return;
        }

        theirs.entered(code === null ? "ABCDE" : null, you, 0);

        if (you > 0) {
          links.set(you, loopback());
          meeting = you;
          ears.get(0)?.meet(you, [], false);
          theirs.meet(0, [], false);
          opened.splice(0).forEach(act => act());
        }
      });

      return { say: () => {}, close: () => ears.delete(you) };
    },
    dial: ({ calls, opened: act }) => {
      const pair = links.get(meeting);

      opened.push(act);

      return Object.assign(pair?.[calls ? 1 : 0] ?? loopback()[0], { hear: () => {} });
    },
  };
}

/**
 * A player who goes into a room.
 *
 * @param means How they get there
 * @param code The room's code, or `null` to open one
 * @param survivor Who they play as
 * @param who What tells them from anyone else
 * @returns Their session, and what they're told of it
 */
function playerIn(means: TMeans, code: string | null, survivor: TProfile["survivor"], who = `${Math.random()}`) {
  const told: { gathering: TGathering | null; musters: TMuster[]; parted: TParting[] } = { gathering: null, musters: [], parted: [] };
  const needs: TSessionNeeds = {
    base: "ws://nowhere",
    version: "1",
    who,
    profile: { survivor, rank: 2, boons: new Set(), stock: FULL_STOCK },
    setup: { mode: "survival", threat: 0, seed: "", match: USUAL_MATCH },
    changed: gathering => (told.gathering = gathering),
    start: muster => told.musters.push(muster),
    parted: why => told.parted.push(why),
  };

  return { session: new Session(code, needs, means), told };
}

/**
 * Lets everything that's on its way arrive.
 *
 * @returns When it has
 */
async function settle(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 30));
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
    expect(readToRoom("{\"say\":\"signal\",\"to\":\"all\"}")).toBeNull();
    expect(readToRoom("null")).toBeNull();
    expect(readToRoom("{")).toBeNull();
    expect(readToRoom(JSON.stringify({ say: "signal", to: 1, data: "x".repeat(LONGEST_MESSAGE) }))).toBeNull();
    expect(readFromRoom("{\"say\":\"no\",\"why\":\"full\"}")).toEqual({ say: "no", why: "full" });
    expect(readFromRoom("{\"say\":\"boo\"}")).toBeNull();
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
    host.session.plan({ mode: "clock", threat: 1, seed: "rot", match: USUAL_MATCH });
    guest.session.play({ survivor: "matt", rank: 9, boons: new Set(), stock: FULL_STOCK });
    await settle();

    const members = [{ seat: 0, survivor: "sam", rank: 2 }, { seat: 1, survivor: "matt", rank: 5 }, { seat: 2, survivor: "sam", rank: 2 }];

    // A busy machine may take longer to pass it all on.
    await vi.waitFor(() => {
      expect(host.told.gathering).toEqual({ code: "ABCDE", hosting: true, here: 0, members, setup: { mode: "clock", threat: 1, seed: "rot", match: USUAL_MATCH }, playing: false });
      expect(guest.told.gathering).toEqual({ ...host.told.gathering, hosting: false, here: 1 });
      expect(other.told.gathering).toEqual({ ...host.told.gathering, hosting: false, here: 2 });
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
    host.session.start();
    await settle();

    const [ours] = host.told.musters;
    const [theirs] = second.told.musters;

    expect(host.told.gathering?.members.map(({ seat }) => seat)).toEqual([0, 2]);
    expect(first.told.musters).toEqual([]);
    expect(theirs?.seed).toEqual(ours?.seed);
    expect(theirs?.party.here).toBe(2);
    expect(theirs?.party.profiles).toEqual(ours?.party.profiles);
    expect(theirs?.party.profiles.map(profile => profile?.survivor)).toEqual(["sam", undefined, "nia"]);
    expect(second.told.gathering?.playing).toBe(true);

    host.session.rest();
    await settle();
    expect(second.told.gathering?.playing).toBe(false);
  });

  it("starts a match only with someone to play against, and the same one for everyone", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");
    const match = { place: "docks", even: true, pairing: 0 } as const;

    await settle();
    host.session.plan({ mode: "deathmatch", threat: 0, seed: "rot", match });
    host.session.start();
    await settle();
    expect(host.told.musters).toEqual([]);

    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    await vi.waitFor(() => expect(guest.told.gathering?.setup).toEqual({ mode: "deathmatch", threat: 0, seed: "rot", match }));
    host.session.start();
    await settle();

    const [ours] = host.told.musters;
    const [theirs] = guest.told.musters;

    expect(ours).toMatchObject({ mode: "deathmatch", match: { ...match, players: 2 } });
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

    ours?.party.begin({ turn: { lags: [] }, seats: [{ away: false }, { away: false }], ledger: { shared: new Map(), own: new Map() }, admit: async (seat: number) => seated.push(seat) > 0 } as unknown as TStage);

    const second = playerIn(means, "ABCDE", "nia");

    await vi.waitFor(() => expect(second.told.gathering).toMatchObject({ here: 2, playing: true }));
    expect(second.told.musters).toEqual([]);
    second.session.join();
    await vi.waitFor(() => expect(second.told.musters).toHaveLength(1));

    const [theirs] = second.told.musters;

    expect(theirs?.party).toMatchObject({ here: 2, late: true });
    expect(theirs?.party.profiles.map(profile => profile?.survivor)).toEqual(["sam", "lis", "nia"]);
    first.session.leave();
    await vi.waitFor(() => expect(host.told.gathering?.members).toHaveLength(2));

    const back = playerIn(means, "ABCDE", "lis", "lis");

    await vi.waitFor(() => expect(back.told.gathering).toMatchObject({ here: 1, playing: true }));
    back.session.join();
    await vi.waitFor(() => expect(back.told.musters[0]?.party.here).toBe(1));
    expect(seated).toEqual([2, 1]);
  });

  it("tells a player why they're not in the room", async () => {
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const lost = playerIn(means, "22222", "lis");
    const guest = playerIn(means, "ABCDE", "lis");

    await settle();
    host.session.leave();
    await settle();

    expect(lost.told.parted).toEqual(["unknown"]);
    expect(guest.told.parted).toEqual(["over"]);
    expect(host.told.parted).toEqual([]);
  });

  it("never seats someone who plays as no one there is", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const means = serviceOf();
    const host = playerIn(means, null, "sam");

    await settle();

    const fake = playerIn(means, "ABCDE", "constructor" as "sam");

    await settle();
    expect(host.told.gathering?.members).toHaveLength(1);
    expect(fake.told.parted).toEqual(["lost"]);
    warn.mockRestore();
  });
});
