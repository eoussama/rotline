import type { TNullable } from "@eoussama/core";
import type { TFeatureId } from "../content/features";
import type { TModeId } from "../content/modes";
import type { TVehicleId } from "../content/vehicles";
import type { TMatchPlan } from "../content/versus";
import type { TZombieKind } from "../content/zombies";
import type { TStock } from "../core/armory";
import type { TSeed } from "../core/seed";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TCue, TFlight } from "./cues";
import type { Driving } from "./driving";
import type { Horde } from "./horde";
import type { TPetLook, TPlayerLook } from "./looks";
import type { TRunLedger } from "./run-ledger";
import type { Seat, TOrder, TProfile } from "./seat";



/**
 * What a player other than the one at this device asks for over a frame, and what their screen shows.
 */
export interface TAsk {
  /** What they ask for, a stretch at a time and in order: none when there's no word from them */
  readonly orders: readonly TOrder[];
  /** What their screen shows, in world units */
  readonly view: TBox;
}

/**
 * The game a company plays in, as far as it has to do with it.
 */
export interface TStage {
  readonly turn: Turn;
  /** Everyone's seats, the one of this device's player among them */
  readonly seats: readonly Seat[];
  readonly horde: Horde;
  /** The cars people get into */
  readonly driving: Driving;
  /** All that's told of the town and the run: to everyone, and to each player alone */
  readonly ledger: TRunLedger;
  /** Finds how fast the world goes by a player's clock, from 0 to 1, which bullet time and slow motion bring down */
  readonly speed: () => number;
  /** Finds whether the run is over, and there's nothing more to tell of it */
  readonly over: () => boolean;
  /** Finds how much health a kind of zombie has when it's whole */
  readonly healthOf: (kind: TZombieKind) => number;
  /** Shows something that happened, as another device tells it */
  readonly play: (cue: TCue | TFlight) => void;
  /** Shows a player who plays on another device as they were told of */
  readonly show: (look: TPlayerLook, seconds: number) => void;
  /** Shows what those who came along with this device's player are up to, as they were told of */
  readonly heel: (looks: readonly TPetLook[], seconds: number) => void;
  /** Moves the player whose turn it is somewhere near, around whatever is in the way, and tells where they came to stand */
  readonly nudge: (to: TVec) => TVec;
  /** Has the screen be where this device's player is at once, as they were moved far */
  readonly leapt: () => void;
  /** Starts this device's player off in a run that was on already, once all of it was told */
  readonly entered: () => void;
  /** Whether the town is as far as it was told to grow */
  readonly settled: () => boolean;
  /**
   * Readies a seat in a run that's on for someone who comes into it. Until they're there, no one sees them.
   *
   * @param seat Which
   * @param profile What they bring
   * @param anew Whether they start out in the run, and don't go on as they were
   * @param still Whether they're still coming, asked once what they look like has loaded
   * @returns Whether they can come in: not into a run that's as good as over
   */
  readonly admit: (seat: number, profile: TProfile, anew: boolean, still: () => boolean) => Promise<boolean>;
}

/**
 * What a run waits for, standing still meanwhile: a way back to whoever decides it, or, with someone else
 * deciding it from now on, everyone's way back to them.
 */
export type THold = "apart" | "gathering";

/**
 * Everyone who plays a run together.
 */
interface TParty {
  /** Which seat this device's player has */
  readonly here: number;
  /** Whether others play on devices of their own, so the world goes on whatever this one's player is at */
  readonly live: boolean;
  /** What each player brings to the run, by seat, with nothing where no one sits */
  readonly profiles: readonly TNullable<TProfile>[];
  /** What the town holds: whatever any of those who began the run has unlocked */
  readonly pool: TStock;
  /** Called as each run begins, with everyone seated in it */
  readonly begin: (stage: TStage) => void;
  /** Whether everyone's there and the run can go on, or for a guest, whether they've been told of it yet */
  readonly ready: boolean;
  /** What the run waits for, or `null` while it goes on */
  readonly held: TNullable<THold>;
  /**
   * Tells how long there has been no word of what a player does, or for a guest, from the host who tells of everyone.
   *
   * @param seat Their seat
   * @returns How long, in milliseconds, or `Infinity` once they're gone for good
   */
  readonly silence: (seat: number) => number;
}

/**
 * Others in the run whose orders come to this device, which decides what comes of them: stand-ins, or players
 * on devices of their own.
 */
export interface THostParty extends TParty {
  /** Whether no one else is there, nor on their way, so the run can wait for the player */
  readonly alone: boolean;
  readonly follows: false;
  /**
   * Checks whether a player is there to play on, and not on their way in, gone, or silent for long.
   *
   * @param seat Their seat
   * @returns Whether they are
   */
  readonly there: (seat: number) => boolean;
  /**
   * Finds what one of the others does this frame.
   *
   * @param seat Their seat
   * @param own The frame time by the players' own clocks
   * @param seconds The frame time by the world's
   * @returns What they ask for, and what their screen shows
   */
  readonly ask: (seat: Seat, own: number, seconds: number) => TAsk;
  /**
   * Tells the others of something that happened, for their screens and speakers: a cue, or a shot or something
   * thrown on its way.
   */
  readonly tell: (cue: TCue | TFlight) => void;
  /** Called at each frame's end, with all that came of it decided */
  readonly report: () => void;
}

/**
 * A run another device decides, which this one's player is in too.
 */
export interface TGuestParty extends TParty {
  readonly follows: true;
  /** Whether they come into a run that's on */
  readonly late: boolean;
  /**
   * Shows the game as it was told of for this moment.
   *
   * @param own The frame time by the player's own clock
   * @returns How fast the world goes, from 0 to 1, or `null` with nothing told yet
   */
  readonly heed: (own: number) => TNullable<number>;
  /**
   * Numbers what this device's player asks for, and rounds it off to just what the host will make of it.
   *
   * @param order What they ask for
   * @returns It, as both ends take it
   */
  readonly order: (order: TOrder) => TOrder;
  /** Called once it was carried out here too, to send it on its way */
  readonly sent: () => void;
}

/**
 * The company a run is played in.
 */
export type TCompany = THostParty | TGuestParty;

/**
 * A run with others that's about to start, the same on everyone's device.
 */
export interface TMuster {
  readonly party: TCompany;
  /** The town it's played in */
  readonly seed: TSeed;
  readonly mode: TModeId;
  /** The tier of threat it's played at, 0 for none */
  readonly threat: number;
  /** What was settled for a match, which means nothing to a run */
  readonly match: TMatchPlan;
  /** The car a race is run in */
  readonly car: TVehicleId;
  /** What's left out of it */
  readonly off: readonly TFeatureId[];
}
