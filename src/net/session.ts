import type { TArmoryKey } from "../content/armory";
import type { TBoonId } from "../content/milestones";
import type { TModeId } from "../content/modes";
import type { TSurvivorId } from "../content/survivors";
import type { TMuster } from "../systems/company";
import type { TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TLink } from "./link";
import type { TRoomEars } from "./rooms";
import type { TRefusal, TToRoom } from "./rooms-protocol";
import type { TRtcNeeds } from "./rtc";

import { BOONS } from "../content/milestones";
import { MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { MASTERY } from "../core/mastery";
import { randomSeed, seedOf, TYPED_SEED_LENGTH } from "../core/seed";
import { Writer } from "./bytes";
import { GuestParty } from "./guest";
import { HostParty } from "./host";
import { Line, TALKS } from "./line";
import { RoomDoor } from "./rooms";
import { ROOM_SEATS } from "./rooms-protocol";
import { RtcLink } from "./rtc";
import { gameTongue } from "./tongue";
import { readValue, writeValue } from "./values";



/**
 * The most one message may come to, in bytes: a guest's, and the host's, who tells of the whole town. And how
 * long someone who connected may take to say who they are, in milliseconds.
 */
const RULES = { fromGuest: 0x40000, fromHost: 0x400000, greeting: 10_000 } as const;

/**
 * What the next run is to be, as its host has it.
 */
export interface TSetup {
  readonly mode: TModeId;
  /** The tier of threat, 0 for none */
  readonly threat: number;
  /** The seed of the town, or nothing for a new one every run */
  readonly seed: string;
}

/**
 * One of the players in a room.
 */
export interface TMember {
  readonly seat: number;
  readonly survivor: TSurvivorId;
  readonly rank: number;
}

/**
 * Who's in a room, and what they're about to play.
 */
export interface TGathering {
  /** The room's code, to come in with, or `null` until it has one */
  readonly code: string | null;
  /** Whether it's this player's room */
  readonly hosting: boolean;
  /** This player's seat */
  readonly here: number;
  readonly members: readonly TMember[];
  readonly setup: TSetup;
  /** Whether a run is on */
  readonly playing: boolean;
}

/**
 * Why a player isn't in a room anymore, or never got in: the service turned them away or can't be reached,
 * they can't get through to the host, the host left, or the connection to them was lost.
 */
export type TParting = TRefusal | "unreachable" | "blocked" | "over" | "lost";

/**
 * What a session is set up with, and tells of.
 */
export interface TSessionNeeds {
  /** Where the service is */
  readonly base: string;
  /** The version of the game */
  readonly version: string;
  /** What the player brings */
  readonly profile: TProfile;
  readonly setup: TSetup;
  /** Something about the room changed */
  readonly changed: (gathering: TGathering) => void;
  /** A run starts */
  readonly start: (muster: TMuster) => void;
  /** They're not in the room anymore */
  readonly parted: (why: TParting) => void;
}

/**
 * How a session gets to the others, which tests do without a network.
 */
export interface TMeans {
  readonly knock: (base: string, version: string, code: string | null, ears: TRoomEars) => { readonly say: (message: TToRoom) => void; readonly close: () => void };
  readonly dial: (needs: TRtcNeeds) => TLink & { readonly hear: (data: unknown) => void };
}

/**
 * The real way there.
 */
const REAL: TMeans = {
  knock: (base, version, code, ears) => new RoomDoor(base, version, code, ears),
  dial: needs => new RtcLink(needs),
};

/**
 * A profile as it crosses.
 */
interface TSentProfile {
  readonly survivor: string;
  readonly rank: number;
  readonly boons: readonly string[];
  readonly locked: readonly string[];
  readonly fresh: readonly string[];
}

/**
 * What the host and the guests say to each other outside of a run.
 */
type TSaid
  /** Who a guest plays as, and what they bring */
  = | { readonly say: "hello"; readonly profile: TSentProfile }
    /** What the room is like, and which seat is the guest's */
    | { readonly say: "room"; readonly here: number; readonly members: readonly TMember[]; readonly setup: TSetup; readonly playing: boolean }
    /** A run starts */
    | { readonly say: "start"; readonly run: number; readonly here: number; readonly seed: string; readonly setup: TSetup; readonly profiles: readonly TSentProfile[] }
    /** The host closes the room */
    | { readonly say: "bye" };

/**
 * Readies a profile to cross.
 *
 * @param profile The profile
 * @returns It, in plain lists
 */
function sentProfile(profile: TProfile): TSentProfile {
  const { survivor, rank, boons, stock: { locked, fresh } } = profile;

  return { survivor, rank, boons: [...boons], locked: [...locked], fresh };
}

/**
 * Reads the names in a list that came from another player.
 *
 * @param list The list
 * @returns The names
 * @throws {RangeError} For anything else
 */
function namesIn(list: unknown): readonly string[] {
  if (!Array.isArray(list) || list.length > 0x400 || !list.every(name => typeof name === "string")) {
    throw new RangeError("Someone brings what makes no sense");
  }

  return list;
}

/**
 * Reads what another player says they bring.
 *
 * @param sent What they say
 * @returns The profile, with nothing in it that the game doesn't know
 * @throws {RangeError} For nonsense
 */
function readProfile(sent: TSentProfile): TProfile {
  const { survivor, rank, boons, locked, fresh } = sent;

  if (!Object.hasOwn(SURVIVORS, survivor) || !Number.isInteger(rank)) {
    throw new RangeError("Someone plays as no one there is");
  }

  return {
    survivor: survivor as TSurvivorId,
    rank: Math.min(MASTERY.length, Math.max(1, rank)),
    boons: new Set(namesIn(boons).filter((boon): boon is TBoonId => Object.hasOwn(BOONS, boon))),
    stock: { locked: new Set(namesIn(locked)), fresh: namesIn(fresh) as readonly TArmoryKey[] },
  };
}

/**
 * Reads what the host has the next run be.
 *
 * @param setup What they say
 * @returns It
 * @throws {RangeError} For nonsense
 */
function readSetup(setup: TSetup): TSetup {
  const { mode, threat, seed } = setup;

  if (!Object.hasOwn(MODES, mode) || !Number.isInteger(threat) || typeof seed !== "string") {
    throw new RangeError("The host plays nothing there is");
  }

  return { mode, threat: Math.max(0, threat), seed: seed.slice(0, TYPED_SEED_LENGTH) };
}

/**
 * Someone the host is connected to, or is about to be.
 */
interface TGuest {
  readonly peer: number;
  /** The way to them, being made or there */
  link: ReturnType<TMeans["dial"]> | null;
  /** The connection, once there is one */
  line: Line | null;
  /** Their seat, once they said who they are */
  seat: number | null;
  profile: TProfile | null;
}

/**
 * A room this player is in, with everyone else in it: who they are, what's played next, and getting everyone
 * into the run at once. The service lets them find each other, and from then on they talk straight to the host.
 */
export class Session {
  readonly #needs: TSessionNeeds;
  readonly #means: TMeans;
  readonly #tongue = gameTongue();
  readonly #door: ReturnType<TMeans["knock"]>;
  readonly #hosting: boolean;
  readonly #guests = new Map<number, TGuest>();
  #host: TGuest | null = null;
  #profile: TProfile;
  #setup: TSetup;
  #code: string | null;
  #here = 0;
  #members: readonly TMember[] = [];
  #playing = false;
  #run = 0;
  #parted = false;

  /**
   * Opens a room, or goes into someone's.
   *
   * @param code The code of the room to go into, or `null` to open one
   * @param needs What it's set up with, and tells of
   * @param means How it gets to the others
   */
  constructor(code: string | null, needs: TSessionNeeds, means: TMeans = REAL) {
    this.#needs = needs;
    this.#means = means;
    this.#hosting = code === null;
    this.#code = code;
    this.#profile = needs.profile;
    this.#setup = needs.setup;
    // Two builds of the same version may still not know the same words.
    this.#door = means.knock(needs.base, `${needs.version}-${seedOf(this.#tongue.words.join(" "))?.value.toString(36)}`, code, {
      entered: (opened) => {
        this.#code = opened ?? this.#code;
        this.#gather();
      },
      meet: (peer, ice, strangers) => this.#meet(peer, { ice, strangers }),
      left: peer => this.#gone(peer),
      signal: (from, data) => (this.#hosting ? this.#guests.get(from) : this.#host)?.link?.hear(data),
      refused: (why) => {
        // A host whose room opened goes on with whoever's in it: only no one new gets in.
        if (!this.#hosting || this.#code === null) {
          this.#part(why);
        }
      },
    });
  }

  /**
   * Who's in the room, and what they're about to play.
   *
   * @returns All of it
   */
  get gathering(): TGathering {
    const { survivor, rank } = this.#profile;
    const members = this.#hosting
      ? [{ seat: 0, survivor, rank }, ...this.#seated.map(({ seat, profile }) => ({ seat, survivor: profile.survivor, rank: profile.rank }))]
      : this.#members;

    return { code: this.#code, hosting: this.#hosting, here: this.#here, members, setup: this.#setup, playing: this.#playing };
  }

  /**
   * The guests who said who they are, by seat.
   *
   * @returns Them
   */
  get #seated(): readonly { readonly seat: number; readonly profile: TProfile; readonly line: Line }[] {
    return [...this.#guests.values()]
      .flatMap(({ seat, profile, line }) => (seat !== null && profile && line?.open ? [{ seat, profile, line }] : []))
      .toSorted((a, b) => a.seat - b.seat);
  }

  /**
   * Lets it be known that something about the room changed: here, and by the host to every guest.
   */
  #gather(): void {
    const { gathering } = this;

    if (this.#parted) {
      return;
    }

    if (this.#hosting) {
      const { members, setup, playing } = gathering;

      this.#seated.forEach(({ seat, line }) => this.#say(line, { say: "room", here: seat, members, setup, playing }));
    }

    this.#needs.changed(gathering);
  }

  /**
   * Connects to someone the service introduces.
   *
   * @param peer Their number in the room
   * @param how What helps the two connect, and whether they're strangers
   */
  #meet(peer: number, how: Pick<TRtcNeeds, "ice" | "strangers">): void {
    const other: TGuest = { peer, link: null, line: null, seat: null, profile: null };

    if (this.#hosting) {
      this.#guests.set(peer, other);
    }
    else {
      this.#host = other;
    }

    other.link = this.#means.dial({
      ...how,
      calls: !this.#hosting,
      signal: data => this.#door.say({ say: "signal", to: peer, data }),
      opened: () => this.#connected(other),
      failed: () => this.#failed(other),
    });
  }

  /**
   * Starts talking to someone now that there's a connection.
   *
   * @param other Who
   */
  #connected(other: TGuest): void {
    if (!other.link) {
      return;
    }

    const line = new Line(other.link, this.#hosting ? RULES.fromGuest : RULES.fromHost);

    other.line = line;
    line.on(TALKS.lobby, reader => this.#hear(other, reader));
    line.whenClosed(() => this.#hosting ? this.#goneFor(other) : this.#part("lost"));

    if (this.#hosting) {
      // Someone who never says who they are only takes up room.
      setTimeout(() => other.seat === null && line.close(), RULES.greeting);
    }
    else {
      this.#say(line, { say: "hello", profile: sentProfile(this.#profile) });
    }
  }

  /**
   * Gives up on someone who can't be connected to.
   *
   * @param other Who
   */
  #failed(other: TGuest): void {
    if (this.#hosting) {
      this.#goneFor(other);
    }
    else {
      this.#part("blocked");
    }
  }

  /**
   * Notes that someone's connection to the service ended. The one to them may be fine without.
   *
   * @param peer Their number in the room
   */
  #gone(peer: number): void {
    const other = this.#hosting ? this.#guests.get(peer) : this.#host;

    if (other?.line === null) {
      other.link?.close();
    }
  }

  /**
   * Notes that a guest is gone for good.
   *
   * @param guest The guest
   */
  #goneFor(guest: TGuest): void {
    if (this.#guests.get(guest.peer) === guest) {
      this.#guests.delete(guest.peer);
      this.#gather();
    }
  }

  /**
   * Says something to someone, for sure.
   *
   * @param line The connection to them
   * @param said What
   */
  #say(line: Line, said: TSaid): void {
    const writer = new Writer();

    writer.u8(TALKS.lobby);
    writeValue(writer, this.#tongue, said);
    line.sure(writer.bytes);
  }

  /**
   * Takes what someone says.
   *
   * @param other Who
   * @param reader What they say
   */
  #hear(other: TGuest, reader: Reader): void {
    const said = readValue(reader, this.#tongue) as TSaid;

    if (this.#hosting) {
      if (said.say === "hello") {
        this.#welcome(other, readProfile(said.profile));
      }

      return;
    }

    switch (said.say) {
      case "room":
        this.#here = said.here;
        this.#members = said.members.filter(({ survivor }) => Object.hasOwn(SURVIVORS, survivor));
        this.#setup = readSetup(said.setup);
        this.#playing = said.playing;
        this.#gather();
        break;

      case "start":
        this.#follow(said);
        break;

      case "bye":
        this.#part("over");
        break;

      default:
        break;
    }
  }

  /**
   * Seats a guest who said who they are, or notes that they play as someone else now.
   *
   * @param guest The guest
   * @param profile What they bring
   */
  #welcome(guest: TGuest, profile: TProfile): void {
    const taken = new Set([0, ...[...this.#guests.values()].map(({ seat }) => seat)]);

    guest.profile = profile;
    guest.seat ??= Array.from({ length: ROOM_SEATS }, (_, seat) => seat).find(seat => !taken.has(seat)) ?? null;

    if (guest.seat === null) {
      guest.line?.close();
    }

    this.#gather();
  }

  /**
   * Has everyone know who the player plays as now, and what they bring.
   *
   * @param profile It
   */
  play(profile: TProfile): void {
    this.#profile = profile;

    if (this.#hosting) {
      this.#gather();
    }
    else if (this.#host?.line) {
      this.#say(this.#host.line, { say: "hello", profile: sentProfile(profile) });
    }
  }

  /**
   * Changes what the next run is, which only the host does.
   *
   * @param setup What it is
   */
  plan(setup: TSetup): void {
    if (this.#hosting) {
      this.#setup = setup;
      this.#gather();
    }
  }

  /**
   * Starts a run for everyone in the room, which only the host does.
   */
  start(): void {
    if (!this.#hosting || this.#parted) {
      return;
    }

    const seated = this.#seated;
    const setup = this.#setup;
    const { mode, threat } = setup;
    const seed = seedOf(setup.seed) ?? randomSeed();
    const profiles = [this.#profile, ...seated.map(({ profile }) => profile)];

    this.#run += 1;
    this.#playing = true;
    // Seats left empty in the room aren't in the run.
    seated.forEach(({ line }, index) => this.#say(line, { say: "start", run: this.#run, here: index + 1, seed: seed.text, setup, profiles: profiles.map(sentProfile) }));

    const party = new HostParty(this.#run, profiles, seated.map(({ line }) => line), this.#tongue);

    this.#gather();
    this.#needs.start({ party, seed, mode, threat });
  }

  /**
   * Goes into a run the host starts.
   *
   * @param said What the host says of it
   * @throws {RangeError} For nonsense
   */
  #follow(said: Extract<TSaid, { say: "start" }>): void {
    const { run, here, setup } = said;
    const profiles = said.profiles.map(readProfile);
    const { mode, threat } = readSetup(setup);
    const seed = seedOf(said.seed);
    const line = this.#host?.line;

    if (!line || !seed || !Number.isInteger(here) || here < 1 || here >= profiles.length || profiles.length > ROOM_SEATS) {
      throw new RangeError("The host starts no run there can be");
    }

    this.#playing = true;
    this.#gather();
    this.#needs.start({ party: new GuestParty(run, here, profiles, line, this.#tongue), seed, mode, threat });
  }

  /**
   * Notes that the run is over, and the room is free for the next.
   */
  rest(): void {
    this.#playing = false;
    this.#gather();
  }

  /**
   * Leaves the room. A host's closes with them.
   */
  leave(): void {
    if (this.#hosting) {
      this.#seated.forEach(({ line }) => this.#say(line, { say: "bye" }));
    }

    this.#parted = true;
    this.#door.close();
    // What was said last goes out before the connection does.
    setTimeout(() => this.#hangUp(), 200);
  }

  /**
   * Hangs up on everyone.
   */
  #hangUp(): void {
    this.#guests.forEach(({ link, line }) => (line ?? link)?.close());
    (this.#host?.line ?? this.#host?.link)?.close();
  }

  /**
   * Lets it be known that they're not in the room anymore.
   *
   * @param why Why
   */
  #part(why: TParting): void {
    if (!this.#parted) {
      this.#parted = true;
      this.#door.close();
      this.#hangUp();
      this.#needs.parted(why);
    }
  }
}
