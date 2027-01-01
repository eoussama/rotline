import type { TNullable } from "@eoussama/core";
import type { TFeatureId } from "../content/features";
import type { TModeId } from "../content/modes";
import type { TSurvivorId } from "../content/survivors";
import type { TVehicleId } from "../content/vehicles";
import type { TMatchSetup } from "../content/versus";
import type { TCompany, TMuster } from "../systems/company";
import type { TSentProfile, TSentStock } from "../systems/profiles";
import type { TProfile } from "../systems/seat";
import type { Reader } from "./bytes";
import type { TComer } from "./host";
import type { TLink } from "./link";
import type { TRoomEars, TRoomKey, TWayIn } from "./rooms";
import type { TQuickKind, TRefusal } from "./rooms-protocol";
import type { TRtcNeeds } from "./rtc";

import { ARENAS } from "../content/arenas";
import { isVersus, MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { THREAT_TIERS } from "../content/threat";
import { VEHICLES } from "../content/vehicles";
import { MATCH, USUAL_MATCH } from "../content/versus";
import { inPlay, readFeatures, stockWithout } from "../core/features";
import { quickSetup, quickWait } from "../core/quick";
import { isRolled, randomSeed, seedOf, TYPED_SEED_LENGTH } from "../core/seed";
import { matchProfile, readProfile, readStock, sentProfile, sentStock } from "../systems/profiles";
import { Writer } from "./bytes";
import { GuestParty } from "./guest";
import { HostParty, RETURNING } from "./host";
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
 * How the game is told of between devices, which goes up whenever that changes, so none that tell of it differently
 * play together.
 */
const TOLD = 6;

/**
 * How everyone keeps in touch, in milliseconds. How often a session looks after itself, and a host says
 * they're still there. How long there may be no word from them before a guest takes them for lost, on a run
 * and outside of one. Then how often a guest asks for a way to whoever hosts, how long a try at connecting may
 * take, and how long they keep at it, which is longer for a friend who comes in while the host isn't there, and
 * shorter for one whose host left and handed the room to nobody.
 * And how long a new host outside of a run waits for the others to come over. Last, how long a host's page may be
 * hidden, or their run stand still, before hosting is handed on, and how often that's tried.
 */
const TOUCH = { tick: 1000, quiet: { run: 7000, room: 15_000 }, ask: 4000, attempt: 12_000, lost: 30_000, awaited: 60_000, left: 12_000, over: RETURNING, hidden: 20_000, stood: 4000, yield: 5000 } as const;

/**
 * How strangers' rooms run by themselves, in milliseconds: how long after a run began others may still come into
 * it, how long before the next one the strongest device is made the host, and how much stronger it has to be. And
 * how often a guest asks to come into the run that's on.
 */
const STRANGERS = { open: 300_000, handOver: 9000, stronger: 1.4, join: 5000 } as const;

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
  /** The car a race is run in, should it be one */
  readonly car: TVehicleId;
  /** What's left out of it */
  readonly off: readonly TFeatureId[];
}

/**
 * One of the players in a room.
 */
export interface TMember {
  readonly seat: number;
  readonly survivor: TSurvivorId;
  readonly rank: number;
  /** What the service numbers them, which everyone in the room knows them by should the host be gone */
  readonly peer: number;
  /** Whether they're in the run that's on */
  readonly aboard: boolean;
}

/**
 * Who's in a room, and what they're about to play.
 */
export interface TGathering {
  /** The room's code, to come in with, or `null` until it has one, and for strangers, who bring no one in */
  readonly code: string | null;
  /** What brought strangers together, or `null` in a room among friends */
  readonly strangers: TQuickKind | null;
  /** Whether this player hosts */
  readonly hosting: boolean;
  /** The host's seat */
  readonly host: number;
  /** This player's seat */
  readonly here: number;
  readonly members: readonly TMember[];
  readonly setup: TSetup;
  /** The mode of the run that's on, which what's next may not be anymore, or `null` with none on */
  readonly playing: TNullable<TModeId>;
  /** How many seconds until the next run starts by itself, or `null` where it doesn't, or waits for more players */
  readonly startsIn: number | null;
  /** Whether the way to the host is lost, and another is being found */
  readonly seeking: boolean;
}

/**
 * Why a player isn't in a room anymore, or never got in: the service turned them away or can't be reached,
 * they can't get through to the host, the host left with no one to take over, or the connection to them was lost.
 */
export type TParting = TRefusal | "unreachable" | "blocked" | "closed" | "over" | "lost";

/**
 * What a session is set up with, and tells of.
 */
export interface TSessionNeeds {
  /** Where the service is */
  readonly base: string;
  /** The version of the game */
  readonly version: string;
  /**
   * What tells this player from anyone else to a room's host, by the room's code and the host's number, so they
   * get their seat back should they drop out. No other host hears of it, who could take their place with it.
   */
  readonly who: (code: string, host: number) => string;
  /** How much this player's device can take on, by which strangers pick who hosts */
  readonly power: number;
  readonly profile: TProfile;
  readonly setup: TSetup;
  /** Something about the room changed */
  readonly changed: (gathering: TGathering) => void;
  /** What gets the player back into the room as who they were, should the page be loaded again */
  readonly kept: (key: TRoomKey) => void;
  /** A run starts */
  readonly start: (muster: TMuster) => void;
  /** The run the player is on goes on in place, decided by another device from now on, or by this one */
  readonly carryOn: (party: TCompany) => void;
  /** The run the player was on is over, and they weren't there for it */
  readonly ended: () => void;
  /** The host isn't there right now, and they wait for them before they're let in */
  readonly waits: () => void;
  /** They're not in the room anymore */
  readonly parted: (why: TParting) => void;
}

/**
 * How a session gets to the others, which tests do without a network.
 */
