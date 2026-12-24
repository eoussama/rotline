import type { TNullable } from "@eoussama/core";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Feedback } from "./feedback";

import { isDefined } from "@eoussama/core";
import { Character } from "../actors/characters/character";
import { Zombie } from "../actors/characters/zombie";
import { MODIFIERS } from "../content/modifiers";
import { SURVIVORS } from "../content/survivors";
import { isBoss } from "../content/zombies";
import { MOST_SEATS } from "../core/turn";
import { isSpot } from "../core/vec";



/**
 * Who a cue is for: only whoever's doing it is, such as a reload; everyone, but felt only by whoever's doing it
 * is, such as a shot; or everyone alike, such as a blast.
 */
export type TAudience = "own" | "each" | "all";

/**
 * Everything the game tells the screen and the speakers as it happens, and who each is for. What a device works
 * out by itself, such as footsteps and fires flickering, isn't here.
 */
export const CUES = {
  ability: "each",
  abilityOver: "own",
  abilityReady: "own",
  arc: "each",
  armed: "all",
  arrival: "all",
  beam: "each",
  bellow: "all",
  bite: "each",
  bledOut: "each",
  boarded: "each",
  bounty: "each",
  burning: "all",
  burst: "each",
  called: "all",
  came: "each",
  castOff: "own",
  charged: "all",
  charging: "each",
  chilled: "all",
  clink: "all",
  collect: "each",
  combo: "own",
  companion: "all",
  confirm: "own",
  crashed: "all",
  dash: "each",
  dent: "all",
  deployed: "all",
  doused: "all",
  downed: "each",
  ended: "own",
  engineStarted: "all",
  engineWarm: "all",
  explode: "all",
  fall: "own",
  fitted: "all",
  goalMet: "own",
  goalMissed: "own",
  gotUp: "each",
  hit: "each",
  hurl: "all",
  hurt: "each",
  impact: "own",
  jet: "all",
  kickback: "each",
  kill: "each",
  knock: "all",
  landed: "all",
  leapt: "all",
  leveled: "each",
  nailBoard: "each",
  newcomer: "all",
  openDoor: "each",
  perked: "each",
  quake: "each",
  raised: "all",
  reelTick: "all",
  reinforced: "all",
  reload: "own",
  reloadEnd: "own",
  returned: "each",
  reveal: "all",
  revived: "each",
  ricochet: "all",
  rocket: "all",
  roundAhead: "all",
  roundCleared: "all",
  roundSettled: "own",
  roundStarted: "all",
  rushed: "all",
  sawed: "each",
  scorch: "each",
  scream: "all",
  sentry: "all",
  shatter: "all",
  shattered: "all",
  shot: "each",
  shred: "all",
  slain: "all",
  sound: "own",
  spared: "each",
  spilled: "all",
  splash: "all",
  strike: "own",
  struck: "own",
  supplies: "each",
  swing: "each",
  swirl: "all",
  swung: "all",
  takenOut: "own",
  tearBoard: "all",
  thump: "all",
  tookOut: "own",
  toss: "each",
  trail: "all",
  turn: "own",
  vent: "all",
  volley: "each",
  went: "each",
  worn: "all",
  wound: "each",
} as const satisfies Partial<Record<keyof Feedback, TAudience>>;

/**
 * A cue's name.
 */
export type TCueId = keyof typeof CUES;

/**
 * What takes the cues: the feedback itself when playing alone, or with others, what passes them on too.
 */
export type TCues = Pick<Feedback, TCueId>;

/**
 * Something the game told the screen and the speakers: what, whose doing it was, and what about it.
 */
export interface TCue {
  readonly id: TCueId;
  /** The seat of whoever's doing it was */
  readonly seat: number;
  readonly about: readonly unknown[];
  /** Whether their own device played it already, ahead of being told */
  readonly foretold?: boolean;
}

/**
 * Something others are told of that isn't a cue of its own: a shot fired or something lobbed, which they show
 * flying, or how what a player used took to it, which shows on that player's screen alone.
 */
export interface TFlight extends Omit<TCue, "id"> {
  readonly id: "fired" | "lobbed" | "reacted";
}

/**
 * Cues every device works out by itself, such as what trails a shot it shows in flight. They're never passed on.
 */
const LOCAL_CUES: ReadonlySet<TCueId> = new Set<TCueId>(["burning", "deployed", "jet", "reelTick", "ricochet", "rocket", "trail"]);

/**
 * Cues that can follow from a player's own order alone, which their own device then plays at once.
 */
const FORETOLD_CUES: ReadonlySet<TCueId> = new Set<TCueId>([
  "ability",
  "abilityOver",
  "arc",
  "beam",
  "called",
  "charging",
  "chilled",
  "clink",
  "confirm",
  "dash",
  "explode",
  "hit",
  "kickback",
  "knock",
  "quake",
  "reload",
  "reloadEnd",
  "sawed",
  "scorch",
  "shattered",
  "shot",
  "sound",
  "strike",
  "swing",
  "swung",
  "toss",
  "turn",
  "volley",
  "wound",
]);

/**
 * Whether whoever's doing a cue is plays it on their own device without being told. That a shot killed is news to
 * them, as only whoever runs the game says who dies.
 *
 * @param turn Whose turn it is
 * @param id The cue
 * @param about What about it
 * @returns Whether it does
 */
