import type { TNullable } from "@eoussama/core";

import type { TWayIn } from "../net/rooms";
import type { TQuickKind } from "../net/rooms-protocol";
import type { Session, TGathering, TParting, TSetup } from "../net/session";
import type { TCompany, TMuster } from "./company";
import type { TProfile } from "./seat";

import { tryCatch } from "@eoussama/core";

import { version } from "../../package.json";
import { USUAL_CAR } from "../content/vehicles";
import { USUAL_MATCH } from "../content/versus";
import { quickSetup } from "../core/quick";
import { DEV } from "../dev";
import { touchScreen } from "../input/touch-screen";
import { ROOMS_URL } from "./rooms-url";
import { keepRoom, keptRoom, whoFor } from "./storage-keys";



/**
 * How long a player among strangers can do nothing at all, in seconds: before they're told of it, and before they're
 * out.
 */
export const IDLE = { told: 45, out: 75 } as const;

/**
 * Why a player is no longer in a room, or on a run with the others: what the room or the way there says, that what
 * a run needs wouldn't load, that it ended while they were away from it, or that they didn't play.
 */
export type TApart = TParting | "art" | "ended" | "idle";

/**
 * How much a device can take on by what it says of itself: as many cores as make a difference to the game, which
 * a phone or tablet gets half as much out of.
 *
 * @returns A number to hold against other devices'
 */
function powerHere(): number {
  return Math.min(12, navigator.hardwareConcurrency || 4) * (touchScreen() ? 0.5 : 1);
}

/**
 * What the game does with a room.
 */
export interface TTogetherNeeds {
  /** Whom the player plays as, with what they bring */
  readonly profile: () => TProfile;
  /** Something about the room changed: who's in it, what they're about to play, or that there's one at all */
  readonly changed: () => void;
  /** A run starts, for everyone in it */
  readonly start: (muster: TMuster) => void;
  /** The run the player is on goes on in place, decided by another device from now on, or by this one */
  readonly carryOn: (party: TCompany) => void;
  /** The run the player was on ended while they were away from it */
  readonly ended: () => void;
  /** They're out of the room without having asked for it */
  readonly parted: (why: TApart) => void;
}

/**
 * The room the player is in with others, if any. What connects them is only loaded once they ask for one.
 */
export class Together {
  readonly #needs: TTogetherNeeds;

  /**
   * What the player last asked for, whose answer no longer matters once they've asked for something else.
   */
  #asked: TNullable<object> = null;
  #session: TNullable<Session> = null;
  #gathering: TNullable<TGathering> = null;
  #waits = false;
  #why: TNullable<TApart> = null;
  /** What the player looks for strangers to play, or `null` among friends */
  #meeting: TNullable<TQuickKind> = null;
  /** Has a player whose page is out of sight for long leave strangers to themselves */
  #leaving: ReturnType<typeof setTimeout> | undefined;
  /** Whether strangers can be brought together, or `null` until the service has said */
  #quick: TNullable<boolean> = null;

  /**
   * Starts out in no room.
   *
   * @param needs What the game does with a room
   */
  constructor(needs: TTogetherNeeds) {
    this.#needs = needs;
  }

  /**
   * Whether this build can bring players together at all.
   *
   * @returns Whether it can
   */
  get able(): boolean {
    return ROOMS_URL !== null;
  }

  /**
   * Whether the service brings strangers together, which it needs a relay for: they never see each other's
   * addresses. Taken for a yes until the service says otherwise, so the menu's lines don't move just as someone goes
   * to press one: it turns them away itself if it can't.
   *
   * @returns Whether it does, as far as is known by now
   */
  get quick(): boolean {
    return this.#quick !== false;
  }

  /**
   * Finds out what the service can do, the first time the player looks for someone to play with. The menu goes by it
   * from the next time they look.
   */
  look(): void {
    if (this.#quick === null && ROOMS_URL !== null) {
      void tryCatch(async () => (await fetch(new URL("/v1/about", ROOMS_URL?.replace(/^ws/, "http")))).json()).then(([failed, about]) => {
        // Asked again the next time they look, should it be out of reach for now.
        this.#quick = failed ? null : (about as { readonly quick?: unknown } | null)?.quick === true;
      });
    }
  }

  /**
   * What the player is with strangers for, or looks for some to play.
   *
   * @returns It, or `null` among friends or on their own
   */
  get meeting(): TNullable<TQuickKind> {
    return this.#meeting;
  }

  /**
   * Whether the player's way into the room waits for its host, who isn't there right now.
   *
   * @returns Whether it does
   */
  get waits(): boolean {
    return this.#waits;
  }

  /**
   * Whether the player is in a room, or on their way into one.
   *
   * @returns Whether they are
   */
  get here(): boolean {
    return this.#asked !== null;
  }

  /**
   * Who's in the room and what they're about to play.
   *
   * @returns The room, or `null` while there's none, or they're still on their way in
   */
  get gathering(): TNullable<TGathering> {
    return this.#gathering && this.#gathering.members.length > 0 ? this.#gathering : null;
  }

  /**
   * Why the player is out of the last room they were in.
   *
   * @returns Why, or `null` when they left it themselves
   */
  get why(): TNullable<TApart> {
    return this.#why;
  }

