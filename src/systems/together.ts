import type { TNullable } from "@eoussama/core";

import type { Session, TGathering, TParting, TSetup } from "../net/session";
import type { TMuster } from "./company";
import type { TProfile } from "./seat";

import { tryCatch } from "@eoussama/core";

import { version } from "../../package.json";
import { USUAL_MATCH } from "../content/versus";
import { DEV } from "../dev";
import { ROOMS_URL } from "./rooms-url";
import { whoHere } from "./storage-keys";



/**
 * Why a player is no longer in a room: what the room or the way there says, or that what a run needs wouldn't load.
 */
export type TApart = TParting | "art";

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
  #why: TNullable<TApart> = null;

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
    void this.#enter(null, setup);
  }

  /**
   * Goes into another player's room.
   *
   * @param code The room's code
   */
  join(code: string): void {
    void this.#enter(code, { mode: "survival", threat: 0, seed: "", match: USUAL_MATCH });
  }

  /**
   * Goes into a room, out of any they were in.
   *
   * @param code The room's code, or `null` to open one
   * @param setup What's to be played there, which another player's room says itself
   * @returns Once they're on their way in
   */
  async #enter(code: TNullable<string>, setup: TSetup): Promise<void> {
    const asked = {};

    this.leave();
    this.#asked = asked;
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

    this.#session = new net.Session(code, {
      base: ROOMS_URL,
      // Dev mode bends the rules, so only others in it too can come along.
      version: `${version}${DEV.on ? "-dev" : ""}`,
      who: whoHere(),
      profile: this.#needs.profile(),
      setup,
      changed: (gathering) => {
        if (this.#asked === asked) {
          this.#gathering = gathering;
          this.#needs.changed();
        }
      },
      start: (muster) => {
        if (this.#asked === asked) {
          this.#needs.start(muster);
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
   * Leaves the room, which closes it when it's the player's own.
   */
  leave(): void {
    this.#session?.leave();
    this.#clear();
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
    this.#asked = null;
    this.#session = null;
    this.#gathering = null;
  }
}