function isForetold(turn: Turn, id: TCueId, about: readonly unknown[]): boolean {
  return turn.foretold && FORETOLD_CUES.has(id) && !(id === "confirm" && about[0] === true);
}

/**
 * What playing a cue on this device takes.
 */
export interface TCueStage {
  readonly feedback: Feedback;
  readonly turn: Turn;
  /** Where a seat's player is */
  readonly at: (seat: number) => TVec;
  /** Whether a spot is on this screen, or all but */
  readonly sees: (at: TVec) => boolean;
}

/**
 * Finds where a cue happened: the first spot it tells of, or the zombie it's about.
 *
 * @param about What it tells
 * @returns Where, or `null` for one that's of no place, such as a round starting
 */
export function placeOf(about: readonly unknown[]): TNullable<TVec> {
  for (const value of about) {
    const thing: unknown = Array.isArray(value) ? value[0] : value;

    if (thing instanceof Character) {
      return thing.pos;
    }

    if (isSpot(thing)) {
      return thing;
    }
  }

  return null;
}

/**
 * Checks whether everyone feels a cue wherever they are, as they do the biggest moments of a run.
 *
 * @param cue The cue
 * @returns Whether they do
 */
export function isMomentous(cue: TCue): boolean {
  const { id, about: [first] } = cue;

  return (id === "kill" && first instanceof Zombie && isBoss(first.kind)) || (id === "explode" && first === "nuke") || id === "engineStarted" || id === "fitted";
}

/**
 * How a teammate is, which everyone hears of wherever they are.
 */
const OF_TEAMMATES: ReadonlySet<TCueId> = new Set(["bledOut", "boarded", "came", "downed", "gotUp", "went"]);

/**
 * Checks whether everyone is told of a cue wherever they are, though it's only felt by whoever it's about.
 *
 * @param id The cue
 * @returns Whether they are
 */
export function isNews(id: TCueId): boolean {
  return OF_TEAMMATES.has(id);
}

/**
 * Checks whether there's a cue of a name, as another player's device tells it.
 *
 * @param id The name
 * @returns Whether there is
 */
export function isCue(id: string): id is TCueId {
  return Object.hasOwn(CUES, id);
}

/**
 * What players go by: their survivor's name, with a number where several play as the same one.
 */
const NAMES: ReadonlySet<unknown> = new Set(Object.values(SURVIVORS).flatMap(({ name }) => [name, ...Array.from({ length: MOST_SEATS }, (_, index) => `${name} ${index + 1}`)]));

/**
 * The cues that call someone by their name, and those that call out what a round comes with, by where in what they
 * tell of it is.
 */
const NAMED: Readonly<Partial<Record<TCueId, number>>> = { bledOut: 0, boarded: 1, came: 1, downed: 0, gotUp: 1, tookOut: 0, went: 0 };
const TWISTED: Readonly<Partial<Record<TCueId, number>>> = { deployed: 0, roundAhead: 0, roundStarted: 1 };

/**
 * Checks whether a cue another player's device tells of has nothing but the game's own words to show: nobody gets
 * to write on anyone else's screen.
 *
 * @param cue The cue
 * @returns Whether it does
 */
export function isPlain(cue: TCue): boolean {
  const { id, about } = cue;
  const { [id]: named } = NAMED;
  const { [id]: twisted } = TWISTED;
  const twist = isDefined(twisted) ? about[twisted] : null;

  return (!isDefined(named) || NAMES.has(about[named])) && (!isDefined(twist) || Object.values<unknown>(MODIFIERS).includes(twist));
}

/**
 * Plays a cue on this device, as much of it as concerns whoever plays here.
 *
 * @param stage What it takes
 * @param cue The cue
 */
export function playCue(stage: TCueStage, cue: TCue): void {
  const { feedback, turn, at, sees } = stage;
  const { id, seat, about } = cue;
  const mine = seat === turn.here;
  const audience: TAudience = CUES[id];
  const show = (): void => {
    // Each cue's name goes with what it tells, which the types can't follow through the list of them all.
    (feedback[id] as (...args: readonly unknown[]) => void).call(feedback, ...about);
  };

  if (audience === "own" && !mine) {
    return;
  }

  const place = placeOf(about);

  if (mine || isMomentous(cue) || (audience === "all" && (!place || sees(place)))) {
    show();
  }
  else {
    feedback.across(audience === "each" ? at(seat) : place ?? at(seat), show);
  }
}

/**
 * Makes what takes the cues while others play along: it plays each here, and passes it on. A device that follows
 * another's game plays only what it works out by itself and what follows from its own player's orders, as it's
 * told the rest.
 *
 * @param stage What playing them here takes
 * @param pass Passes a cue on
 * @returns It
 */
export function relayCues(stage: TCueStage, pass: (cue: TCue) => void): TCues {
  const relay = (id: TCueId) => (...about: readonly unknown[]): void => {
    const { turn } = stage;
    const foretold = isForetold(turn, id, about);
    const cue: TCue = { id, seat: turn.seat, about, foretold };

    if (!turn.follows || LOCAL_CUES.has(id) || (foretold && turn.mine)) {
      playCue(stage, cue);
    }

    if (!turn.follows && !LOCAL_CUES.has(id)) {
      pass(cue);
    }
  };

  return Object.fromEntries((Object.keys(CUES) as TCueId[]).map(id => [id, relay(id)])) as unknown as TCues;
}
