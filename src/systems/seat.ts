import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TArmoryItem } from "../content/armory";
import type { TBoonId, TMilestoneId } from "../content/milestones";
import type { TSurvivorId } from "../content/survivors";
import type { TTaskSpec } from "../content/tasks";
import type { TStock } from "../core/armory";
import type { TStanding } from "../core/downs";
import type { TGaragePick } from "../core/garage";
import type { TBenchPick, TLoadout } from "../core/loadout";
import type { TTally } from "../core/progress";
import type { TRunStats } from "../core/run-stats";
import type { TScore } from "../core/scoring";
import type { TSpecial } from "../core/special";
import type { TOffer } from "../core/stations";
import type { TTeamCall } from "../core/team-call";
import type { TBox, TVec } from "../core/vec";
import type { TAction, TFrameInput } from "../input/player-input";
import type { Ability } from "./ability";
import type { Arsenal } from "./arsenal";
import type { TBarricadeInReach } from "./barricades";
import type { TGrip, TMendInReach } from "./building";
import type { TCarryInReach } from "./carrying";
import type { TDefenseInReach } from "./defenses";
import type { TMateInReach } from "./downs";
import type { TRideInReach } from "./driving";
import type { TGetawayInReach } from "./getaway";
import type { Goals } from "./goals";
import type { TBoxInReach } from "./mystery-box";
import type { Pack } from "./pack";
import type { PerkKit } from "./perk-kit";
import type { TPerkInReach } from "./perk-machines";
import type { TFittings } from "./spent";
import type { TStationInReach } from "./stations";
import type { TTrapInReach } from "./traps";

import { FULL_STOCK } from "../core/armory";
import { dayOf } from "../core/daily";
import { UP } from "../core/downs";
import { createStats } from "../core/run-stats";
import { createScore } from "../core/scoring";
import { ZERO } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * Something the player can use where they stand: a station, a door or a window.
 */
export type TInReach
  = | ({ readonly kind: "station" } & TStationInReach)
    | TBarricadeInReach
    | ({ readonly kind: "perk" } & TPerkInReach)
    | ({ readonly kind: "box" } & TBoxInReach)
    | ({ readonly kind: "trap" } & TTrapInReach)
    | ({ readonly kind: "carry" } & TCarryInReach)
    | ({ readonly kind: "getaway" } & TGetawayInReach)
    /** A car to get into, or out of, and whether it's pulled up at a repair station */
    | ({ readonly kind: "ride"; readonly bayed?: boolean } & TRideInReach)
    | ({ readonly kind: "fit" } & TRideInReach)
    | ({ readonly kind: "defense" } & TDefenseInReach)
    | ({ readonly kind: "mend" } & TMendInReach)
    | ({ readonly kind: "mate" } & TMateInReach)
    | ({ readonly kind: "ransom" } & Omit<TMateInReach, "seat">)
    /** Back to the last checkpoint of a race, and whether that's worth saying right now: it can be done at any time */
    | { readonly kind: "back"; readonly offer: TOffer; readonly distance: number; readonly view: null; readonly said: boolean };

/**
 * What a player asks for over a frame, or over a stretch of one.
 */
export interface TOrder {
  readonly input: TFrameInput;
  /** The buttons pressed, on any device or the HUD */
  readonly pressed: ReadonlySet<TAction>;
  /** How long it lasts by the player's own clock, which bullet time doesn't slow */
  readonly own: number;
  /** How long it lasts by the world's */
  readonly seconds: number;
  /** What they do about the cards they were dealt, if anything */
  readonly card?: TCardPlay;
  /** Which of the player's orders it is, when another device takes it too: what it rolls comes out the same on both */
  readonly seq?: number;
}

/**
 * A card a player is dealt: what the bench can do for their gun, or a repair station for their car.
 */
export type TCard = TBenchPick | TGaragePick;

/**
 * What a player does about the cards they were dealt: takes one, by its place, has them dealt again, or turns them
 * down.
 */
