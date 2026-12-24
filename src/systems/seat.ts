import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TArmoryItem } from "../content/armory";
import type { TMilestoneId } from "../content/milestones";
import type { TTaskSpec } from "../content/tasks";
import type { TBenchPick } from "../core/loadout";
import type { TTally } from "../core/progress";
import type { TRunStats } from "../core/run-stats";
import type { TScore } from "../core/scoring";
import type { TBox, TVec } from "../core/vec";
import type { Ability } from "./ability";
import type { Arsenal } from "./arsenal";
import type { TBarricadeInReach } from "./barricades";
import type { TMendInReach } from "./building";
import type { TCarryInReach } from "./carrying";
import type { Companion } from "./companion";
import type { TDefenseInReach } from "./defenses";
import type { TGetawayInReach } from "./getaway";
import type { Goals } from "./goals";
import type { TBoxInReach } from "./mystery-box";
import type { PerkKit } from "./perk-kit";
import type { TPerkInReach } from "./perk-machines";
import type { TStationInReach } from "./stations";
import type { TTrapInReach } from "./traps";

import { dayOf } from "../core/daily";
import { createStats } from "../core/run-stats";
import { createScore } from "../core/scoring";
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
    | ({ readonly kind: "defense" } & TDefenseInReach)
    | ({ readonly kind: "mend" } & TMendInReach);

/**
 * What one run comes to for one player, from the first round to death. Restarting replaces it whole.
 */
export interface TStint {
  aim: TVec;
  /** The score, which is also what everything is bought with */
  score: TScore;
  /** What the bench rolled, while picking one */
  choices: TBenchPick[];
  /** The choice a gamepad or the arrow keys would pick */
  highlighted: number;
  /** What the bench took for the pick being made, given back if it's cancelled, or `null` for a cache's free pick, which can't be */
  pickPrice: TNullable<number>;
  /** How many times the pick being made was rolled again */
  rerolls: number;
  /** The cards dealt and turned down, by the gun and level they were dealt for: asked again, the bench deals the same */
  readonly dealt: Map<string, Pick<TStint, "choices" | "rerolls">>;
  /** The points it started with, which were given rather than earned */
  given: number;
  /** What the run banked so far: all of it at its end, and before that whenever the player may be leaving */
  banked: TNullable<TTally>;
  /** The next thing in the armory the bank doesn't cover yet, until the run has earned the rest */
  goal: TNullable<TArmoryItem>;
  /** Seconds spent nailing the next board onto a window */
  rebuilding: number;
  /** Seconds the player's death has left to play before the run ends */
  dying: number;
  /** Whether the player's fall has been marked, so it sounds once */
  fallen: boolean;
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
    dealt: new Map(),
    given: 0,
    banked: null,
    goal: null,
    rebuilding: 0,
    dying: SETTINGS.player.deathSeconds,
    fallen: false,
    stats,
    counted: stats,
    checked: stats,
    learning: false,
    day: dayOf(Date.now()),
    recordedAt: null,
    tasks: [],
    streak: null,
    reached: [],
  };
}

/**
 * What a player brings to a run: them, their weapons and what works on both.
 */
export type TSeatParts = Pick<Seat, "id" | "player" | "arsenal" | "ability" | "perks" | "companion" | "goals">;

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
  readonly companion: Companion;
  readonly goals: Goals;
  /** What their screen shows, in world units, which the town grows past and zombies come from out of */
  view: TBox = { left: 0, top: 0, right: 0, bottom: 0 };
  /** What the run under way comes to for them */
  stint: TStint = createStint();
  /** What they could use where they stand */
  inReach: TNullable<TInReach> = null;
  /** Whether the trigger was held through a throw or a pick-up, so it waits for its release before firing or throwing */
  triggerSpent = false;
  /** Whether the trigger was down last frame, so building tells a fresh pull from one held */
  triggerDown = false;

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
    this.companion = parts.companion;
    this.goals = parts.goals;
  }
}