  /**
   * Opens a room of the player's own.
   *
   * @param setup What they're to play, at first
   */
  open(setup: TSetup): void {
    void this.#enter({ by: "opening" }, setup);
  }

  /**
   * Goes into another player's room.
   *
   * @param code The room's code
   */
  join(code: string): void {
    void this.#enter({ by: "code", code }, { mode: "survival", threat: 0, seed: "", match: USUAL_MATCH, car: USUAL_CAR, off: [] });
  }

  /**
   * Goes wherever strangers wait for someone to play with.
   *
   * @param kind Whether to play together or against each other
   */
  meet(kind: TQuickKind): void {
    void this.#enter({ by: "quick", kind }, quickSetup(kind, 1, 0));
  }

  /**
   * Goes back to the strangers the player was with as the page was loaded again, if they were with any.
   *
   * @returns Whether they were
   */
  resume(): boolean {
    const kind = keptRoom()?.kind ?? null;

    if (this.able && kind) {
      this.meet(kind);
    }

    return this.able && kind !== null;
  }

  /**
   * Goes into a room, out of any they were in.
   *
   * @param way How they get in
   * @param setup What's to be played there, which another player's room says itself
   * @returns Once they're on their way in
   */
  async #enter(way: TWayIn, setup: TSetup): Promise<void> {
    const asked = {};
    const kept = keptRoom();
    const kind = way.by === "quick" ? way.kind : null;
    // As who they were in it, should it be the one they were in.
    const key = kept && way.by !== "opening" && kept.kind === kind && (way.by === "quick" || way.code === kept.code) ? kept : null;

    this.leave();
    this.#asked = asked;
    this.#meeting = kind;
    this.#why = null;
    this.#needs.changed();

    const [failed, net] = await tryCatch(async () => import("../net/session"));

    if (this.#asked !== asked) {
      return;
    }

    if (failed || !net || ROOMS_URL === null) {
      this.part("unreachable");

      return;
    }

    this.#session = new net.Session(way, key, {
      base: ROOMS_URL,
      // Dev mode bends the rules, so only others in it too can come along.
      version: `${version}${DEV.on ? "-dev" : ""}`,
      who: whoFor,
      power: powerHere(),
      profile: this.#needs.profile(),
      setup,
      kept: room => this.#asked === asked && keepRoom({ ...room, kind, at: Date.now() }),
      changed: (gathering) => {
        if (this.#asked === asked) {
          this.#gathering = gathering;
          this.#needs.changed();
        }
      },
      waits: () => {
        if (this.#asked === asked) {
          this.#waits = true;
          this.#needs.changed();
        }
      },
      start: (muster) => {
        if (this.#asked === asked) {
          this.#needs.start(muster);
        }
      },
      carryOn: (party) => {
        if (this.#asked === asked) {
          this.#needs.carryOn(party);
        }
      },
      ended: () => {
        if (this.#asked === asked) {
          this.#needs.ended();
        }
      },
      parted: (why) => {
        if (this.#asked === asked) {
          this.part(why);
        }
      },
    });
  }

  /**
   * Tells the room whom the player plays as, after they picked someone else or unlocked something.
   */
  play(): void {
    this.#session?.play(this.#needs.profile());
  }

  /**
   * Changes what the room is about to play, which only its host does.
   *
   * @param setup What
   */
  plan(setup: TSetup): void {
    this.#session?.plan(setup);
  }

  /**
   * Starts the run for everyone in the room, which only its host does.
   */
  start(): void {
    this.#session?.start();
  }

  /**
   * Asks to go into the run the others are on, which only its guests do.
   */
  jumpIn(): void {
    this.#session?.join();
  }

  /**
   * Tells the room its run is over.
   */
  rest(): void {
    this.#session?.rest();
  }

  /**
   * Leaves the room, which goes on for whoever else is in it.
   */
  leave(): void {
    this.#session?.leave();
    this.#clear();
    keepRoom(null);
  }

  /**
   * Has word that the player's page went out of sight, or came back into it. One no one comes back to for long isn't
   * kept among strangers, who'd play a run short.
   *
   * @param hidden Whether it's out of sight
   */
  hide(hidden: boolean): void {
    clearTimeout(this.#leaving);
    this.#session?.hide(hidden);

    if (hidden && this.#meeting) {
      this.#leaving = setTimeout(() => this.part("idle"), IDLE.out * 1000);
    }
  }

  /**
   * Leaves the room as the page is closed, or is loaded again, with what gets the player back in kept.
   */
  slip(): void {
    const kept = keptRoom();

    this.#session?.leave(true);
    this.#clear();

    if (kept) {
      keepRoom({ ...kept, at: Date.now() });
    }
  }

  /**
   * Takes the player out of the room, telling why.
   *
   * @param why Why
   */
  part(why: TApart): void {
    this.leave();
    this.#why = why;
    this.#needs.parted(why);
  }

  /**
   * Forgets the room.
   */
  #clear(): void {
    clearTimeout(this.#leaving);
    this.#asked = null;
    this.#meeting = null;
    this.#session = null;
    this.#gathering = null;
    this.#waits = false;
  }
}