export type TCardMove = number | "again" | "back";

/**
 * What a player does about one hand of cards. It goes with every order until the device that runs the game answers,
 * which only heeds it for the hand it's about.
 */
export interface TCardPlay {
  readonly hand: number;
  readonly move: TCardMove;
}

/**
 * Nothing asked for at all.
 */
export const STILL: TOrder = {
  input: { move: ZERO, aim: ZERO, target: null, fire: false, meleeHeld: false, dashHeld: false, using: false, pressed: new Set(), pick: null, navigate: 0, adjust: 0, zoom: 0, button: null, device: "keyboard" },
  pressed: new Set(),
  own: 0,
  seconds: 0,
};

/**
 * What a player's own progress brings to a run: who they play as, what they unlocked, and how far they've
 * come with that survivor.
 */
export interface TProfile {
  readonly survivor: TSurvivorId;
  /** Their rank with the survivor, from 1 */
  readonly rank: number;
  readonly boons: ReadonlySet<TBoonId>;
  readonly stock: TStock;
}

/**
 * What one run comes to for one player, from the first round to death. Restarting replaces it whole.
 */
export interface TStint {
  aim: TVec;
  /** The score, which is also what everything is bought with */
  score: TScore;
  /** What the bench rolled, or a repair station can do for the car they're in, while picking one */
  choices: TCard[];
  /** The choice a gamepad or the arrow keys would pick */
  highlighted: number;
  /**
   * What the bench took for the pick being made, given back if it's canceled, or `null` for a cache's free pick, which
   * can't be. A repair station takes nothing until something's picked
   */
  pickPrice: TNullable<number>;
  /** How many times the pick being made was rolled again */
  rerolls: number;
  /** Which of the hands they were dealt they last had */
  hand: number;
  /** The cards dealt and turned down, by the gun and level they were dealt for: asked again, the bench deals the same */
  readonly dealt: Map<string, Pick<TStint, "choices" | "rerolls">>;
  /** The points it started with, which were given rather than earned */
  given: number;
  /** The points they were lent for coming in while the run was on, which no record counts, and the rounds played before they did, which no milestone counts */
  lent: number;
  skipped: number;
  /** What the run banked so far: all of it at its end, and before that whenever the player may be leaving */
  banked: TNullable<TTally>;
  /** What's in the armory that the player could have next but can't yet, until the run has brought the first of it in reach */
  wanted: readonly TArmoryItem[];
  /** What of that waited on something to be done as the run started, to say at its end which of it is */
  asked: readonly TArmoryItem[];
  /** Seconds spent nailing the next board onto a window */
  rebuilding: number;
  /** Seconds the player's death has left to play before the run ends */
  dying: number;
  /** How the run is going, counted as it's played */
  stats: TRunStats;
  /** Its stats as they last counted toward the day's tasks, and as they were last looked at for any done */
  counted: TRunStats;
  checked: TRunStats;
  /** Whether the player had yet to learn the basics as it started, which the guide then shows instead of the line of controls */
  learning: boolean;
  /** The day it's on, which what it earns and does counts toward */
  day: string;
  /** When it was put on the leaderboard, or `null` before the player first fell */
  recordedAt: TNullable<number>;
  /** How long the run had gone on, in seconds, as they got home in a race, or `null` while they haven't */
  homeAt: TNullable<number>;
  /** The day's tasks it finished, and the days in a row it was the first of today to make, for its end */
  readonly tasks: TTaskSpec[];
  streak: TNullable<number>;
  /** The milestones this run reached for the first time */
  reached: TMilestoneId[];
}

/**
 * Creates a fresh stint: no score, and nothing done yet. The loadout lives in the arsenal, which resets
 * alongside.
 *
 * @returns The stint
 */
