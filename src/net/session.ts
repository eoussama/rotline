import type { TNullable } from "@eoussama/core";
import type { TModeId } from "../content/modes";
import type { TSurvivorId } from "../content/survivors";
import type { TMatchSetup } from "../content/versus";
import type { TMuster } from "../systems/company";
import type { TSentProfile, TSentStock } from "../systems/profiles";
import type { TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TComer } from "./host";
import type { TLink } from "./link";
import type { TRoomEars } from "./rooms";
import type { TRefusal, TToRoom } from "./rooms-protocol";
import type { TRtcNeeds } from "./rtc";

import { ARENAS } from "../content/arenas";
import { isVersus, MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { MATCH } from "../content/versus";
import { randomSeed, seedOf, TYPED_SEED_LENGTH } from "../core/seed";
import { matchProfile, readProfile, readStock, sentProfile, sentStock } from "../systems/profiles";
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
 * long someone who connected may take to say who they are, in milliseconds, and how long what tells them from
 * anyone else may be.
 */
const RULES = { fromGuest: 0x40000, fromHost: 0x400000, greeting: 10_000, who: 64 } as const;

/**
 * What the next run is to be, as its host has it.
 */
export interface TSetup {
  readonly mode: TModeId;
  /** The tier of threat, 0 for none */
  readonly threat: number;
  /** The seed of the town, or nothing for a new one every run */
  readonly seed: string;
  /** What's settled for a match, should the mode be one */
  readonly match: TMatchSetup;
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
  /** What tells this player from anyone else, so they get their seat back should they drop out: only the host hears it */
  readonly who: string;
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
 * What the host and the guests say to each other outside of a run.
 */
type TSaid
  /** Who a guest plays as and what they bring, and what tells them from anyone else, should they drop out and come back */
  = | { readonly say: "hello"; readonly who: string; readonly profile: TSentProfile }
    /** A guest wants in on the run that's on */
    | { readonly say: "join" }
    /** What the room is like, and which seat is the guest's */
    | { readonly say: "room"; readonly here: number; readonly members: readonly TMember[]; readonly setup: TSetup; readonly playing: boolean }
    /** A run starts, or is on already and the guest may come in */
    | {
      readonly say: "start";
      readonly late: boolean;
      readonly run: number;
      readonly here: number;
      readonly seed: string;
      readonly setup: TSetup;
      /** How many there were as it started, which a match's arena is as big as */
      readonly players: number;
      /** What everyone who's in it brings, by seat */
      readonly profiles: readonly TNullable<TSentProfile>[];
      /** What the town holds */
      readonly pool: TSentStock;
    }
    /** The host closes the room */
    | { readonly say: "bye" };

/**
 * Reads what the host has the next run be.
 *
 * @param setup What they say
 * @returns It
 * @throws {RangeError} For nonsense
 */
function readSetup(setup: TSetup): TSetup {
  const { mode, threat, seed, match: { place, even, pairing } } = setup;

  if (!Object.hasOwn(MODES, mode) || !Number.isInteger(threat) || typeof seed !== "string" || (place !== null && !Object.hasOwn(ARENAS, place)) || !Number.isInteger(pairing)) {
    throw new RangeError("The host plays nothing there is");
  }

  return { mode, threat: Math.max(0, threat), seed: seed.slice(0, TYPED_SEED_LENGTH), match: { place, even: even === true, pairing: Math.min(ROOM_SEATS - 2, Math.max(0, pairing)) } };
}

/**
 * What a player brings to what's played.
 *
 * @param setup What that is
 * @param profile What they have
 * @returns What of it they bring
 */
function broughtTo(setup: TSetup, profile: TProfile): TProfile {
  return isVersus(setup.mode) ? matchProfile(profile, setup.match.even) : profile;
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
  /** What tells them from anyone else */
  who: string;
  /** Whether they're being let into the run that's on */
  coming: boolean;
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
  /** The run everyone's on, by its host */
  #party: HostParty | null = null;
  /** The town it's played in, and how */
  #town: Pick<Extract<TSaid, { readonly say: "start" }>, "seed" | "setup" | "players"> | null = null;
  /** The seat everyone who ever came in had, by what tells them from anyone else */
  readonly #seats = new Map<string, number>();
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
  get #seated(): readonly TComer[] {
    return [...this.#guests.values()]
      .flatMap(({ seat, who, profile, line }) => (seat !== null && profile && line?.open ? [{ seat, who, profile, line }] : []))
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
    const other: TGuest = { peer, link: null, line: null, seat: null, who: "", coming: false, profile: null };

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
      this.#say(line, { say: "hello", who: this.#needs.who, profile: sentProfile(this.#profile) });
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
        this.#welcome(other, String(said.who).slice(0, RULES.who), readProfile(said.profile));
      }
      else if (said.say === "join") {
        void this.#letIn(other);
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
   * @param who What tells them from anyone else
   * @param profile What they bring
   */
  #welcome(guest: TGuest, who: string, profile: TProfile): void {
    // One who dropped out may be back before their old connection is found to be gone.
    [...this.#guests.values()].filter(other => other !== guest && other.seat !== null && other.who === who).forEach(({ line }) => line?.close());
    guest.who = who;
    guest.profile = profile;
    guest.seat ??= this.#seatFor(who);

    if (guest.seat === null) {
      guest.line?.close();
    }
    else {
      this.#seats.set(who, guest.seat);
    }

    this.#gather();
  }

  /**
   * Finds a seat for someone who comes in.
   *
   * @param who What tells them from anyone else
   * @returns The one they had before if it's free, or else one no one had, or else any that's free
   */
  #seatFor(who: string): number | null {
    const taken = new Set([...this.#guests.values()].map(({ seat }) => seat));
    const free = Array.from({ length: ROOM_SEATS - 1 }, (_, index) => index + 1).filter(seat => !taken.has(seat));
    const had = this.#seats.get(who);
    const others = new Set(this.#seats.values());

    return free.find(seat => seat === had) ?? free.find(seat => !others.has(seat)) ?? free[0] ?? null;
  }

  /**
   * Lets a guest into the run that's on.
   *
   * @param guest Who
   * @returns Once they're told how to come in, or that they can't
   */
  async #letIn(guest: TGuest): Promise<void> {
    const { seat, who, profile, line } = guest;
    const party = this.#party;
    const town = this.#town;

    if (!this.#playing || !party || !town || seat === null || !profile || !line?.open || guest.coming) {
      return;
    }

    guest.coming = true;

    const profiles = await party.admit({ seat, who, profile: broughtTo(town.setup, profile), line });

    guest.coming = false;

    if (profiles && this.#party === party && this.#playing) {
      this.#say(line, { say: "start", late: true, run: this.#run, here: seat, ...town, profiles: profiles.map(brought => brought && sentProfile(brought)), pool: sentStock(party.pool) });
    }
    else {
      // They hear how the room is by now, and can try again.
      this.#gather();
    }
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
      this.#say(this.#host.line, { say: "hello", who: this.#needs.who, profile: sentProfile(profile) });
    }
  }

  /**
   * Asks the host to be let into the run that's on.
   */
  join(): void {
    if (this.#host?.line && this.#playing) {
      this.#say(this.#host.line, { say: "join" });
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
    const { mode, threat, match } = setup;
    const seed = seedOf(setup.seed) ?? randomSeed();
    const players = seated.length + 1;

    // There's no match without anyone to play against.
    if (isVersus(mode) && players < MATCH.players) {
      return;
    }

    this.#run += 1;
    this.#playing = true;

    const party = new HostParty(this.#run, broughtTo(setup, this.#profile), seated.map(comer => ({ ...comer, profile: broughtTo(setup, comer.profile) })), this.#tongue);
    const town = { seed: seed.text, setup, players };
    const profiles = party.profiles.map(profile => profile && sentProfile(profile));

    this.#party = party;
    this.#town = town;
    seated.forEach(({ line, seat }) => this.#say(line, { say: "start", late: false, run: this.#run, here: seat, ...town, profiles, pool: sentStock(party.pool) }));
    this.#gather();
    this.#needs.start({ party, seed, mode, threat, match: { ...match, players } });
  }

  /**
   * Goes into a run the host starts.
   *
   * @param said What the host says of it
   * @throws {RangeError} For nonsense
   */
  #follow(said: Extract<TSaid, { say: "start" }>): void {
    const { run, here, late, setup, players } = said;
    const profiles = said.profiles.map(profile => profile && readProfile(profile));
    const { mode, threat, match } = readSetup(setup);
    const seed = seedOf(said.seed);
    const line = this.#host?.line;

    if (!line || !seed || !Number.isInteger(here) || here < 1 || !profiles[here] || profiles.length > ROOM_SEATS || !Number.isInteger(players) || players < 1 || players > ROOM_SEATS) {
      throw new RangeError("The host starts no run there can be");
    }

    this.#playing = true;
    this.#gather();
    this.#needs.start({ party: new GuestParty({ run, here, late, profiles, pool: readStock(said.pool) }, line, this.#tongue), seed, mode, threat, match: { ...match, players } });
  }

  /**
   * Notes that the run is over, and the room is free for the next.
   */
  rest(): void {
    this.#playing = false;
    this.#party = null;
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