export interface TMeans {
  readonly knock: (base: string, version: string, way: TWayIn, key: TRoomKey | null, ears: TRoomEars) => Pick<RoomDoor, "say" | "hurry" | "close">;
  readonly dial: (needs: TRtcNeeds) => TLink & { readonly hear: (data: unknown) => void };
}

/**
 * The real way there.
 */
const REAL: TMeans = {
  knock: (base, version, way, key, ears) => new RoomDoor(base, version, way, key, ears),
  dial: needs => new RtcLink(needs),
};

/**
 * What the host and the guests say to each other outside of a run.
 */
type TSaid
  /**
   * Who a guest plays as and what they bring, what tells them from anyone else, should they drop out and come
   * back, and how much their device can take on
   */
  = | { readonly say: "hello"; readonly who: string; readonly profile: TSentProfile; readonly power: number }
    /** A guest wants in on the run that's on, which may still be there on their device, by its number */
    | { readonly say: "join"; readonly run: number | null }
    /** What the room is like, and which seat is the guest's */
    | {
      readonly say: "room";
      readonly here: number;
      readonly host: number;
      readonly members: readonly TMember[];
      /** The seats of those on the run, or who dropped out of it, by their number */
      readonly crew: readonly (readonly [peer: number, seat: number])[];
      readonly quit: readonly number[];
      readonly setup: TSetup;
      readonly playing: TNullable<TModeId>;
      readonly run: number;
      readonly startsIn: number | null;
    }
    /** A run starts, or is on already and the guest may come in */
    | {
      readonly say: "start";
      readonly late: boolean;
      /** Whether they go on in place, as the run is still there on their device */
      readonly again: boolean;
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
    /** The run that's on takes no one anymore */
    | { readonly say: "late" }
    /** The host is still there */
    | { readonly say: "still" }
    /** Whoever says it leaves the room */
    | { readonly say: "bye" };

/**
 * Reads what the host has the next run be, its seed no longer than one can be typed.
 *
 * @param setup What they say
 * @returns It
 * @throws {RangeError} For nonsense
 */
function readSetup(setup: TSetup): TSetup {
  const { mode, threat, seed, match: { place, even, pairing }, car, off } = setup;

  if (!Object.hasOwn(MODES, mode) || !Number.isInteger(threat) || typeof seed !== "string" || (place !== null && !Object.hasOwn(ARENAS, place)) || !Number.isInteger(pairing) || !Object.hasOwn(VEHICLES, car)) {
    throw new RangeError("The host plays nothing there is");
  }

  return { mode, threat: Math.min(THREAT_TIERS, Math.max(0, threat)), seed: seed.slice(0, TYPED_SEED_LENGTH), match: { place, even: even === true, pairing: Math.min(ROOM_SEATS - 2, Math.max(0, pairing)) }, car, off: readFeatures(off) };
}

/**
 * Checks whether a number is a seat there is.
 *
 * @param seat The number
 * @returns Whether it is
 */
function isSeat(seat: number): boolean {
  return Number.isInteger(seat) && seat >= 0 && seat < ROOM_SEATS;
}

/**
 * What a player brings to what's played.
 *
 * @param setup What that is
 * @param profile What they have
 * @returns What of it they bring
 */
function broughtTo(setup: TSetup, profile: TProfile): TProfile {
  const { mode, match } = setup;
  const off = inPlay(setup.off, mode);
  const brought = isVersus(mode) ? matchProfile(profile, match.even) : profile;

  return off.length === 0 ? brought : { ...brought, stock: stockWithout(brought.stock, off) };
}

/**
 * Someone this player is connected to, or is about to be.
 */
interface TOther {
  readonly peer: number;
  /** When they began to connect, in milliseconds */
  readonly since: number;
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
  /** How much their device can take on */
  power: number;
}

/**
 * A way to the host being found: until when, when it was last asked for, and why to give up in the end.
 */
interface TSeeking {
  until: number;
  asked: number;
  why: TParting;
}

/**
 * What was settled for the run that's on, for whoever comes into it.
 */
type TPlayed = Pick<Extract<TSaid, { readonly say: "start" }>, "seed" | "setup" | "players">;

/**
 * Names who of a room is in the run that's on, to tell when that changes.
 *
 * @param members Who's in the room
 * @returns The name
 */
function aboardOf(members: readonly TMember[]): string {
  return members.filter(({ aboard }) => aboard).map(({ seat }) => seat).join();
}

/**
 * Lists the seats of those in a room.
 *
 * @param members Who's in it
 * @returns Each one's, by their number
 */
function seatsOf(members: readonly Pick<TMember, "peer" | "seat">[]): readonly (readonly [number, number])[] {
  return members.map(({ peer, seat }) => [peer, seat]);
}

/**
 * A room this player is in, with everyone else in it: who they are, what's played next, and getting everyone
 * into the run at once. The service lets them find each other, and from then on they all talk straight to the
 * host: whoever opened the room, and once they leave or can't be reached, another of them, who takes over
 * whatever is going on.
 */
export class Session {
  readonly #needs: TSessionNeeds;
  readonly #means: TMeans;
  readonly #tongue = gameTongue();
  readonly #door: ReturnType<TMeans["knock"]>;
  readonly #kind: TQuickKind | null;
  readonly #timer: ReturnType<typeof setInterval>;

  #hosting = false;
  /** The numbers the service gave this player and the host */
  #you = -1;
  #hostPeer = -1;
  /** Everyone who's connected to this player as the host, or about to be, by number */
  readonly #guests = new Map<number, TOther>();
  /** The way to the host, for a guest */
  #host: TOther | null = null;
  #seeking: TSeeking | null = null;
  /** Whether a host ever let this player in, or they hosted it themselves */
  #welcomed = false;
  /** When this player came into the room, not counting for how long the page stood still since */
  #enteredAt = 0;
  /** Why the service doesn't take this player back into the room, which goes on without it for as long as it can */
  #barred: TNullable<TParting> = null;

  #profile: TProfile;
  #setup: TSetup;
  #code: string | null = null;
  #here = 0;
  #hostSeat = 0;
  /** Who's in the room, as its host last told */
  #members: readonly TMember[] = [];
  /** The seat everyone who ever came in had, by what tells them from anyone else, and by their number */
  readonly #seats = new Map<string, number>();
  #peers: ReadonlyMap<number, number> = new Map();
  /** Those in the room as this player took it over who aren't here yet, and until when they may be */
  #expected: readonly TMember[] = [];
  #expires = 0;

  /** The run everyone's on, by its host, or as a guest follows it */
  #party: HostParty | GuestParty | null = null;
  /** The town it's played in, and how */
  #town: TPlayed | null = null;
  /** The mode of the run that's on, if one is */
  #playing: TNullable<TModeId> = null;
  #run = 0;
  /**
   * The seats of those who are on the run or dropped out of it, by their number, for whoever hosts next to know
   * them by, even one who came along only after they were gone
   */
  #crew: ReadonlyMap<number, number> = new Map();
  /** Those who left the run this player is on for good, or whose page closed, and have none of it anymore, by their number */
  #quit = new Set<number>();
  /** Whether this player goes back into the run as soon as there's a host again */
  #rejoins = false;

  /** When the next run starts by itself, among strangers, and when the last one began and ended */
  #startsAt: number | null = null;
  #startedAt = 0;
  #restedAt = -Infinity;
  /** Whether the service lets no one else in, as last told from here, or `null` when someone else may have told it */
  #shut: boolean | null = null;
  /** When the page went out of sight, or `null` while it's seen */
  #hiddenAt: number | null = null;
  /** When hosting was last to be handed on by a device no one's at */
  #yieldedAt = -Infinity;
  /** The run before which the room was last handed to someone else */
  #handed = -1;
  /** When a run that's on was last asked to be let into */
  #askedAt = -Infinity;

  #parted = false;
  #ticked = performance.now();
  /** When this page last came back from having stood still, as a phone's do out of sight */
  #woke = this.#ticked;

  /**
   * Opens a room, or goes into one.
   *
   * @param way How the player gets in
   * @param key What gets them back in, had they been in one before the page was loaded again
   * @param needs What it's set up with, and tells of
   * @param means How it gets to the others
   */
  constructor(way: TWayIn, key: TRoomKey | null, needs: TSessionNeeds, means: TMeans = REAL) {
    this.#needs = needs;
    this.#means = means;
    this.#kind = way.by === "quick" ? way.kind : null;
    this.#profile = needs.profile;
    this.#setup = readSetup(needs.setup);
    this.#timer = setInterval(() => this.#tick(), TOUCH.tick);
    // Two builds of the same version may still not know the same words, or not tell of the same things.
    this.#door = means.knock(needs.base, `${needs.version}-${seedOf([TOLD, ...this.#tongue.words].join(" "))?.value.toString(36)}`, way, key, {
      entered: (opened, you, host, back) => this.#enter(opened, you, host, back),
      returned: (host) => {
        this.#barred = null;
        this.#vouch();
        this.#move(host, true);
      },
      moved: (host, left) => {
        if (left) {
          this.#quit.add(this.#hostPeer);
        }

        this.#move(host, false);
      },
      away: () => {
        if (this.#seeking && !this.#welcomed) {
          this.#seeking.until = performance.now() + TOUCH.lost;
          this.#needs.waits();
        }
      },
      meet: (peer, ice, strangers) => this.#meet(peer, { ice, strangers }),
      left: peer => this.#gone(peer),
      signal: (from, data) => (this.#hosting ? this.#guests.get(from) : this.#host?.peer === from ? this.#host : null)?.link?.hear(data),
      refused: (why) => {
        // Those who are in go on with whoever's there: only no one new gets in.
        if (this.#you < 0) {
          this.#part(why);
        }
        else {
          this.#barred = why === "unknown" ? "closed" : why;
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
    const hosting = this.#hosting;

    return {
      code: this.#kind ? null : this.#code,
      strangers: this.#kind,
      hosting,
      host: hosting ? this.#here : this.#hostSeat,
      here: this.#here,
      members: hosting ? this.#present : this.#members,
      setup: this.#setup,
      playing: this.#playing,
      startsIn: this.#startsAt === null ? null : Math.max(0, Math.ceil((this.#startsAt - performance.now()) / 1000)),
      seeking: this.#seeking !== null && this.#welcomed,
    };
  }

  /**
   * The run this player hosts.
   *
   * @returns It, or `null` when they host none
   */
  get #led(): HostParty | null {
    return this.#party instanceof HostParty ? this.#party : null;
  }

  /**
   * The guests who said who they are, by seat.
   *
   * @returns Them
   */
  get #seated(): readonly (TComer & Pick<TOther, "peer" | "power">)[] {
    return [...this.#guests.values()]
      .flatMap(({ peer, seat, who, profile, line, power }) => (seat !== null && profile && line?.open ? [{ peer, seat, who, profile, line, power }] : []))
      .toSorted((a, b) => a.seat - b.seat);
  }

  /**
   * The guests who said who they are, whoever's device can take on the most first.
   *
   * @returns Them
   */
  get #strongest(): readonly (TComer & Pick<TOther, "peer" | "power">)[] {
    return this.#seated.toSorted((a, b) => b.power - a.power);
  }

  /**
   * Everyone in the room this player hosts, with those who are about to be back in it.
   *
   * @returns Them, by seat
   */
  get #present(): readonly TMember[] {
    const { survivor, rank } = this.#profile;
    const led = this.#playing ? this.#led : null;
    const here = [
      { seat: this.#here, survivor, rank, peer: this.#you, aboard: led !== null },
      ...this.#seated.map(({ peer, seat, profile }) => ({ seat, survivor: profile.survivor, rank: profile.rank, peer, aboard: led?.aboard(seat) === true })),
    ];

    return [...here, ...this.#expected.filter(({ seat }) => !here.some(member => member.seat === seat))].toSorted((a, b) => a.seat - b.seat);
  }

  /**
   * Lets it be known that something about the room changed: here, and by the host to every guest.
   */
  #gather(): void {
    // There's nothing to show of a room whose host hasn't said who's in it yet.
    if (this.#parted || !this.#welcomed) {
      return;
    }

    const { gathering } = this;

    if (this.#hosting) {
      const { host, members, setup, playing, startsIn } = gathering;

      this.#note(members);
      this.#seated.forEach(({ seat, line }) => this.#say(line, { say: "room", here: seat, host, members, crew: [...this.#crew], quit: [...this.#quit], setup, playing, run: this.#run, startsIn }));
    }

    this.#needs.changed(gathering);
  }

  /**
   * Takes the player's place in the room, now that the service let them in.
   *
   * @param key What gets them back in
   * @param you Their number
   * @param host The host's
   * @param back Whether they were in it before, on a page that was loaded again
   */
  #enter(key: TRoomKey, you: number, host: number, back: boolean): void {
    this.#code = key.code;
    this.#you = you;
    this.#hostPeer = host;
    this.#hosting = host === you;
    this.#welcomed = this.#hosting;
    this.#enteredAt = performance.now();
    this.#needs.kept(key);

    if (!this.#hosting) {
      // Whoever comes back has to ask for the host, and to anyone new they're introduced.
      this.#seek(back);
    }
    else if (back) {
      // Whoever else is there knows more of the room than a page that was just loaded again.
      this.#door.say({ say: "hand", to: null });
    }

    this.#gather();
  }

  /**
   * Has someone else host the room from now on, or this player.
   *
   * @param host The number of whoever does
   * @param back Whether they have been for a while, and this player only hears of it as they're back
   */
  #move(host: number, back: boolean): void {
    const before = this.#hostPeer;

    if (host === before || this.#parted) {
      return;
    }

    // No one else has a run they're on by themselves. It goes on, and the room without them.
    if (this.#hosting && this.#playing && [...this.#crew.keys()].every(peer => peer === this.#you || this.#quit.has(peer))) {
      this.#barred = "closed";
      this.#door.close();

      return;
    }

    this.#hostPeer = host;

    if (host === this.#you) {
      this.#takeOver(before);
    }
    else {
      if (this.#hosting) {
        this.#standDown();
      }

      this.#hostSeat = this.#members.find(({ peer }) => peer === host)?.seat ?? this.#hostSeat;
      this.#seeking = null;
      this.#lose(back);
    }
  }

  /**
   * Hosts the room from now on, and whatever run is on in it: right where it is, when this player is in it. One
   * who isn't hands it on to someone who is.
   *
   * @param before The number of whoever hosted so far
   */
  #takeOver(before: number): void {
    const party = this.#party;
    const members = this.#members;
    const others = members.filter(({ peer }) => peer !== this.#you && peer !== before);
    const heir = others.find(({ aboard }) => aboard);

    this.#drop(this.#host);
    this.#host = null;
    this.#seeking = null;
    this.#rejoins = false;
    this.#shut = null;
    this.#hosting = true;
    this.#welcomed = true;
    // Whoever hosted so far may be back, too, and is known by their number then.
    this.#peers = new Map([...this.#crew, ...seatsOf(members)]);
    this.#expected = others;
    this.#expires = performance.now() + TOUCH.over;

    if (this.#playing && party instanceof GuestParty && party.ready) {
      const { profiles, ...known } = party.known;
      const crew = others.filter(({ aboard }) => aboard);
      const led = new HostParty({ run: this.#run, here: party.here, profiles, guests: [], from: { ...known, awaited: crew.map(({ seat }) => seat) } }, this.#tongue);

      this.#party = led;
      this.#needs.carryOn(led);
    }
    else {
      if (this.#playing && heir && this.#handed !== this.#run) {
        this.#handed = this.#run;
        this.#door.say({ say: "hand", to: heir.peer });
      }

      this.#playing = null;
      this.#end();
    }

    this.#gather();
  }

  /**
   * Hosts no longer: everyone goes to someone else, who takes over the run too.
   */
  #standDown(): void {
    const guests = [...this.#guests.values()];

    this.#guests.clear();
    this.#hosting = false;
    this.#expected = [];
    this.#led?.cede();
    guests.forEach(guest => this.#drop(guest));
  }

  /**
   * Notes that the run this player was on is over, or goes on without them, should they have been on one.
   */
  #end(): void {
    if (this.#party) {
      this.#party = null;
      this.#needs.ended();
    }
  }

  /**
   * Goes looking for a way to the host, from the service.
   *
   * @param urgent Whether to ask for one, rather than wait a while for the one that should be on its way
   * @param why Why to give up, in the end
   */
  #seek(urgent: boolean, why: TParting = "lost"): void {
    const now = performance.now();

    if (this.#hosting || this.#parted) {
      return;
    }

    this.#rejoins ||= this.#party !== null;
    this.#seeking ??= { until: now + (why === "over" ? TOUCH.left : TOUCH.lost), asked: urgent ? -Infinity : now, why };
    this.#pursue(now);
  }

  /**
   * Keeps at finding a way to the host.
   *
   * @param now When it is
   */
  #pursue(now: number): void {
    const seeking = this.#seeking;
    const host = this.#host;

    if (!seeking) {
      return;
    }

    if (now > seeking.until) {
      this.#part(this.#barred ?? (this.#welcomed ? seeking.why : "blocked"));

      return;
    }

    // A try that's under way is given its time.
    if (now < seeking.asked + TOUCH.ask || (host && now < host.since + TOUCH.attempt)) {
      return;
    }

    // No one's left to ask for another, unless it's only that every place is taken right now.
    if (this.#barred && this.#barred !== "full") {
      this.#part(this.#barred);

      return;
    }

    this.#host = null;
    this.#drop(host);
    this.#door.hurry();

    // Among friends, whoever just came in waits a while for whoever opened the room: they're likely only in their messages.
    const waits = this.#kind === null && !this.#welcomed && now < this.#enteredAt + TOUCH.awaited;

    if (this.#door.say({ say: "lost", host: this.#hostPeer, waits })) {
      seeking.asked = now;
    }
  }

  /**
   * Lets go of the host, and looks for a way back to them or to whoever hosts next.
   *
   * @param urgent Whether to ask for one at once
   * @param why Why to give up, in the end
   */
  #lose(urgent: boolean, why: TParting = "lost"): void {
    const host = this.#host;

    this.#host = null;
    this.#drop(host);
    this.#seek(urgent, why);
    this.#gather();
  }

  /**
   * Hangs up on someone, or stops trying to connect to them.
   *
   * @param other Who, if anyone
   */
  #drop(other: TOther | null | undefined): void {
    (other?.line ?? other?.link)?.close();
  }

  /**
   * Looks after the room, once a second.
   */
  #tick(): void {
    const now = performance.now();
    const passed = now - this.#ticked;

    // What wasn't heard while the page stood still says nothing of the others, and a way to them wasn't looked for. This
    // player may only just have come in, or begun to look for one, as the page woke up.
    if (passed > TOUCH.tick * 3) {
      this.#woke = now;
      this.#enteredAt = Math.min(this.#enteredAt + passed, now);

      if (this.#seeking) {
        this.#seeking.until = Math.min(this.#seeking.until + passed, now + TOUCH.lost);
      }
    }

    this.#ticked = now;

    if (this.#parted || this.#you < 0) {
      return;
    }

    if (this.#hosting) {
      this.#tend(now);
    }
    else {
      this.#watch(now);
    }

    if (this.#startsAt !== null && !this.#parted) {
      this.#needs.changed(this.gathering);
    }
  }

  /**
   * Looks after everyone as their host.
   *
   * @param now When it is
   */
  #tend(now: number): void {
    // A room no one can come into anymore is no use to someone waiting in it alone.
    if (this.#barred && !this.#playing && this.#guests.size === 0) {
      this.#part(this.#barred);

      return;
    }

    this.#seated.forEach(({ line }) => this.#say(line, { say: "still" }));

    if (this.#expected.length > 0 && now > this.#expires) {
      this.#expected = [];
      this.#gather();
    }

    this.#yield(now);

    if (this.#kind) {
      this.#pace(this.#kind, now);
    }

    // The others were told of who's in the run as it was noted.
    if (!this.#parted && aboardOf(this.#present) !== aboardOf(this.#members)) {
      this.#gather();
    }
  }

  /**
   * Moves strangers along, who have no one to press start: the next run starts by itself, hosted by whoever's
   * device can take on the most.
   *
   * @param kind What brought them together
   * @param now When it is
   */
  #pace(kind: TQuickKind, now: number): void {
    const shut = this.#playing !== null && (this.#shut === true || now > this.#startedAt + STRANGERS.open);

    // A run that was taken over may be shut already, by whoever hosted it before.
    if (shut !== this.#shut && (shut || !this.#playing) && this.#door.say({ say: "shut", shut })) {
      this.#shut = shut;
    }

    if (this.#playing) {
      return;
    }

    const players = this.#present.length;
    const setup = quickSetup(kind, players, this.#run);
    const waits = quickWait(players, now < this.#restedAt + STRANGERS.open) * 1000;
    const startsAt = players < MATCH.players ? null : Math.min(this.#startsAt ?? Infinity, now + waits);

    if (startsAt !== this.#startsAt || setup.mode !== this.#setup.mode || setup.match.pairing !== this.#setup.match.pairing) {
      this.#startsAt = startsAt;
      this.#setup = setup;
      this.#gather();
    }

    if (startsAt === null || this.#expected.length > 0) {
      return;
    }

    const [strongest] = this.#strongest;

    if (startsAt - now < STRANGERS.handOver && strongest && strongest.power > this.#needs.power * STRANGERS.stronger && this.#handed !== this.#run) {
      this.#handed = this.#run;
      this.#door.say({ say: "hand", to: strongest.peer });
    }
    else if (now >= startsAt) {
      this.start();
    }
  }

  /**
   * Keeps an eye on the host, as their guest.
   *
   * @param now When it is
   */
  #watch(now: number): void {
    const line = this.#host?.line;

    if (this.#seeking) {
      this.#pursue(now);
    }
    else if (line) {
      const quiet = Math.min(line.silence, now - this.#woke);

      if (quiet > (this.#playing && this.#party?.ready ? TOUCH.quiet.run : TOUCH.quiet.room)) {
        this.#lose(true);
      }
      // Strangers go into whichever run is on as they come, or as soon as it can be come into.
      else if (this.#kind && this.#playing && !this.#party && !this.#rejoins && now > this.#askedAt + STRANGERS.join) {
        this.#askedAt = now;
        this.join();
      }
    }
  }

  /**
   * Connects to someone the service introduces.
   *
   * @param peer Their number in the room
   * @param how What helps the two connect, and whether they're strangers
   */
  #meet(peer: number, how: Pick<TRtcNeeds, "ice" | "strangers">): void {
    const hosting = this.#hosting;
    const before = hosting ? this.#guests.get(peer) : this.#host;
    const other: TOther = { peer, since: performance.now(), link: null, line: null, seat: null, who: "", coming: false, profile: null, power: 0 };

    // Word of someone who hosted before may come late.
    if (this.#parted || (!hosting && peer !== this.#hostPeer)) {
      return;
    }

    if (hosting) {
      this.#guests.set(peer, other);
    }
    else {
      this.#host = other;
    }

    this.#drop(before);
    other.link = this.#means.dial({
      ...how,
      calls: !hosting,
      signal: data => this.#door.say({ say: "signal", to: peer, data }),
      opened: () => this.#connected(other),
      failed: () => this.#closed(other, true),
    });
  }

  /**
   * Checks whether someone is still who this player is connected to, or about to be, rather than was.
   *
   * @param other Who
   * @returns Whether they are
   */
  #knows(other: TOther): boolean {
    return this.#hosting ? this.#guests.get(other.peer) === other : this.#host === other;
  }

  /**
   * Starts talking to someone now that there's a connection.
   *
   * @param other Who
   */
  #connected(other: TOther): void {
    if (!other.link || !this.#knows(other)) {
      return;
    }

    const line = new Line(other.link, this.#hosting ? RULES.fromGuest : RULES.fromHost);

    other.line = line;
    line.on(TALKS.lobby, reader => this.#knows(other) && this.#hear(other, reader));
    line.whenClosed(() => this.#closed(other, false));

    if (this.#hosting) {
      // Someone who never says who they are only takes up room.
      setTimeout(() => other.seat === null && line.close(), RULES.greeting);
    }
    else {
      this.#greet(line, other.peer);
    }
  }

  /**
   * Tells the host who this player is, and what they bring.
   *
   * @param line The connection to them
   * @param peer Their number
   */
  #greet(line: Line, peer: number): void {
    this.#say(line, { say: "hello", who: this.#needs.who(this.#code ?? "", peer), profile: sentProfile(this.#profile), power: this.#needs.power });
  }

  /**
   * Notes that the connection to someone ended, or came to nothing.
   *
   * @param other Who
   * @param failed Whether it came to nothing, for which a player who isn't in the room yet won't get in
   */
  #closed(other: TOther, failed: boolean): void {
    if (this.#hosting) {
      this.#goneFor(other);
    }
    else if (this.#host === other) {
      // A host whose page is loaded again just as someone comes in is back in a moment.
      if (this.#welcomed || !failed) {
        this.#lose(true);
      }
      else {
        this.#part("blocked");
      }
    }
  }

  /**
   * Lets the service know that this player knows the room, for it to go to them rather than to someone who's only just
   * coming in.
   */
  #vouch(): void {
    if (this.#welcomed) {
      this.#door.say({ say: "met" });
    }
  }

  /**
   * Notes that someone's connection to the service ended. The one to them may be fine without.
   *
   * @param peer Their number in the room
   */
  #gone(peer: number): void {
    if (this.#hosting) {
      const guest = this.#guests.get(peer);
      const awaited = this.#expected.find(member => member.peer === peer);

      if (awaited) {
        this.#expected = this.#expected.filter(member => member !== awaited);
        this.#led?.forgo(awaited.seat);
        this.#gather();
      }

      if (guest?.line === null) {
        guest.link?.close();
      }
    }
    else if (this.#host?.peer === peer && this.#host.line === null) {
      this.#seeking = null;
      this.#lose(true);
    }
  }

  /**
   * Notes that a guest is gone, for now or for good.
   *
   * @param guest The guest
   */
  #goneFor(guest: TOther): void {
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
  #hear(other: TOther, reader: Reader): void {
    const said = readValue(reader, this.#tongue) as TSaid;

    if (this.#hosting) {
      this.#hearGuest(other, said);
    }
    else {
      this.#hearHost(said);
    }
  }

  /**
   * Takes what a guest says.
   *
   * @param guest Who
   * @param said What
   */
  #hearGuest(guest: TOther, said: TSaid): void {
    switch (said.say) {
      case "hello":
        guest.power = Number(said.power);
        this.#welcome(guest, String(said.who).slice(0, RULES.who), readProfile(said.profile));
        break;

      case "join":
        void this.#letIn(guest, said.run);
        break;

      case "bye":
        if (guest.seat !== null) {
          this.#led?.dismiss(guest.seat);
        }

        this.#quit.add(guest.peer);
        guest.line?.close();
        break;

      default:
        break;
    }
  }

  /**
   * Takes the host's word for what the next run is. Among strangers it's never up to anyone, so there only which way
   * they play and who's with whom come from the host, and a next one can't be left with anything else.
   *
   * @param setup What they say
   * @returns It
   * @throws {RangeError} For nonsense
   */
  #setupFrom(setup: TSetup): TSetup {
    const read = readSetup(setup);
    const { mode, car, match: { pairing } } = read;

    return this.#kind === null ? read : { mode, threat: 0, seed: "", match: { ...USUAL_MATCH, pairing }, car, off: [] };
  }

  /**
   * Takes what the host says.
   *
   * @param said What
   * @throws {RangeError} For nonsense
   */
  #hearHost(said: TSaid): void {
    switch (said.say) {
      case "room":
        if (!isSeat(said.here) || !isSeat(said.host) || !Number.isInteger(said.run)) {
          throw new RangeError("The host's room makes no sense");
        }

        this.#here = said.here;
        this.#hostSeat = said.host;
        this.#members = said.members.filter(({ seat, survivor, rank }) => isSeat(seat) && Object.hasOwn(SURVIVORS, survivor) && Number.isInteger(rank));
        this.#crew = new Map(said.crew.filter(([, seat]) => isSeat(seat)));
        this.#quit = new Set(said.quit.filter(Number.isInteger));
        this.#setup = this.#setupFrom(said.setup);
        this.#playing = said.playing !== null && Object.hasOwn(MODES, said.playing) ? said.playing : null;
        this.#startsAt = typeof said.startsIn === "number" ? performance.now() + said.startsIn * 1000 : null;
        this.#seeking = null;

        if (!this.#welcomed) {
          this.#welcomed = true;
          this.#vouch();
        }

        // It's over before they were let in.
        if (!this.#playing && this.#party instanceof GuestParty && !this.#party.ready) {
          this.#end();
        }

        this.#comeBack(said.run);
        this.#run = said.run;
        this.#gather();
        break;

      case "start":
        this.#follow(said);
        break;

      // The run they'd have gone back into is as good as over.
      case "late":
        if (this.#rejoins) {
          this.#rejoins = false;
          this.#end();
        }

        break;

      case "bye":
        this.#lose(false, "over");
        break;

      default:
        break;
    }
  }

  /**
   * Notes who's in the room this player hosts, and who's on the run, or dropped out of it.
   *
   * @param members Everyone in it
   */
  #note(members: readonly TMember[]): void {
    // Someone else may have the seat of one who dropped out by now.
    const left = [...(this.#playing ? this.#crew : [])].filter(([peer, seat]) => !members.some(member => member.seat === seat && member.peer !== peer));

    const aboard = seatsOf(members.filter(member => member.aboard));

    this.#crew = new Map([...left, ...aboard]);
    aboard.forEach(([peer]) => this.#quit.delete(peer));
    this.#members = members;
  }

  /**
   * Goes back into the run this player was on as the host was lost, if it's still on.
   *
   * @param run The number of the run that's on, or of the last there was
   */
  #comeBack(run: number): void {
    const party = this.#party;
    const line = this.#host?.line;

    if (!line || !this.#rejoins) {
      return;
    }

    if (this.#playing && run === this.#run) {
      // What this device decided for itself since isn't what became of the run.
      this.#say(line, { say: "join", run: party instanceof GuestParty && party.ready && party.here === this.#here ? run : null });
    }
    else {
      this.#rejoins = false;
      this.#end();
    }
  }

  /**
   * Seats a guest who said who they are, or notes that they play as someone else now.
   *
   * @param guest The guest
   * @param who What tells them from anyone else
   * @param profile What they bring
   */
  #welcome(guest: TOther, who: string, profile: TProfile): void {
    // One who dropped out may be back before their old connection is found to be gone.
    [...this.#guests.values()].filter(other => other !== guest && other.seat !== null && other.who === who).forEach(({ line }) => line?.close());
    guest.who = who;
    guest.profile = profile;
    guest.seat ??= this.#seatFor(who, guest.peer);

    const { peer, seat } = guest;

    if (seat === null) {
      guest.line?.close();
    }
    else {
      this.#seats.set(who, seat);
      this.#expected = this.#expected.filter(member => member.peer !== peer);

      if (this.#crew.get(peer) === seat) {
        this.#led?.recognize(seat, who);
      }
    }

    this.#gather();
  }

  /**
   * Finds a seat for someone who comes in.
   *
   * @param who What tells them from anyone else
   * @param peer Their number in the room
   * @returns The one they had before if it's free, or else one no one had, or else any that's free
   */
  #seatFor(who: string, peer: number): number | null {
    const taken = new Set([
      this.#here,
      ...[...this.#guests.values()].map(({ seat }) => seat),
      ...this.#expected.filter(member => member.peer !== peer).map(({ seat }) => seat),
    ]);
    const free = Array.from({ length: ROOM_SEATS }, (_, seat) => seat).filter(seat => !taken.has(seat));
    const had = this.#seats.get(who) ?? this.#peers.get(peer);
    const others = new Set([...this.#seats.values(), ...this.#peers.values()]);

    return free.find(seat => seat === had) ?? free.find(seat => !others.has(seat)) ?? free[0] ?? null;
  }

  /**
   * Lets a guest into the run that's on.
   *
   * @param guest Who
   * @param run The run that's still there on their device, if any
   * @returns Once they're told how to come in, or that they can't
   */
  async #letIn(guest: TOther, run: number | null): Promise<void> {
    const { seat, who, profile, line } = guest;
    const party = this.#led;
    const town = this.#town;

    if (seat === null || !profile || !line?.open || guest.coming) {
      return;
    }

    guest.coming = true;

    const admitted = this.#playing && party && town ? await party.admit({ seat, who, profile: broughtTo(town.setup, profile), line }) : null;

    guest.coming = false;

    if (admitted && town && party && this.#party === party && this.#playing) {
      const { back, profiles } = admitted;

      this.#say(line, { say: "start", late: true, again: back && run === this.#run, run: this.#run, here: seat, ...town, profiles: profiles.map(brought => brought && sentProfile(brought)), pool: sentStock(party.pool) });
    }
    else {
      // They hear how the room is by now, and can try again.
      this.#say(line, { say: "late" });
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
      this.#greet(this.#host.line, this.#host.peer);
    }
  }

  /**
   * Asks the host to be let into the run that's on.
   */
  join(): void {
    if (this.#host?.line && this.#playing) {
      this.#say(this.#host.line, { say: "join", run: null });
    }
  }

  /**
   * Changes what the next run is, which only the host does, and among strangers nobody.
   *
   * @param setup What it is
   */
  plan(setup: TSetup): void {
    if (this.#hosting && !this.#kind) {
      this.#setup = readSetup(setup);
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
    const { mode, threat, match, car, off } = setup;
    const seed = seedOf(setup.seed) ?? randomSeed();
    const players = seated.length + 1;

    // There's no match without anyone to play against.
    if (isVersus(mode) && players < MATCH.players) {
      return;
    }

    this.#run += 1;
    this.#playing = mode;
    this.#startsAt = null;
    this.#startedAt = performance.now();
    this.#crew = new Map(seatsOf(seated));
    this.#quit.clear();
    this.#expected = [];

    this.#led?.end();

    const own = Array.from({ length: this.#here + 1 }, (_, seat) => (seat === this.#here ? broughtTo(setup, this.#profile) : null));
    const party = new HostParty({ run: this.#run, here: this.#here, profiles: own, guests: seated.map(comer => ({ ...comer, profile: broughtTo(setup, comer.profile) })) }, this.#tongue);
    const town = { seed: seed.text, setup, players };
    const profiles = party.profiles.map(profile => profile && sentProfile(profile));

    this.#party = party;
    this.#town = town;
    seated.forEach(({ line, seat }) => this.#say(line, { say: "start", late: false, again: false, run: this.#run, here: seat, ...town, profiles, pool: sentStock(party.pool) }));
    this.#gather();
    this.#needs.start({ party, seed, mode, threat, match: { ...match, players }, car, off: inPlay(off, mode) });
  }

  /**
   * Goes into a run the host starts, or on with the one that's still here.
   *
   * @param said What the host says of it
   * @throws {RangeError} For nonsense
   */
  #follow(said: Extract<TSaid, { say: "start" }>): void {
    const { run, here, late, players } = said;
    const profiles = said.profiles.map(profile => profile && readProfile(profile));
    const setup = this.#setupFrom(said.setup);
    const { mode, threat, match, car, off } = setup;
    // It ends up in everyone's records.
    const seed = seedOf(said.seed.slice(0, TYPED_SEED_LENGTH));
    const line = this.#host?.line;
    const before = this.#party;

    // Nobody gets to name a town for strangers to read.
    if (this.#kind !== null && !isRolled(said.seed)) {
      throw new RangeError("The host rolled no town there could be");
    }

    if (!line || !seed || !isSeat(here) || !Number.isInteger(run) || !profiles[here] || profiles.length > ROOM_SEATS || !Number.isInteger(players) || players < 1 || players > ROOM_SEATS) {
      throw new RangeError("The host starts no run there can be");
    }

    const again = said.again === true && before instanceof GuestParty && before.here === here && run === this.#run;
    // Come apart from the host's, the run here is let go of, and they go into it anew.
    const astray = (): void => this.#say(line, { say: "join", run: null });
    const party = new GuestParty({ run, here, late, again, astray, profiles, pool: readStock(said.pool) }, line, this.#tongue);

    this.#here = here;
    this.#run = run;
    this.#playing = mode;
    this.#startsAt = null;
    this.#startedAt = again ? this.#startedAt : performance.now();
    this.#rejoins = false;
    this.#party = party;
    this.#town = { seed: seed.text, setup, players };
    this.#gather();

    if (again) {
      this.#needs.carryOn(party);
    }
    else {
      this.#needs.start({ party, seed, mode, threat, match: { ...match, players }, car, off: inPlay(off, mode) });
    }
  }

  /**
   * Notes that the run is over, and the room is free for the next.
   */
  rest(): void {
    this.#led?.end();
    this.#playing = null;
    this.#party = null;
    this.#rejoins = false;
    this.#restedAt = performance.now();
    this.#gather();
  }

  /**
   * Hands hosting on when no one's at this device anymore, or the run stands still on it, to one that plays along.
   * Friends who gather in a room wait for each other.
   *
   * @param now The time now
   */
  #yield(now: number): void {
    const led = this.#playing ? this.#led : null;
    const gone = this.#hiddenAt !== null && now > this.#hiddenAt + TOUCH.hidden;

    if (now < this.#yieldedAt + TOUCH.yield || !(led ? gone || led.stood > TOUCH.stood : gone && this.#kind && !this.#playing)) {
      return;
    }

    const heir = this.#strongest.find(({ seat }) => !led || (led.aboard(seat) && led.silence(seat) < TOUCH.tick));

    if (heir) {
      this.#yieldedAt = now;
      this.#door.say({ say: "hand", to: heir.peer });
    }
  }

  /**
   * Has word that the player's page went out of sight, or came back into it. No one plays behind a hidden page, and
   * a browser may slow it down or stop it at any time, so hosting is handed on after a while of that.
   *
   * @param hidden Whether it's out of sight
   */
  hide(hidden: boolean): void {
    this.#hiddenAt = hidden ? performance.now() : null;
  }

  /**
   * Leaves the room, which goes on without them: a host hands it to one of the others.
   *
   * @param slips Whether it's only that the page is closed or loaded again, and they may be back in a moment
   */
  leave(slips = false): void {
    if (this.#parted) {
      return;
    }

    if (this.#hosting) {
      const heirs = this.#strongest;
      const heir = heirs.find(({ seat }) => this.#led?.aboard(seat)) ?? heirs[0];

      this.#door.say({ say: "leave", to: heir?.peer ?? null, slips });
      heirs.forEach(({ line }) => this.#say(line, { say: "bye" }));
    }
    else {
      if (!slips) {
        this.#door.say({ say: "leave", to: null, slips: false });
      }

      if (this.#host?.line) {
        this.#say(this.#host.line, { say: "bye" });
      }
    }

    this.#close();
    // What was said last goes out before the connection does.
    setTimeout(() => this.#hangUp(), 200);
  }

  /**
   * Is done with the room.
   */
  #close(): void {
    this.#parted = true;
    clearInterval(this.#timer);
    this.#door.close();
  }

  /**
   * Hangs up on everyone.
   */
  #hangUp(): void {
    [...this.#guests.values(), this.#host].forEach(other => this.#drop(other));
  }

  /**
   * Lets it be known that they're not in the room anymore.
   *
   * @param why Why
   */
  #part(why: TParting): void {
    if (!this.#parted) {
      this.#close();
      this.#hangUp();
      this.#needs.parted(why);
    }
  }
}