export function createStint(): TStint {
  const stats = createStats();

  return {
    aim: { x: 0, y: 1 },
    score: createScore(),
    choices: [],
    highlighted: 0,
    pickPrice: null,
    rerolls: 0,
    hand: 0,
    dealt: new Map(),
    given: 0,
    lent: 0,
    skipped: 0,
    banked: null,
    wanted: [],
    asked: [],
    rebuilding: 0,
    dying: SETTINGS.player.deathSeconds,
    stats,
    counted: stats,
    checked: stats,
    learning: false,
    day: dayOf(Date.now()),
    recordedAt: null,
    homeAt: null,
    tasks: [],
    streak: null,
    reached: [],
  };
}

/**
 * What a player brings to a run: them, their weapons and what works on both.
 */
export type TSeatParts = Pick<Seat, "id" | "player" | "arsenal" | "ability" | "perks" | "pack" | "goals" | "hammer">;

/**
 * One player's place in a run, and everything there that's theirs alone. What they share, such as the town,
 * the horde and the round, the scene keeps itself.
 */
export class Seat {
  /** Which seat it is, from 0 */
  readonly id: number;
  readonly player: Player;
  readonly arsenal: Arsenal;
  readonly ability: Ability;
  readonly perks: PerkKit;
  readonly pack: Pack;
  readonly goals: Goals;
  readonly hammer: TGrip;
  /** What they bring from their own progress */
  profile: TProfile = { survivor: "sam", rank: 1, boons: new Set(), stock: FULL_STOCK };
  /** What they ask for this frame, a stretch at a time */
  orders: readonly TOrder[] = [];
  /** All they asked for in the last frame they did, as one */
  asked: TOrder = STILL;
  /** What their screen shows, in world units, which the town grows past and zombies come from out of */
  view: TBox = { left: 0, top: 0, right: 0, bottom: 0 };
  /** What the run under way comes to for them */
  stint: TStint = createStint();
  /** What they could use where they stand */
  inReach: TNullable<TInReach> = null;
  /** Whether no one is there: they left the run, haven't come into it yet, or haven't been heard from in long */
  away = false;
  /** Whether they're up, down or out, which only teammates can tell apart: alone, a fall ends the run */
  standing: TStanding = UP;
  /** The seat of the teammate they're helping up, if any */
  helping: TNullable<number> = null;
  /** How long their car has barely moved for in a race, in seconds */
  stalled = 0;
  /** Whether they'd have the next round start now, which it does once everyone standing would */
  eager = false;

  /** What they're calling to their team */
  calling: TNullable<TTeamCall> = null;

  /** The ability they let go of last, till it's over */
  special: TNullable<TSpecial> = null;

  /** Seconds left to thank whoever got them up */
  grateful = 0;
  /** The seconds left for which everyone knows where they are, having fired in a match, on the device that runs it, and more than none elsewhere while they do */
  loud = 0;
  /** Whether the trigger was held through a throw or a pick-up, so it waits for its release before firing or throwing */
  triggerSpent = false;
  /** Whether the trigger was down last frame, so building tells a fresh pull from one held */
  triggerDown = false;
  /** Which of the loadouts they've had they carry, counted up as it changes, and what it was made of then */
  rev = 0;
  fittings: TNullable<TFittings> = null;
  /** The loadout that was last found out about */
  revised: TNullable<TLoadout> = null;

  /**
   * Seats a player.
   *
   * @param parts What they bring
   */
  constructor(parts: TSeatParts) {
    this.id = parts.id;
    this.player = parts.player;
    this.arsenal = parts.arsenal;
    this.ability = parts.ability;
    this.perks = parts.perks;
    this.pack = parts.pack;
    this.goals = parts.goals;
    this.hammer = parts.hammer;
  }

  /**
   * Puts together all they ask for this frame. With no word from them, they go on holding what they held,
   * and press nothing.
   */
  hear(): void {
    const [first, ...rest] = this.orders;

    this.asked = first
      ? rest.reduce((all, order) => ({ input: order.input, pressed: new Set([...all.pressed, ...order.pressed]), own: all.own + order.own, seconds: all.seconds + order.seconds }), first)
      : { ...STILL, input: this.asked.input };
  }
}
