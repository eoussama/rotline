import type { TNullable } from "@eoussama/core";
import type { TArmoryItem, TArmoryKey, TArmoryKind } from "../content/armory";
import type { TFeatureId } from "../content/features";
import type { TMilestoneSpec } from "../content/milestones";
import type { TModeId, TRunModeId, TVersusId } from "../content/modes";
import type { TSurvivorId } from "../content/survivors";
import type { TTaskSpec } from "../content/tasks";
import type { TVehicleId } from "../content/vehicles";
import type { TMatchSetup } from "../content/versus";
import type { TBindable, TBindings } from "../core/bindings";
import type { TDeedLine } from "../core/deeds";
import type { TOutcome } from "../core/modes";
import type { TColorVision, TLevelPreference, TOptionPreference, TPreferences, TTextSize, TTogglePreference } from "../core/preferences";
import type { TProgress, TRecord } from "../core/progress";
import type { TRansom } from "../core/revive";
import type { TStatRow } from "../core/run-stats";
import type { TLanguageId } from "../core/words";
import type { TQuickKind } from "../net/rooms-protocol";
import type { TMember } from "../net/session";
import type { TApart } from "../systems/together";
import type { TDistrict } from "../world/districts";
import type { TRoomView } from "./lobby";
import type { TMatchEnd } from "./match-view";
import type { TRaceEnd } from "./race-view";
import type { TScoreboard } from "./scoreboard";
import type { TShareable, TShared } from "./share";

import { isDefined } from "@eoussama/core";

import { version } from "../../package.json";
import { ABILITIES } from "../content/abilities";
import { ARENAS } from "../content/arenas";
import { ARMORY } from "../content/armory";
import { FEATURES } from "../content/features";
import { MILESTONES, unlockDescription, unlockName } from "../content/milestones";
import { isVersus, MODES, RUN_MODES, VERSUS_MODES } from "../content/modes";
import { RACE } from "../content/race";
import { SURVIVORS } from "../content/survivors";
import { STREAK_PAY, TASK_PAY } from "../content/tasks";
import { VEHICLE_IDS } from "../content/vehicles";
import { USUAL_MATCH } from "../content/versus";
import { canBuy, itemOf, neededFor, nextItem, onShow, stockOf, topThreat, unlockedOf } from "../core/armory";
import { BINDABLE_NAMES, bindButton, bindKey, canBindKey, DEFAULT_BINDINGS, onPad } from "../core/bindings";
import { DAILY_BONUS, dayOf } from "../core/daily";
import { deedLine, deedShare } from "../core/deeds";
import { inPlay, leavable } from "../core/features";
import { clock, ordinal, percent, points, reached } from "../core/format";
import { MASTERY, masteryOf } from "../core/mastery";
import { adjustLevel, clampLevel, COLOR_VISIONS, LEVEL_STEPS, TEXT_SIZES, toggle } from "../core/preferences";
import { bankRate, isShared, NO_PROGRESS, recordsFor } from "../core/progress";
import { sidesText } from "../core/room";
import { TYPED_SEED_LENGTH } from "../core/seed";
import { threatOf } from "../core/threat";
import { streakOn, streakPay, taskViews } from "../core/today";
import { pairingsOf } from "../core/versus";
import { inOrder, LANGUAGES, locale, readsRightToLeft, spokenLanguage, t } from "../core/words";
import { pressFor } from "../input/controls";
import { CODE_LENGTH, readCode } from "../net/rooms-protocol";
import { PortraitUrls } from "../resources";
import { canRumble } from "../systems/rumble";
import { armoryPicture } from "./armory-pictures";
import { button, chip, element, icon, replay, setOneOf, setParts, setText } from "./dom";
import { APART, lobbyBoard, lobbyLine, lobbySign } from "./lobby";
import { checkpointsOf } from "./race-view";
import { scoreTable } from "./scoreboard";
import { roomLink, share, shareLink, shareText } from "./share";
import { TITLE_BUTTONS } from "./title";

import "./theme.css";
import "./menu.css";



/**
 * The menu's screens.
 */
export type TMenuScreen = "title" | "daily" | "seed" | "setup" | "paused" | "settings" | "comfort" | "controls" | "fallen" | "over" | "records" | "armory" | "together" | "lobby" | "custom";

/**
 * What the player picks before a run: who they play, and how.
 */
export interface TRunChoice {
  readonly survivor: TSurvivorId;
  readonly mode: TModeId;
  /** The tier of threat, 0 for none */
  readonly threat: number;
  /** What's settled for a match, should the mode be one */
  readonly match: TMatchSetup;
  /** The car a race is run in */
  readonly car: TVehicleId;
  /** What's left out of what's played in a room, which a run played alone never goes without */
  readonly off: readonly TFeatureId[];
}

/**
 * How far a run about to start has loaded, from 0 to 1, or that it couldn't.
 */
export type TRunLoading = number | "failed";

/**
 * What the menu asks of the rooms players gather in.
 */
export interface TRoomActions {
  /** Opens a room of the player's own */
  readonly open: (choice: TRunChoice, seed: string) => void;
  /** Goes into the room a code belongs to */
  readonly join: (code: string, choice: TRunChoice) => void;
  /** Finds out whether there's a way to meet strangers, which shows once it's known */
  readonly look: () => void;
  /** Goes wherever strangers wait for someone to play with */
  readonly meet: (kind: TQuickKind, choice: TRunChoice) => void;
  /** The player picked someone else to play as, or the host another run to go on */
  readonly change: (choice: TRunChoice, seed: string) => void;
  /** Starts the run for everyone in the room */
  readonly start: () => void;
  /** Goes into the run the others are on */
  readonly jumpIn: () => void;
  /** Goes back from a run that's over to the room it was played from */
  readonly gather: () => void;
  readonly leave: () => void;
}

/**
 * What the menu asks the game to do.
 */
export interface TMenuActions {
  /** Plays a random town, as the survivor and in the mode picked */
  readonly play: (choice: TRunChoice) => void;
  /** Plays the town a seed grows, or a random one for blank text, as the survivor and in the mode picked */
  readonly playSeed: (text: string, choice: TRunChoice) => void;
  /** Starts today's run, in the same town for everyone */
  readonly playDaily: (choice: TRunChoice) => void;
  /** Calls off a run whose art is still loading */
  readonly cancelPlay: () => void;
  /** Unlocks something from the armory */
  readonly buy: (item: TArmoryItem) => void;
  readonly resume: () => void;
  /** Pays to get back up after dying, or ends the run instead */
  readonly revive: () => void;
  readonly giveUp: () => void;
  /** Starts a fresh run after dying, in the same town if it had a seed or a day */
  readonly retry: (choice: TRunChoice) => void;
  /** Steps aside for the player to look around the town they fell in */
  readonly look: () => void;
  /** Ends the run and goes back to the title screen */
  readonly quit: () => void;
  /** The preferences changed */
  readonly change: (preferences: TPreferences) => void;
  /** The highlight moved, or an item was used, for a sound */
  readonly moved: () => void;
  readonly used: () => void;
  /** Tells how everyone in the run is doing, or `null` for one played alone */
  readonly standings: () => TNullable<TScoreboard>;
  /** The rooms players gather in, only there when the game can bring them together */
  readonly room?: TRoomActions;
  /** Opens dev mode's panel, only there in dev mode */
  readonly dev?: () => void;
}

/**
 * A menu's controls in one frame, from a keyboard or gamepad.
 */
export interface TMenuControls {
  /** Moves the highlight up (-1) or down (1) */
  readonly navigate: number;
  /** Turns a level down (-1) or up (1) */
  readonly adjust: number;
  readonly confirm: boolean;
  readonly back: boolean;
  /** The gamepad button pressed, by number, to have it do something else, or `null` for none */
  readonly button: TNullable<number>;
}

/**
 * What the player can pay to get back up after dying.
 */
export interface TRevival extends TRansom {
  /** How many times they can this run, this one among them */
  readonly left: number;
}

/**
 * How a run went, for the game-over screen.
 */
export interface TRunSummary extends TShareable {
  readonly bestCombo: number;
  /** How the run ended */
  readonly outcome: TOutcome;
  /** How the run went in detail */
  readonly details: readonly TStatRow[];
  /** Where the run placed among the mode's best, from 1, or `null` if it didn't */
  readonly place: TNullable<number>;
  /** How many points it fell short of the mode's best, 0 when it is the best */
  readonly short: number;
  /** What the run unlocked, by name */
  readonly unlocked: readonly string[];
  /** What in the armory it got done all that was asked for, by name */
  readonly earned: readonly string[];
  /** Whether the run counted toward records and unlocks, which runs in dev mode don't */
  readonly recorded: boolean;
  /** Whether only what it earned counts, as some of the dead were left out of it */
  readonly eased: boolean;
  /** What the run banked, or `null` when it banked nothing */
  readonly banked: TNullable<TBankedLine>;
  /** The points it fell short of getting the player back up, or `null` when that isn't why it ended */
  readonly lacked: TNullable<number>;
  /** Why it was cut off, for one with others whose room was gone before it was over, or `null` */
  readonly cut: TNullable<TApart>;
  /** How everyone did, for a run with others, or `null` */
  readonly crew: TNullable<TScoreboard>;
  /** How the match went, for one against other players, which has no score of its own, or `null` */
  readonly match: TNullable<TMatchEnd>;
  /** What to say of how it ended, for a race with others that any of them finished, or `null` */
  readonly placed: TNullable<TRaceEnd>;
  /** The days in a row it made, each paid for, or `null` when it wasn't the day's first run */
  readonly streak: TNullable<number>;
  /** The day's tasks it finished */
  readonly tasks: readonly TTaskSpec[];
}

/**
 * What a finished run brought the player to keep.
 */
export interface TBankedLine {
  readonly points: number;
  /** Whether they were doubled, for the day's first daily run */
  readonly doubled: boolean;
  /** The rank reached with the survivor, if it's a new one */
  readonly rank: TNullable<number>;
  readonly survivor: string;
}

/**
 * A line in a menu: a button, a level from 0 to 1, a toggle, or one of the armory's shelves or things.
 */
type TItem
  = | TButtonItem
    | { readonly kind: "level"; readonly label: string; readonly key: TLevelPreference }
    | TToggleItem
    | TLeadItem
    | { readonly kind: "binding"; readonly label: string; readonly action: TBindable }
    | TFieldItem
    | { readonly kind: "tab"; readonly shelf: TShelf }
    | { readonly kind: "unlock"; readonly unlock: TArmoryItem }
    | TChoiceItem;

/**
 * A line that turns something on and off.
 */
interface TToggleItem {
  readonly kind: "toggle";
  readonly label: string;
  readonly on: () => boolean;
  readonly flip: () => void;
  /** What it's listed under, along with those next to it */
  readonly group?: string;
}

/**
 * A line that leads to a screen of its own, with how things stand there.
 */
interface TLeadItem {
  readonly kind: "lead";
  readonly label: string;
  readonly state: () => string;
  readonly use: () => void;
}

/**
 * A line to type in, such as a town's seed.
 */
interface TFieldItem {
  readonly kind: "field";
  /** What it's for, which screen readers say */
  readonly label: string;
  /** What it says while it's empty */
  readonly placeholder: string;
  readonly length: number;
  /** What's in it at first */
  readonly text?: () => string;
  /** Told of what's typed, as it is */
  readonly typed?: (text: string) => void;
  /** What Enter does in it */
  readonly enter: (text: string) => void;
  /** Whether it's for a code, all in capitals */
  readonly code?: boolean;
}

/**
 * A button that does something, with what it says and the badge on its corner found afresh each time
 * for one that changes.
 */
interface TButtonItem {
  readonly kind: "button";
  readonly label: string;
  readonly use: () => void;
  /** What it says now, in place of its label */
  readonly text?: () => string;
  /** What the badge on its corner says, a multiple of the coins it brings, or an empty text for none */
  readonly badge?: () => string;
  /** What screen readers add to its name, for what its badge or color shows, or an empty text for nothing */
  readonly aside?: () => string;
  /** Whether it leads to something the player can afford now, which lights it green */
  readonly ready?: () => boolean;
}

/**
 * A line that picks one of several, stepped through with left and right, or by pressing it: its
 * name, then the one picked, what it means, and its picture, if any.
 */
interface TChoiceItem {
  readonly kind: "choice";
  readonly label: string;
  readonly count: number;
  readonly picked: () => number;
  readonly pick: (index: number) => void;
  readonly name: (index: number) => string;
  readonly describe: (index: number) => string;
  readonly picture?: (index: number) => string;
  /** What more there is to one of them, on lines of their own under it */
  readonly more?: (index: number) => readonly HTMLElement[];
}

/**
 * One of two things a line picks between.
 */
interface TWay {
  readonly name: string;
  readonly means: string;
}

/**
 * Every survivor and mode, in the order they're stepped through.
 */
const SURVIVOR_IDS = Object.keys(SURVIVORS) as readonly TSurvivorId[];
const ARENA_IDS = Object.keys(ARENAS) as readonly TDistrict[];

/**
 * Every way each preference that's one of several can be, in the order they're stepped through.
 */
const TEXT_SIZE_IDS = Object.keys(TEXT_SIZES) as readonly TTextSize[];
const COLOR_VISION_IDS = Object.keys(COLOR_VISIONS) as readonly TColorVision[];
const LANGUAGE_IDS = Object.keys(LANGUAGES) as readonly TLanguageId[];

/**
 * How near two lines' edges are, in pixels, to count as level.
 */
const SAME_LINE = 4;

/**
 * A shelf of the armory: what it's called, and the kinds of thing on it.
 */
interface TShelf {
  readonly name: string;
  readonly kinds: readonly TArmoryKind[];
}

/**
 * The armory's shelves, a tab each.
 */
const SHELVES: readonly TShelf[] = [
  { name: t("Survivors"), kinds: ["survivor", "companion"] },
  { name: t("Guns"), kinds: ["gun"] },
  { name: t("Melee"), kinds: ["melee"] },
  { name: t("Gear"), kinds: ["station", "explosive", "vehicle", "wall", "trap", "defense"] },
  { name: t("Perks"), kinds: ["perk"] },
  { name: t("Mods"), kinds: ["mod"] },
  { name: t("Threat"), kinds: ["threat"] },
];

/**
 * How far apart lines that stay in place as the rest scrolls count as standing from it, in pixels:
 * farther than any list is long.
 */
const PINNED = 1e6;

/**
 * What the game-over screen says for each way a run ends.
 */
const ENDINGS: Readonly<Record<TOutcome, { readonly title: string; readonly tagline: string }>> = {
  fell: { title: t("You died"), tagline: t("The line broke.") },
  timeUp: { title: t("Time's up"), tagline: t("You held the line to the end.") },
  held: { title: t("You made it"), tagline: t("The line held.") },
  escaped: { title: t("You got away"), tagline: t("The town is behind you.") },
  left: { title: t("Left behind"), tagline: t("The boat went without you.") },
  finished: { title: t("You made it"), tagline: t("All the way across town.") },
  late: { title: t("Out of time"), tagline: t("The finish was still ahead.") },
};

/**
 * The ways a run ends that there's cause to cheer for.
 */
const WON: ReadonlySet<TOutcome> = new Set<TOutcome>(["held", "escaped", "finished"]);

/**
 * What the button that shares a run says after each way that went.
 */
const SHARED: Readonly<Record<TShared, string>> = { shared: t("Shared"), copied: t("Copied: paste it"), dropped: t("Share result"), failed: t("Couldn't share") };

/**
 * What the button that asks friends into a room says after each way that went.
 */
const INVITED: Readonly<Record<TShared, string>> = { ...SHARED, dropped: t("Invite") };

/**
 * Keys whose native action inside the menu would repeat what the game's own menu controls do,
 * such as Enter clicking a focused button the game also confirms.
 */
const HANDLED_KEYS = new Set(["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

const TITLES: Readonly<Record<TMenuScreen, string>> = { title: "Rotline", daily: "Rotline", seed: "Rotline", setup: "Rotline", paused: t("Paused"), settings: t("Settings"), comfort: t("Settings"), controls: t("Settings"), fallen: t("You died"), over: t("You died"), records: "Rotline", armory: t("Armory"), together: "Rotline", lobby: "Rotline", custom: "Rotline" };

const TAGLINES: Readonly<Record<TMenuScreen, string>> = {
  title: "",
  daily: "",
  seed: "",
  setup: "",
  paused: "",
  settings: "",
  comfort: "",
  controls: t("Press one, then the key or button you want for it. Whatever had it takes the old one."),
  fallen: "",
  over: t("The line broke."),
  records: "",
  armory: t("Everything you earn in a run is banked. What you unlock here is yours for good, and turns up in your next run."),
  together: "",
  lobby: "",
  custom: "",
};

/**
 * The settings' screens, which look the same.
 */
const SETTINGS_SCREENS: ReadonlySet<TMenuScreen> = new Set(["settings", "comfort", "controls"]);

/**
 * The screens of a room, which close with it.
 */
const ROOM_SCREENS: ReadonlySet<TNullable<TMenuScreen>> = new Set(["lobby", "custom"]);

/**
 * Finds which group of switches a line is in.
 *
 * @param item The line
 * @returns The group's name, if it's a switch in one
 */
function groupOf(item: TItem | undefined): string | undefined {
  return item?.kind === "toggle" ? item.group : undefined;
}

/**
 * How long a screen that ends a fight takes no presses once it's up, in milliseconds and in frames, for
 * when those are slow to come: so keys still pressed from it buy nothing, and skip nothing.
 */
const HELD_BACK = { ms: 700, frames: 12 } as const;

/**
 * How many of a mode's best runs the records screen lists.
 */
const RECORDS_SHOWN = 5;

/**
 * The letters past which a result's title is set smaller, to keep to one line on a phone held sideways.
 */
const LONG_TITLE = 20;

/**
 * How many lines to pick from a room shows with all there is around them: with more it makes do with less on top.
 */
const MANY_PICKS = 5;

/**
 * Keeps a key still held down from doing anything more until it's let go of.
 *
 * @param code The key's code
 */
function swallow(code: string): void {
  const stop = new AbortController();
  const { signal } = stop;

  window.addEventListener("keydown", (event) => {
    if (event.code === code) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true, signal });
  window.addEventListener("keyup", (event) => {
    if (event.code === code) {
      stop.abort();
    }
  }, { capture: true, signal });
  // Let go of in another window, it never says so.
  window.addEventListener("blur", () => stop.abort(), { signal });
}

/**
 * Builds a line that picks a mode.
 *
 * @param modes The modes there are to pick from
 * @param picked Tells which is picked
 * @param pick Picks one
 * @returns The line
 */
function modeChoice<T extends TModeId>(modes: readonly T[], picked: () => T, pick: (mode: T) => void): TChoiceItem {
  const at = (index: number): T => modes[index] ?? modes[0] as T;

  return {
    kind: "choice",
    label: t("Mode"),
    count: modes.length,
    picked: () => Math.max(0, modes.indexOf(picked())),
    pick: index => pick(at(index)),
    name: index => MODES[at(index)].name,
    describe: index => MODES[at(index)].description,
  };
}

/**
 * Builds a line that picks between two things.
 *
 * @param name What it settles
 * @param ways What each is called, and what it means
 * @param second Tells whether the second is picked
 * @param pick Picks one, by whether it's the second
 * @returns The line
 */
function eitherChoice(name: string, ways: readonly [TWay, TWay], second: () => boolean, pick: (second: boolean) => void): TChoiceItem {
  const at = (index: number): TWay => ways[index === 1 ? 1 : 0];

  return {
    kind: "choice",
    label: name,
    count: 2,
    picked: () => (second() ? 1 : 0),
    pick: index => pick(index === 1),
    name: index => at(index).name,
    describe: index => at(index).means,
  };
}

/**
 * Creates an item's name.
 *
 * @param text The name
 * @returns The element
 */
function label(text: string): HTMLElement {
  const created = element("span", "menu__label");

  created.textContent = text;

  return created;
}

/**
 * Fills a list of names and values, such as how a run went.
 *
 * @param list The list
 * @param rows The names and values
 * @param highlight The name whose value stands out, if any
 */
function fillPairs(list: HTMLElement, rows: readonly (readonly [string, string])[], highlight?: string): void {
  list.replaceChildren(...rows.map(([name, value]) => {
    const pair = element("div", "menu__pair");
    const term = element("dt", "menu__summary-name");
    const detail = element("dd", `menu__summary-value stencil${name === highlight ? " menu__summary-value--score" : ""}`);

    term.textContent = name;
    detail.textContent = value;
    pair.append(term, detail);

    return pair;
  }));
}

/**
 * How near a mode's best a run has to come, as a share of its score, to be told how little it lacked.
 */
const NEAR_BEST = 0.7;

/**
 * Says where a run placed among a mode's best, and how little it lacked when it came near.
 *
 * @param place Its place, from 1
 * @param summary The run
 * @returns The line, such as "New best in Survival" or "2nd best in Survival, 840 short of the top"
 */
function placeLine(place: number, summary: TRunSummary): string {
  const { mode, score, short } = summary;
  const near = short > 0 && score >= (score + short) * NEAR_BEST;

  if (place === 1) {
    return t("New best in {mode}", { mode });
  }

  const nth = ordinal(place);

  return near ? t("{nth} best in {mode}, {points} short of the top", { nth, mode, points: points(short) }) : t("{nth} best in {mode}", { nth, mode });
}

/**
 * Builds a line of the records screen's best runs.
 *
 * @param record The run
 * @param place Its place, from 1
 * @returns The line
 */
function recordLine(record: TRecord, place: number): HTMLElement {
  const line = element("li", "menu__record");
  const raced = record.mode === "race";
  const when = new Date(record.at).toLocaleDateString(locale(), { month: "short", day: "numeric" });

  line.append(
    chip("menu__record-place stencil", String(place)),
    chip("menu__record-score stencil", points(record.score)),
    chip("menu__record-detail", [raced && record.round > RACE.legs ? clock(record.seconds) : reached(raced, record.round, record.seconds), ...(isShared(record) ? [t("{count} players", { count: record.crew })] : []), ...(record.threat > 0 ? [t("Threat {tier}", { tier: record.threat })] : []), SURVIVORS[record.survivor].name, when].join(" · ")),
  );

  return line;
}

/**
 * Builds a line of the records screen's milestones: what it asks, and what it unlocks, lit once
 * reached.
 *
 * @param milestone The milestone
 * @param reached Whether it's been reached
 * @returns The line
 */
function milestoneLine(milestone: TMilestoneSpec, reached: boolean): HTMLElement {
  const line = element("li", `menu__milestone${reached ? " menu__milestone--reached" : ""}`);

  line.append(
    chip("menu__milestone-goal", milestone.goal),
    chip("menu__milestone-unlock stencil", unlockName(milestone.unlock)),
    chip("menu__milestone-text", unlockDescription(milestone.unlock)),
  );

  return line;
}

/**
 * Builds a bar filled as far as something has come.
 *
 * @param share How far, from 0 to 1
 * @returns The bar
 */
function barOf(share: number): HTMLElement {
  const bar = element("span", "menu__bar");

  bar.style.setProperty("--share", share.toFixed(3));

  return bar;
}

/**
 * Builds the line of what something in the armory asks for, which fills up as it's done.
 *
 * @returns The line, for `showDeed` to fill in
 */
function deedRow(): HTMLElement {
  const line = element("span", "menu__deed");

  line.append(element("span", "menu__deed-goal"), element("span", "menu__deed-count"));

  return line;
}

/**
 * Shows what something in the armory asks for, and how far along it is.
 *
 * @param line Its line
 * @param asked What it asks for
 * @returns The line
 */
function showDeed(line: HTMLElement, asked: TDeedLine): HTMLElement {
  const { share } = asked;
  const [goal, count] = line.querySelectorAll<HTMLElement>(".menu__deed-goal, .menu__deed-count");

  if (goal && count) {
    setText(goal, asked.goal);
    setText(count, asked.count);
  }

  line.classList.toggle("menu__deed--done", share === 1);
  line.style.setProperty("--share", share.toFixed(3));

  return line;
}

/**
 * How many things a line names before it only counts the rest.
 */
const NAMED = 4;

/**
 * Names a few things in a row, and counts the rest.
 *
 * @param names Their names
 * @returns The line, such as `Lis, Axe, Shotgun, Footwork +2`
 */
function named(names: readonly string[]): string {
  const rest = names.length - NAMED;

  return `${names.slice(0, NAMED).join(", ")}${rest > 0 ? ` ${inOrder(`+${rest}`)}` : ""}`;
}

/**
 * Builds a line of what the day paid on top of a run.
 *
 * @param paid The points
 * @param text What for
 * @returns The line
 */
function extraLine(paid: number, text: string): HTMLElement {
  const line = element("p", "menu__banked-line menu__banked-line--extra");

  line.append(chip("menu__banked-points stencil", inOrder(`+${points(paid)}`)), chip("menu__banked-text", text));

  return line;
}

/**
 * Builds the daily screen's board: the days played in a row, and how today's tasks stand.
 *
 * @param progress The player's progress
 * @param day Today
 * @returns Its two parts
 */
function dayBoard(progress: TProgress, day: string): readonly HTMLElement[] {
  const { days, played } = streakOn(progress, day);
  const views = taskViews(progress, day);
  const row = element("section", "menu__board-part");
  const pips = element("div", "menu__days");
  const tasks = element("section", "menu__board-part");
  const list = element("ul", "menu__tasks");
  const next = points(streakPay(days + 1));

  pips.ariaHidden = "true";
  pips.append(...Array.from({ length: STREAK_PAY.days }, (_, index) => chip(`menu__day stencil${index < days ? " menu__day--played" : index === days && !played ? " menu__day--next" : ""}`, String(index + 1))));
  row.append(
    chip("menu__heading stencil", t("Days in a row · {days}", { days })),
    pips,
    chip("menu__empty", played ? t("Today is paid. Come back tomorrow for {points} more", { points: next }) : t("Any run today banks {points} more", { points: next })),
  );
  list.append(...views.map(({ task, done, paid }) => {
    const line = element("li", `menu__task${paid ? " menu__task--done" : ""}`);

    line.append(chip("menu__task-goal", task.goal(task.target)), chip("menu__task-pay stencil", inOrder(`+${points(TASK_PAY.each)}`)), barOf(done / task.target), chip("menu__task-count", paid ? t("Done") : t("{done} of {target}", { done: points(done), target: points(task.target) })));

    return line;
  }));
  tasks.append(
    chip("menu__heading stencil", t("Today's tasks · {done} of {count}", { done: views.filter(({ paid }) => paid).length, count: views.length })),
    list,
    chip("menu__empty", t("Any run counts. All of them pay {points} more", { points: points(TASK_PAY.all) })),
  );

  return [row, tasks];
}

/**
 * Whether the player has keys or a gamepad's buttons to change, rather than a screen to touch alone.
 *
 * @returns Whether they do
 */
function hasButtons(): boolean {
  return window.matchMedia("(any-pointer: fine)").matches || navigator.getGamepads().some(isDefined);
}

/**
 * Lists how a run went, as label and value pairs.
 *
 * @param summary The run
 * @returns The rows, top to bottom
 */
function summaryRows(summary: TRunSummary): readonly (readonly [string, string])[] {
  const { round, raced, score, kills, bestCombo, seconds } = summary;

  return [
    ...(isDefined(round) ? [raced ? [t("Checkpoints"), checkpointsOf(round - 1)] as const : [t("Round"), String(round)] as const] : []),
    [t("Score"), points(score)],
    [t("Kills"), points(kills)],
    [t("Best combo"), inOrder(`×${bestCombo}`)],
    [raced ? t("Time") : t("Survived"), clock(seconds)],
  ];
}

/**
 * The title, pause, settings and game-over screens, drawn in HTML over the game. Mouse and touch use them
 * directly; a keyboard or gamepad moves a highlight and uses or adjusts what it is on.
 */
export class Menu {
  readonly #actions: TMenuActions;
  readonly #root: HTMLElement;
  readonly #title: HTMLElement;
  readonly #tagline: HTMLElement;
  readonly #summary: HTMLElement;
  /** Under the game-over screen's title: where the run placed among the mode's best */
  readonly #place: HTMLElement;
  /** What the run unlocked */
  readonly #unlocked: HTMLElement;
  /** What the run banked, and how near the next unlock is */
  readonly #banked: HTMLElement;
  /** The points banked, over the armory */
  readonly #bank: HTMLElement;
  /** The armory's tabs */
  readonly #tabs: HTMLElement;
  /** The bank and the tabs, which stay in sight over the armory's cards */
  readonly #counter: HTMLElement;
  readonly #panel: HTMLElement;
  /** How the run went in detail */
  readonly #details: HTMLElement;
  /** How everyone in the run did, or does, for one with others */
  readonly #crew = element("div", "menu__crew");
  /** The records screen's best runs and milestones */
  readonly #board: HTMLElement;
  readonly #list: HTMLElement;
  /** The run's seed, under the pause and game-over screens, which copies it when pressed */
  readonly #seedLine: HTMLButtonElement;

  /**
   * The room the player is in with others, if any.
   */
  readonly #room: TRoomView;

  /**
   * How asking friends into the room went.
   */
  #invited: TNullable<TShared> = null;

  /**
   * The seed the player's own room is to play, blank for a town at random.
   */
  #roomSeed = "";
  /** Whether the player settles what's played in a room of friends */
  #hosts = false;
  /** The room the board shows, but for its clock */
  #boarded = "";
  #seed = "";
  #preferences: TPreferences;
  /** The language preferred as the game started, which it speaks unless it couldn't be loaded */
  readonly #asked: TPreferences["language"];
  #screen: TNullable<TMenuScreen> = null;
  /** The screen settings go back to */
  #returnTo: TMenuScreen = "title";
  #items: readonly TItem[] = [];
  #rows: HTMLElement[] = [];
  #highlighted = 0;
  /** Who the next run is played as, and how */
  #choice: TRunChoice = { survivor: "sam", mode: "survival", threat: 0, match: USUAL_MATCH, car: "pickup", off: [] };
  /** The mode last picked against the dead, which is all there is to play alone, and against other players */
  #runMode: TRunModeId = "survival";
  /** The last survivor picked out of those they've unlocked */
  #own: TSurvivorId = "sam";
  #versusMode: TVersusId = "deathmatch";
  /** The seed typed before picking, which the run then grows its town from, or `null` for a random town */
  #pendingSeed: TNullable<string> = null;
  /** Whether the run being set up is today's */
  #daily = false;
  /** How far the run being started has loaded, or `null` with none on its way */
  #loading: TNullable<TRunLoading> = null;
  /** What waits for a key or button to do it from now on, and stops waiting, or `null` */
  #listening: TNullable<{ readonly action: TBindable; readonly stop: AbortController }> = null;
  /** What getting back up costs, while the player lies dead */
  #revival: TNullable<TRevival> = null;
  /** When the screen that ended the fight came up, and the frames it's been up since */
  #heldAt = -Infinity;
  #heldFrames = 0;
  /** How sharing the last run went, or `null` before it was */
  #shared: TNullable<TShared> = null;
  /** How the last run ended, to come back to from the armory */
  #ended: TNullable<TRunSummary> = null;
  /** The player's milestones, best runs, bank and unlocks */
  #progress: TProgress = NO_PROGRESS;
  /** Everything the player has unlocked */
  #owned: ReadonlySet<TArmoryKey> = new Set();
  /** The armory's shelf on show */
  #shelf: TShelf = SHELVES[0] ?? { name: "", kinds: [] };
  /** The mode whose best runs the records screen lists */
  #recordsMode: TRunModeId = "survival";
  /** Whether it lists those played with others, rather than alone */
  #recordsShared = false;

  /**
   * Builds the menu inside a container, hidden.
   *
   * @param container The element the menu covers
   * @param preferences The player's preferences
   * @param actions What the menu asks the game to do
   * @param room The room the player is in with others, if any
   */
  constructor(container: HTMLElement, preferences: TPreferences, actions: TMenuActions, room: TRoomView) {
    this.#actions = actions;
    this.#room = room;
    this.#preferences = preferences;
    this.#asked = preferences.language;
    this.#root = element("div", "overlay menu");
    this.#root.hidden = true;

    const panel = element("div", "overlay__panel menu__panel plate");

    this.#title = element("h1", "overlay__title menu__title stencil");
    this.#tagline = element("p", "menu__tagline");
    this.#summary = element("dl", "menu__summary");
    this.#place = element("p", "menu__place stencil");
    this.#unlocked = element("ul", "menu__unlocked");
    this.#banked = element("div", "menu__banked");
    this.#bank = element("p", "menu__bank stencil");
    this.#tabs = element("div", "menu__tabs");
    this.#counter = element("div", "menu__counter");
    this.#counter.append(this.#bank, this.#tabs);
    this.#panel = panel;
    this.#details = element("dl", "menu__details");
    this.#board = element("div", "menu__board");
    this.#list = element("div", "menu__list");
    this.#seedLine = button("menu__seed-line", "", () => this.#copySeed());
    const build = element("p", "menu__version");

    build.textContent = `v${version}`;
    panel.append(this.#title, element("div", "menu__tape tape"), this.#tagline, this.#place, this.#counter, this.#summary, this.#crew, this.#banked, this.#unlocked, this.#details, this.#board, this.#list, this.#seedLine, build);
    this.#root.append(panel);
    container.append(this.#root);

    // One cursor: the highlight. Tabbing moves it, and keys act through the game's controls only.
    this.#root.addEventListener("keydown", (event) => {
      if (HANDLED_KEYS.has(event.key)) {
        event.preventDefault();
      }
    });
  }

  /**
   * Shows a screen, or closes the menu.
   *
   * @param screen The screen, or `null`
   */
  show(screen: TNullable<TMenuScreen>): void {
    // The room may be gone by the time they're back from somewhere else.
    if (ROOM_SCREENS.has(screen) && !this.#room.here) {
      this.show("together");

      return;
    }

    // Going anywhere else calls off a run still on its way, and starts at the top, however far down the last one was.
    if (screen !== this.#screen) {
      this.#cancelPlay();
      this.#panel.scrollTop = 0;
    }

    if (screen === "together") {
      this.#actions.room?.look();
    }

    this.#stopListening();
    this.#screen = screen;
    this.#root.hidden = !isDefined(screen);
    this.#root.dataset.screen = screen && SETTINGS_SCREENS.has(screen) ? "settings" : screen ?? "";
    this.#root.toggleAttribute("data-wide", screen === "controls");

    if (!isDefined(screen)) {
      return;
    }

    if (!SETTINGS_SCREENS.has(screen) && screen !== "armory" && screen !== "custom") {
      this.#returnTo = screen;
    }

    // The screens before a run keep the title's look, its logo over the dark veil, so moving
    // between them only changes what's listed.
    const front = screen !== "paused" && screen !== "fallen" && screen !== "over" && (!SETTINGS_SCREENS.has(screen) || this.#returnTo === "title" || this.#returnTo === "lobby");

    this.#root.toggleAttribute("data-front", front);

    setText(this.#title, TITLES[front && SETTINGS_SCREENS.has(screen) ? "title" : screen]);
    this.#sayTagline(screen);
    this.#banked.hidden = screen !== "over" || this.#banked.childElementCount === 0;
    this.#counter.hidden = screen !== "armory";
    this.#summary.hidden = screen !== "over";
    this.#details.hidden = screen !== "over";
    this.#showCrew(screen === "over" ? this.#ended?.crew ?? null : screen === "paused" ? this.#actions.standings() : null);
    this.#place.hidden = screen !== "over" || this.#place.textContent === "";
    this.#unlocked.hidden = screen !== "over" || this.#unlocked.childElementCount === 0;
    this.#board.hidden = screen !== "records" && screen !== "daily" && screen !== "lobby";
    this.#showBoard();

    if (screen === "armory") {
      this.#shelf = this.#bestShelf();
    }

    this.#seedLine.hidden = screen !== "paused" && screen !== "over";
    this.#showSeed();
    this.#fill(screen);
    // The armory opens on its shelf's tab.
    this.#highlighted = Math.max(0, this.#items.findIndex(item => item.kind === "tab" && item.shelf === this.#shelf));
    this.#refresh();

    // The seed screen is for typing: its field takes the keys straight away.
    if (screen === "seed") {
      this.#field()?.focus();
    }
  }

  /**
   * Says what there is to say under a screen's title.
   *
   * @param screen The screen
   */
  #sayTagline(screen: TMenuScreen): void {
    const { gathering, why } = this.#room;
    const line = screen === "setup"
      ? this.#setupLine()
      : screen === "lobby"
        ? lobbyLine(this.#room, this.#loadingText)
        : screen === "custom"
          ? isVersus(this.#choice.mode) ? t("What's off stays out of the match, for everyone.") : t("What's off stays out of the run, for everyone. With any zombies off, it only earns points: no records, milestones, daily tasks or Armory requirements.")
          : screen === "together" && why
            ? APART[why]
            : screen === "paused" && gathering?.members.some(({ seat, aboard }) => aboard && seat !== gathering.here)
              ? t("The town goes on while this is open.")
              : TAGLINES[screen];

    setText(this.#tagline, line);
    this.#tagline.hidden = line === "";
  }

  /**
   * Shows the room as it is now, wherever the player is in the menu.
   */
  gather(): void {
    const screen = this.#screen;

    this.#takeUp();
    this.#ownUp();

    // Out of the room, they're back where they'd go into another.
    if (ROOM_SCREENS.has(screen) && !this.#room.here) {
      this.show("together");

      return;
    }

    // What's left out is the host's to pick.
    if (screen === "custom" && !this.#hosts) {
      this.show("lobby");

      return;
    }

    // Nor is a code being typed taken from them.
    if ((screen !== "lobby" && screen !== "paused" && screen !== "over" && screen !== "together") || (screen === "together" && document.activeElement === this.#field())) {
      return;
    }

    this.#reline(screen);

    if (screen !== "over") {
      this.#sayTagline(screen);
    }

    this.#showBoard();
    this.#refresh();
  }

  /**
   * Has the screen list what there is to do on it by now, with the same line highlighted.
   *
   * @param screen The screen
   */
  #reline(screen: TMenuScreen): void {
    const nameOf = (item: TItem | undefined): string => (!item || item.kind === "tab" || item.kind === "unlock" ? "" : item.label);
    const on = nameOf(this.#items[this.#highlighted]);
    const items = this.#itemsOf(screen);

    // Built again only when there's something else to do there, or it would take the seed being typed with it. What
    // its lines do goes by who's there now all the same.
    if (this.#items.map(nameOf).join("|") === items.map(nameOf).join("|")) {
      this.#items = items;
    }
    else {
      this.#fill(screen);
      // On the first line they're on whatever comes first, such as when there was only a way out so far.
      this.#highlighted = this.#highlighted === 0 ? 0 : Math.max(0, this.#items.findIndex(item => nameOf(item) === on));
    }
  }

  /**
   * Goes into the room a link leads to.
   *
   * @param code The room's code
   */
  enter(code: string): void {
    this.#join(code);
  }

  /**
   * Fills a screen's list with its lines, the armory's tabs over the cards.
   *
   * @param screen The screen
   */
  #fill(screen: TMenuScreen): void {
    this.#items = this.#itemsOf(screen);
    this.#rows = this.#items.map((item, index) => this.#row(item, index));
    this.#tabs.replaceChildren(...this.#rows.filter((_, index) => this.#items[index]?.kind === "tab"));
    this.#list.replaceChildren(...this.#rows.flatMap((row, index) => {
      const item = this.#items[index];
      const group = groupOf(item);

      if (item?.kind === "tab") {
        return [];
      }

      return group && group !== groupOf(this.#items[index - 1]) ? [chip("menu__heading menu__group stencil", group), row] : [row];
    }));
    // How many lines there are to pick from before the first button, which a room sets out side by side.
    const picks = this.#items.findIndex(({ kind }) => kind === "button");

    this.#list.dataset.picks = String(picks);
    this.#list.toggleAttribute("data-long", picks > MANY_PICKS);
    // A race takes one line more to set up, whose room is there already, so none of the others move as it's picked.
    this.#list.toggleAttribute("data-spare", screen === "setup" && this.#choice.mode !== "race");
    // And how many buttons, as strangers have no one to invite.
    this.#list.dataset.ways = String(this.#items.length - picks);
  }

  /**
   * Finds the shelf the armory opens on: the first with something the player can afford, or else
   * the one with what they can afford next.
   *
   * @returns The shelf
   */
  #bestShelf(): TShelf {
    const next = nextItem(this.#progress);

    return SHELVES.find(shelf => this.#readyOn(shelf).length > 0) ?? SHELVES.find(({ kinds }) => next && kinds.includes(next.kind)) ?? this.#shelf;
  }

  /**
   * Shows another of the armory's shelves, from its top.
   *
   * @param shelf The shelf
   */
  #open(shelf: TShelf): void {
    if (shelf === this.#shelf) {
      return;
    }

    const focused = this.#root.contains(document.activeElement);
    const top = this.#list.offsetTop - this.#counter.offsetHeight;

    this.#shelf = shelf;
    this.#fill("armory");
    this.#refresh();
    this.#panel.scrollTop = Math.min(this.#panel.scrollTop, top);

    if (focused) {
      this.#rows[this.#highlighted]?.focus();
    }
  }

  /**
   * Offers the player, who just died, to pay to get back up.
   *
   * @param revival What it costs
   */
  offerRevival(revival: TRevival): void {
    const { hand, bank, left } = revival;
    const banked = points(this.#progress.bank);
    const from = bank === 0
      ? t("Blood Money takes it all from the points you carry.")
      : hand === 0
        ? t("Blood Money takes it all from the {banked} in your bank.", { banked })
        : t("Blood Money takes {hand} from the points you carry and {bank} from the {banked} in your bank.", { hand: points(hand), bank: points(bank), banked });

    this.#revival = revival;
    this.#holdBack();
    this.show("fallen");
    setText(this.#tagline, `${from} ${left > 1 ? t("{left} more after this one.", { left: left - 1 }) : t("It's the last one this run.")}`);
    this.#tagline.hidden = false;
  }

  /**
   * Shows how the last run went again.
   */
  comeBack(): void {
    if (this.#ended) {
      this.showSummary(this.#ended);
    }
  }

  /**
   * Shows the game-over screen with how the run went.
   *
   * @param summary The run
   */
  showSummary(summary: TRunSummary): void {
    const { banked, match } = summary;
    const ending = match ?? summary.placed ?? ENDINGS[summary.outcome];

    // Shown again on the way back from the armory, it was seen already.
    if (summary !== this.#ended) {
      this.#holdBack();
    }

    this.#ended = summary;
    this.#shared = null;
    this.#root.toggleAttribute("data-won", match ? match.won : WON.has(summary.outcome));
    this.#showBanked(summary);
    fillPairs(this.#summary, match?.rows ?? summaryRows(summary), match?.rows[0]?.[0] ?? t("Score"));
    fillPairs(this.#details, summary.details);
    setText(this.#place, !summary.recorded ? "Dev mode: nothing is saved" : summary.eased ? t("Some zombies were off: only the points count") : isDefined(summary.place) ? placeLine(summary.place, summary) : "");
    this.#place.classList.toggle("menu__place--best", summary.recorded && summary.place === 1);
    this.#place.classList.toggle("menu__place--quiet", !summary.recorded || summary.eased);
    this.#unlocked.replaceChildren(
      ...summary.unlocked.map(name => chip("menu__unlock", t("Unlocked: {name}", { name }))),
      ...(summary.earned.length > 0 ? [chip("menu__unlock", t("Requirement met: {names}", { names: named(summary.earned) }))] : []),
      ...(banked && isDefined(banked.rank) ? [chip("menu__unlock", t("{survivor} reached rank {rank}: a stronger ability", { survivor: banked.survivor, rank: banked.rank }))] : []),
    );
    this.show("over");
    const title = summary.cut ? t("Cut off") : ending.title;

    setText(this.#title, title);
    this.#title.classList.toggle("menu__title--long", title.length > LONG_TITLE);
    setText(this.#tagline, summary.cut ? APART[summary.cut] : isDefined(summary.lacked) ? t("You were {points} short of getting back up.", { points: points(summary.lacked) }) : ending.tagline);
  }

  /**
   * Shows how everyone in the run did.
   *
   * @param board How, or `null` for a run played alone
   */
  #showCrew(board: TNullable<TScoreboard>): void {
    this.#crew.hidden = !board;
    this.#crew.replaceChildren(...(board ? [scoreTable(board)] : []));
  }

  /**
   * Something was just unlocked, and is in the progress already: it lights up, and a tier of threat is the
   * one the next run is set to.
   *
   * @param item What
   */
  unlocked(item: TArmoryItem): void {
    const row = this.#rows[this.#items.findIndex(shown => shown.kind === "unlock" && shown.unlock.key === item.key)];

    if (item.kind === "threat") {
      this.#choice = { ...this.#choice, threat: topThreat(this.#progress) };
    }

    if (row) {
      replay(row, "menu__item--bought");
    }
  }

  /**
   * The player's milestones and best runs, which the records screen shows.
   *
   * @returns The progress
   */
  get progress(): TProgress {
    return this.#progress;
  }

  /**
   * Sets the player's milestones and best runs, which the records screen shows.
   *
   * @param progress The progress
   */
  set progress(progress: TProgress) {
    this.#progress = progress;
    this.#owned = unlockedOf(progress);

    this.#showBoard();

    if (this.#screen === "armory" || this.#screen === "setup") {
      // Buying one thing may put another out.
      if (this.#screen === "armory" && this.#stockOn(this.#shelf).length !== this.#items.filter(item => item.kind === "unlock").length) {
        this.#fill("armory");
      }

      this.#refresh();
      this.#sayTagline(this.#screen);
    }
  }

  /**
   * How far the run being started has loaded, which the button that started it shows.
   *
   * @returns How far, or `null` with none on its way
   */
  get loading(): TNullable<TRunLoading> {
    return this.#loading;
  }

  /**
   * Sets how far the run being started has loaded.
   *
   * @param loading How far, or `null` with none on its way
   */
  set loading(loading: TNullable<TRunLoading>) {
    this.#loading = loading;

    if (this.#screen === "setup" || this.#screen === "over" || this.#screen === "lobby") {
      this.#refresh();
    }

    if (this.#screen === "lobby") {
      this.#sayTagline("lobby");
    }
  }

  /**
   * Says how far the run being started has loaded, for the button that started it.
   *
   * @returns What it says, or `null` with none on its way
   */
  get #loadingText(): TNullable<string> {
    return isDefined(this.#loading) ? this.#loading === "failed" ? t("Couldn't load: try again") : t("Loading {share}", { share: percent(this.#loading) }) : null;
  }

  /**
   * Has a button say how far a run's art has loaded while it does, and its own words otherwise.
   *
   * @param words Its own words
   * @returns What tells what it says
   */
  #unlessLoading(words: string): () => string {
    return () => this.#loadingText ?? words;
  }

  /**
   * The run's seed, shown under the pause and game-over screens.
   *
   * @returns The seed, as the player would type it
   */
  get seed(): string {
    return this.#seed;
  }

  /**
   * Sets the run's seed, shown under the pause and game-over screens.
   *
   * @param text The seed, as the player would type it
   */
  set seed(text: string) {
    this.#seed = text;
    this.#showSeed();
  }

  /**
   * Follows this frame's keyboard or gamepad presses.
   *
   * @param controls The presses
   */
  control(controls: TMenuControls): void {
    if (!isDefined(this.#screen)) {
      return;
    }

    this.#heldFrames += 1;

    // A gamepad's next button does what's waiting for one, or none does if it can't.
    if (this.#listening) {
      if (isDefined(controls.button) && onPad(this.#listening.action)) {
        this.#bind(bindButton(this.#preferences.bindings, this.#listening.action, controls.button));
      }
      else if (controls.back) {
        this.#stopListening();
      }

      return;
    }

    if (controls.back) {
      this.#back();

      return;
    }

    if (controls.navigate !== 0) {
      this.#move(controls.navigate);
    }

    const item = this.#items[this.#highlighted];
    // Bars fill and options follow each other the way the language is read.
    const onward = readsRightToLeft() ? -controls.adjust : controls.adjust;

    if (item?.kind === "level" && onward !== 0) {
      this.#setPreferences(adjustLevel(this.#preferences, item.key, onward));
      this.#actions.moved();
    }

    if (item?.kind === "choice" && onward !== 0) {
      this.#step(item, onward);
      this.#actions.moved();
    }

    // Every other line leaves left and right to get about by.
    if (item && item.kind !== "level" && item.kind !== "choice" && item.kind !== "field" && controls.adjust !== 0) {
      this.#highlight(this.#toward(controls.adjust, 0));
    }

    if (isDefined(item) && controls.confirm) {
      this.#use(item);
    }
  }

  /**
   * Moves the highlight. Landing on the seed's field is ready to type; leaving it lets keys move
   * the highlight again.
   *
   * @param step Up (-1) or down (1)
   */
  #move(step: number): void {
    this.#highlight(this.#toward(0, step));

    const field = this.#field();

    if (this.#items[this.#highlighted]?.kind === "field") {
      field?.focus();
    }
    else {
      field?.blur();
    }
  }

  /**
   * Lists a screen's items.
   *
   * @param screen The screen
   * @returns Its items, top to bottom
   */
  #itemsOf(screen: TMenuScreen): readonly TItem[] {
    const settings: TButtonItem = { kind: "button", label: t("Settings"), use: () => this.show("settings") };

    switch (screen) {
      case "title": {
        const buttons: Readonly<Record<(typeof TITLE_BUTTONS)[number], TButtonItem>> = {
          together: { kind: "button", label: t("Multiplayer"), use: () => this.show("together") },
          play: { kind: "button", label: t("Play"), use: () => this.#setUp(null) },
          daily: this.#dailyButton(t("Daily run"), () => this.show("daily")),
          armory: this.#armoryButton(),
          seed: { kind: "button", label: t("Load seed"), use: () => this.show("seed") },
          records: { kind: "button", label: t("Records"), use: () => this.show("records") },
          settings,
        };

        return TITLE_BUTTONS.map(id => buttons[id]);
      }

      case "daily":
        return [
          this.#dailyButton(t("Start today's run"), () => this.#setUp(null, true)),
          { kind: "button", label: t("Return"), use: () => this.#back() },
        ];

      case "records":
        return [
          modeChoice(RUN_MODES, () => this.#recordsMode, (mode) => {
            this.#recordsMode = mode;
            this.#showBoard();
          }),
          ...this.#companyChoice(),
          { kind: "button", label: t("Return"), use: () => this.#back() },
        ];

      case "armory":
        return [...this.#shelves.map(shelf => ({ kind: "tab" as const, shelf })), ...this.#stockOn(this.#shelf).map(unlock => ({ kind: "unlock" as const, unlock })), { kind: "button", label: t("Return"), use: () => this.#back() }];

      case "setup":
        return [
          this.#survivorChoice(SURVIVOR_IDS),
          modeChoice(RUN_MODES, () => this.#runMode, mode => this.#pick({ mode })),
          ...this.#carChoice(VEHICLE_IDS),
          ...this.#threatChoice(),
          {
            kind: "button",
            label: t("Start"),
            use: () => this.#start(),
            ready: () => {
              const locked = this.#lock;

              return locked !== null && this.#canAfford(locked);
            },
            text: () => {
              const locked = this.#lock;

              return this.#loadingText ?? (locked ? this.#lackFor(locked) ?? t("Unlock for {price}", { price: points(locked.price) }) : t("Start"));
            },
          },
          { kind: "button", label: t("Return"), use: () => this.#back() },
        ];

      case "seed":
        return [
          { kind: "field", label: t("Seed"), placeholder: t("Type a seed"), length: TYPED_SEED_LENGTH, enter: seed => this.#setUp(seed) },
          { kind: "button", label: t("Play"), use: () => this.#setUp(this.#field()?.value ?? "") },
          { kind: "button", label: t("Return"), use: () => this.#back() },
        ];

      case "together":
        return [
          ...(this.#room.quick
            ? [
                { kind: "button" as const, label: t("Find a co-op run"), use: () => this.#meet("coop") },
                { kind: "button" as const, label: t("Find a match"), use: () => this.#meet("versus") },
              ]
            : []),
          { kind: "button", label: t("Open a room"), use: () => this.#openRoom() },
          { kind: "field", label: t("Room code"), placeholder: t("Type a room's code"), length: CODE_LENGTH + 2, code: true, enter: code => this.#join(code) },
          { kind: "button", label: t("Join"), use: () => this.#join(this.#field()?.value ?? "") },
          { kind: "button", label: t("Return"), use: () => this.#back() },
        ];

      case "lobby":
        return this.#roomItems();

      case "custom":
        return [
          ...inPlay(this.#leavable, this.#choice.mode).map(id => this.#featureToggle(id)),
          { kind: "button", label: t("Turn everything on"), use: () => this.#leaveOut([]) },
          { kind: "button", label: t("Back"), use: () => this.#back() },
        ];

      case "paused":
        return [
          { kind: "button", label: t("Resume"), use: this.#actions.resume },
          settings,
          { kind: "button", label: this.#leaving, use: this.#actions.quit },
        ];

      case "fallen":
        return [
          { kind: "button", label: t("Get back up"), use: this.#actions.revive, ready: () => true, text: () => t("Get back up for {price}", { price: points(this.#revival?.price ?? 0) }) },
          { kind: "button", label: t("End the run"), use: this.#actions.giveUp },
        ];

      case "over":
        return [
          ...this.#nextRun(),
          this.#armoryButton(),
          { kind: "button", label: t("Look around"), use: this.#actions.look },
          ...(this.#ended?.recorded && !this.#ended.match ? [{ kind: "button" as const, label: t("Share result"), use: () => this.#share(), text: () => SHARED[this.#shared ?? "dropped"] }] : []),
          { kind: "button", label: this.#leaving, use: this.#actions.quit },
        ];

      case "settings":
        return [
          { kind: "level", label: t("Ambiance volume"), key: "musicVolume" },
          { kind: "level", label: t("Effects volume"), key: "effectsVolume" },
          { kind: "level", label: t("Touch aim assist"), key: "aimAssist" },
          this.#preference(t("Screen shake"), "screenShake"),
          this.#preference(t("Damage numbers"), "damageNumbers"),
          this.#preference(t("High effects"), "highEffects"),
          ...(canRumble() ? [this.#preference(t("Vibration"), "vibration")] : []),
          this.#preference(t("Show FPS"), "showFps"),
          { kind: "button", label: t("Comfort and language"), use: () => this.show("comfort") },
          ...(hasButtons() ? [{ kind: "button" as const, label: t("Controls"), use: () => this.show("controls") }] : []),
          ...(this.#actions.dev ? [{ kind: "button" as const, label: "Dev mode", use: this.#actions.dev }] : []),
          { kind: "button", label: t("Back"), use: () => this.#back() },
        ];

      case "comfort":
        return [
          this.#option(t("Text size"), "textSize", TEXT_SIZE_IDS, id => TEXT_SIZES[id].name, () => t("For everything small enough to strain at")),
          this.#option(t("Colors"), "colorVision", COLOR_VISION_IDS, id => COLOR_VISIONS[id], id => (id === "full" ? t("As they were painted") : t("Shifted, so what looks alike to you doesn't"))),
          // The game starts over to speak another, which a run in the middle of it wouldn't survive.
          ...(this.#returnTo === "title" ? [this.#option(t("Language"), "language", LANGUAGE_IDS, id => LANGUAGES[id].name, id => (id === spokenLanguage() ? t("What the game speaks") : t("The game restarts to speak it")))] : []),
          this.#preference(t("Tips"), "tips"),
          { kind: "button", label: t("Back"), use: () => this.#back() },
        ];

      case "controls":
        return [
          // There's no one to call to in a game that's only ever played alone.
          ...(Object.keys(BINDABLE_NAMES) as TBindable[]).filter(action => action !== "call" || this.#actions.room).map(action => ({ kind: "binding" as const, label: BINDABLE_NAMES[action], action })),
          { kind: "button", label: t("Reset controls"), use: () => this.#bind(DEFAULT_BINDINGS) },
          { kind: "button", label: t("Back"), use: () => this.#back() },
        ];
    }
  }

  /**
   * Builds the line that picks whom to play as.
   *
   * @param ids The survivors to pick from
   * @returns The line
   */
  #survivorChoice(ids: readonly TSurvivorId[]): TChoiceItem {
    const at = (index: number): TSurvivorId => ids[index] ?? "sam";

    return {
      kind: "choice",
      label: t("Survivor"),
      count: ids.length,
      picked: () => Math.max(0, ids.indexOf(this.#choice.survivor)),
      pick: index => this.#pick({ survivor: at(index) }),
      name: index => SURVIVORS[at(index)].name,
      describe: index => (this.#even ? t("Only their ability sets them apart") : SURVIVORS[at(index)].benefit),
      more: index => this.#survivorMore(at(index)),
      picture: index => PortraitUrls[at(index)],
    };
  }

  /**
   * Changes what the player picked, which those in a room with them hear of.
   *
   * @param picked What changed
   */
  #pick(picked: Partial<TRunChoice>): void {
    const { mode, survivor } = picked;

    this.#choice = { ...this.#choice, ...picked };

    if (survivor && !this.#lockedBy(`survivor:${survivor}`)) {
      this.#own = survivor;
    }

    if (mode) {
      this.#remember(mode);
    }

    if (ROOM_SCREENS.has(this.#screen)) {
      this.#actions.room?.change(this.#choice, this.#roomSeed);
    }
  }

  /**
   * Lists what the player could leave out of a room of theirs, whatever's played in it.
   *
   * @returns It, in the order it's listed
   */
  get #leavable(): readonly TFeatureId[] {
    return leavable(stockOf(this.#progress), this.#progress.done.round ?? 0);
  }

  /**
   * Leaves things out of what's played in the player's room.
   *
   * @param off What's left out from now on
   */
  #leaveOut(off: readonly TFeatureId[]): void {
    this.#pick({ off });
    this.#refresh();
  }

  /**
   * Builds the line that turns something on and off in the player's room.
   *
   * @param id What can be left out
   * @returns The line
   */
  #featureToggle(id: TFeatureId): TToggleItem {
    const { name, dead } = FEATURES[id];
    const on = (): boolean => !this.#choice.off.includes(id);

    return { kind: "toggle", label: name, group: dead ? t("Zombies") : t("In town"), on, flip: () => this.#leaveOut(on() ? [...this.#choice.off, id] : this.#choice.off.filter(left => left !== id)) };
  }

  /**
   * Builds the line that leads to all that can be left out of what's played in the player's room, there once they've
   * unlocked any of it.
   *
   * @returns The line, or none
   */
  #customLead(): readonly TLeadItem[] {
    const state = (): string => {
      const off = inPlay(this.#choice.off, this.#choice.mode).length;

      return off > 0 ? t("{count} off", { count: off }) : t("All on");
    };

    return inPlay(this.#leavable, this.#choice.mode).length > 0 ? [{ kind: "lead", label: t("Customize"), state, use: () => this.show("custom") }] : [];
  }

  /**
   * Keeps which mode was picked last, of those played together and of those against each other.
   *
   * @param mode The mode
   */
  #remember(mode: TModeId): void {
    if (isVersus(mode)) {
      this.#versusMode = mode;
    }
    else {
      this.#runMode = mode;
    }
  }

  /**
   * Checks whether the room is set for a match on equal footing, as the one who opened it has it.
   *
   * @returns Whether it is
   */
  get #even(): boolean {
    const { gathering } = this.#room;
    const setup = gathering?.hosting === false ? gathering.setup : this.#choice;

    return isDefined(gathering) && isVersus(setup.mode) && setup.match.even;
  }

  /**
   * Lists what there is to do in a room: pick whom to play as and, for whoever hosts friends, the run to go on.
   *
   * @returns The lines
   */
  #roomItems(): readonly TItem[] {
    const { gathering } = this.#room;
    const leave: TButtonItem = { kind: "button", label: t("Leave"), use: () => this.#actions.room?.leave() };

    if (!gathering) {
      return [leave];
    }

    const { code, strangers, playing } = gathering;
    // Strangers' rooms run by themselves: nobody settles what's played, and those who come late are let in.
    const hosting = gathering.hosting && !strangers;
    const joining = playing && isVersus(playing) ? t("Join the match") : t("Join the run");
    const makes = this.#makes;

    return [
      this.#survivorChoice(this.#even ? SURVIVOR_IDS : SURVIVOR_IDS.filter(id => !this.#lockedBy(`survivor:${id}`))),
      ...(hosting
        ? [
            this.#gameChoice(),
            ...(isVersus(this.#choice.mode) ? this.#matchChoices(gathering.members) : [modeChoice(makes.length > 0 ? RUN_MODES : RUN_MODES.filter(mode => mode !== "race"), () => this.#runMode, mode => this.#pick({ mode })), ...this.#carChoice(makes), ...this.#threatChoice()]),
            {
              kind: "field" as const,
              label: t("Seed"),
              placeholder: t("Any town, or a seed"),
              length: TYPED_SEED_LENGTH,
              text: () => this.#roomSeed,
              typed: (seed: string) => {
                this.#roomSeed = seed;
                this.#pick({});
              },
              enter: () => this.#move(1),
            },
            ...this.#customLead(),
            { kind: "button" as const, label: t("Start"), use: () => this.#actions.room?.start(), text: this.#unlessLoading(t("Start")) },
          ]
        : []),
      ...(!hosting && !strangers && playing ? [{ kind: "button" as const, label: joining, use: () => this.#actions.room?.jumpIn(), text: this.#unlessLoading(joining) }] : []),
      ...(code === null ? [] : [{ kind: "button" as const, label: t("Invite"), use: () => this.#invite(code), text: () => INVITED[this.#invited ?? "dropped"] }]),
      this.#armoryButton(),
      leave,
    ];
  }

  /**
   * Builds the line that picks whether those in the room play together or against each other. Either way comes
   * back as it was last played.
   *
   * @returns The line
   */
  #gameChoice(): TChoiceItem {
    const ways = [
      { name: t("Co-op"), means: t("All together against the dead") },
      { name: t("Versus"), means: t("Against each other, in a part of the town") },
    ] as const;

    return eitherChoice(t("Game"), ways, () => isVersus(this.#choice.mode), versus => this.#pick({ mode: versus ? this.#versusMode : this.#runMode }));
  }

  /**
   * Builds the lines that settle a match: how it's played, on what footing, who's with whom, and where.
   *
   * @param members Who's in the room
   * @returns The lines
   */
  #matchChoices(members: readonly TMember[]): readonly TChoiceItem[] {
    const change = (changed: Partial<TMatchSetup>): void => this.#pick({ match: { ...this.#choice.match, ...changed } });
    const placeAt = (index: number): TNullable<TDistrict> => ARENA_IDS[index - 1] ?? null;
    const arenaAt = (index: number): TNullable<typeof ARENAS[TDistrict]> => {
      const place = placeAt(index);

      return place && ARENAS[place];
    };
    const pairings = pairingsOf(members.length);
    const footings = [
      { name: t("Equal footing"), means: t("Everyone starts the same and can buy anything") },
      { name: t("Own progress"), means: t("Everyone brings what they've unlocked and earned") },
    ] as const;

    return [
      modeChoice(VERSUS_MODES, () => this.#versusMode, picked => this.#pick({ mode: picked })),
      eitherChoice(t("Footing"), footings, () => !this.#choice.match.even, own => change({ even: !own })),
      ...(this.#choice.mode === "teams" && pairings > 1
        ? [{
            kind: "choice" as const,
            label: t("Teams"),
            count: pairings,
            picked: () => this.#choice.match.pairing % pairings,
            pick: (index: number) => change({ pairing: index }),
            name: (index: number) => sidesText(members, index)[0],
            describe: (index: number) => t("against {names}", { names: sidesText(members, index)[1] }),
          }]
        : []),
      {
        kind: "choice",
        label: t("Arena"),
        count: ARENA_IDS.length + 1,
        // Anywhere comes first, as none of them is found nowhere.
        picked: () => ARENA_IDS.findIndex(id => id === this.#choice.match.place) + 1,
        pick: index => change({ place: placeAt(index) }),
        name: index => arenaAt(index)?.name ?? t("Anywhere"),
        describe: index => arenaAt(index)?.description ?? t("Wherever the seed puts it"),
      },
    ];
  }

  /**
   * Lists the ways on from a run that's over: in a room, only the host starts another, and among strangers the
   * next one starts by itself.
   *
   * @returns The buttons
   */
  #nextRun(): readonly TButtonItem[] {
    const { here, gathering } = this.#room;
    const back: TButtonItem = { kind: "button", label: t("Back to the room"), use: () => this.#actions.room?.gather() };

    if (!here) {
      return [{ kind: "button", label: t("Try again"), use: () => this.#actions.retry({ ...this.#choice, mode: this.#runMode }), text: this.#unlessLoading(t("Try again")) }];
    }

    if (this.#room.meeting) {
      const again = t("Play again");

      return [{ ...back, label: again, text: () => this.#loadingText ?? (isDefined(gathering?.startsIn) ? t("Next one in {seconds}", { seconds: gathering.startsIn }) : again) }];
    }

    return gathering?.hosting ? [{ kind: "button", label: t("Play again"), use: () => this.#actions.room?.start(), text: this.#unlessLoading(t("Play again")) }, back] : [{ ...back, text: this.#unlessLoading(back.label) }];
  }

  /**
   * What the button that takes the player out of a run says: with others in it, that it leaves them too.
   *
   * @returns It, in words
   */
  get #leaving(): string {
    return this.#room.here ? t("Leave the room") : t("Quit to title");
  }

  /**
   * Opens a room of the player's own.
   */
  #openRoom(): void {
    this.#actions.room?.open(this.#toBring(), this.#roomSeed);
    this.show("lobby");
  }

  /**
   * Goes to wait for strangers to play with.
   *
   * @param kind Whether to play together or against each other
   */
  #meet(kind: TQuickKind): void {
    this.#actions.room?.meet(kind, this.#toBring());
    this.show("lobby");
  }

  /**
   * Goes into the room a code belongs to.
   *
   * @param typed The code, as typed
   */
  #join(typed: string): void {
    const code = readCode(typed);
    const choice = this.#toBring();

    if (!isDefined(code)) {
      setText(this.#tagline, t("A room's code is {count} letters and numbers.", { count: CODE_LENGTH }));
      this.#tagline.hidden = false;

      return;
    }

    this.#actions.used();
    this.#actions.room?.join(code, choice);
    this.show("lobby");
  }

  /**
   * What the player goes into a room with: as they last played, or as Sam when they haven't unlocked who they picked,
   * and only to race in a car of theirs.
   *
   * @returns What they pick
   */
  #toBring(): TRunChoice {
    this.#daily = false;
    this.#invited = null;

    const { mode, survivor } = this.#choice;

    // Every room opens with everything in it.
    this.#choice = { ...this.#choice, survivor: this.#lockedBy(`survivor:${survivor}`) ? "sam" : survivor, ...this.#raced(mode, this.#choice.car), off: [] };
    this.#remember(this.#choice.mode);

    return this.#choice;
  }

  /**
   * Has them settle what's played from where the last host left it, once they host the others instead.
   */
  #takeUp(): void {
    const { gathering } = this.#room;
    const hosts = gathering?.hosting === true && !gathering.strangers;
    const before = this.#hosts;

    // Noted first, as what they change is heard of right here again.
    this.#hosts = hosts;

    if (hosts && !before) {
      const { mode, threat, seed, match, car, off } = gathering.setup;
      const tier = Math.min(threat, topThreat(this.#progress));
      const ours = this.#leavable;
      const left = off.filter(id => ours.includes(id));
      const raced = this.#raced(mode, car);

      this.#roomSeed = seed;
      this.#choice = { ...this.#choice, ...raced, threat: tier, match, off: left };
      this.#remember(raced.mode);

      // A tier they've yet to unlock themselves isn't theirs to call, nor is a car they don't have, or what they couldn't
      // turn back on.
      if (tier !== threat || left.length !== off.length || raced.mode !== mode || raced.car !== car) {
        this.#actions.room?.change(this.#choice, seed);
      }
    }
  }

  /**
   * Has them play as somebody of their own again once it's no longer a match on equal footing, which lends
   * out everybody. The room hears of it from whatever screen they're on, as the host may start at any time.
   */
  #ownUp(): void {
    if (!this.#even && this.#lockedBy(`survivor:${this.#choice.survivor}`)) {
      this.#choice = { ...this.#choice, survivor: this.#own };
      this.#actions.room?.change(this.#choice, this.#roomSeed);
    }
  }

  /**
   * Asks friends into the room.
   *
   * @param code The room's code
   */
  #invite(code: string): void {
    void share(t("Play Rotline with me. The room's code is {code}.", { code }), roomLink(code)).then((invited) => {
      this.#invited = invited;

      if (this.#screen === "lobby") {
        this.#refresh();
      }
    });
  }

  /**
   * Builds the line that turns a preference on and off.
   *
   * @param label What the preference is called
   * @param key The preference
   * @returns The line
   */
  #preference(label: string, key: TTogglePreference): TToggleItem {
    return { kind: "toggle", label, on: () => this.#preferences[key], flip: () => this.#setPreferences(toggle(this.#preferences, key)) };
  }

  /**
   * Builds a line that picks one of the ways a preference can be.
   *
   * @param label What the preference is called
   * @param key The preference
   * @param ids The ways it can be
   * @param name Names one
   * @param describe Says what one does
   * @returns The line
   */
  #option<K extends TOptionPreference>(label: string, key: K, ids: readonly TPreferences[K][], name: (id: TPreferences[K]) => string, describe: (id: TPreferences[K]) => string): TChoiceItem {
    const at = (index: number): TPreferences[K] => ids[index] ?? this.#preferences[key];

    return {
      kind: "choice",
      label,
      count: ids.length,
      picked: () => ids.indexOf(this.#preferences[key]),
      pick: index => this.#setPreferences({ ...this.#preferences, [key]: at(index) }),
      name: index => name(at(index)),
      describe: index => describe(at(index)),
    };
  }

  /**
   * Waits for the key or gamepad button that does something from now on.
   *
   * @param action What it does
   */
  #listen(action: TBindable): void {
    const stop = new AbortController();

    this.#listening = { action, stop };
    // Before the game hears of it, so the key does nothing else.
    window.addEventListener("keydown", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();

      // Still held from picking the line, it isn't the answer.
      if (event.repeat) {
        return;
      }

      swallow(event.code);

      if (event.code === "Escape") {
        this.#stopListening();
      }
      else if (canBindKey(event.code)) {
        this.#bind(bindKey(this.#preferences.bindings, action, event.code));
      }
    }, { capture: true, signal: stop.signal });
    this.#refresh();
  }

  /**
   * Stops waiting for a key or button.
   */
  #stopListening(): void {
    if (this.#listening) {
      this.#listening.stop.abort();
      this.#listening = null;
      this.#refresh();
    }
  }

  /**
   * Has the keys and buttons do something else from now on.
   *
   * @param bindings What does what
   */
  #bind(bindings: TBindings): void {
    this.#stopListening();
    this.#setPreferences({ ...this.#preferences, bindings });
    this.#actions.used();
  }

  /**
   * Builds a button toward today's run, with a badge while it still banks more.
   *
   * @param label What it says
   * @param use What it does
   * @returns The button
   */
  #dailyButton(label: string, use: () => void): TButtonItem {
    return { kind: "button", label, use, badge: () => (this.#doubles ? inOrder(`×${DAILY_BONUS}`) : ""), aside: () => (this.#doubles ? t("your first run today banks double") : "") };
  }

  /**
   * Whether today's daily run still banks double.
   *
   * @returns Whether it does
   */
  get #doubles(): boolean {
    return bankRate(this.#progress, dayOf(Date.now())) > 1;
  }

  /**
   * Builds the line that picks a run's threat, once the player has unlocked any. A daily run is the same
   * for everyone, so it has none.
   *
   * @returns The line, or nothing
   */
  #threatChoice(): readonly TItem[] {
    const top = topThreat(this.#progress);

    if (top === 0 || this.#daily) {
      return [];
    }

    return [{
      kind: "choice",
      label: t("Threat"),
      count: top + 1,
      picked: () => this.#choice.threat,
      pick: tier => this.#pick({ threat: tier }),
      name: tier => (tier === 0 ? t("None") : String(tier)),
      describe: tier => (tier === 0 ? t("The usual horde for the usual pay") : ARMORY.find(({ key }) => key === `threat:${tier}`)?.description ?? ""),
    }];
  }

  /**
   * Lists the makes of car the player has unlocked.
   *
   * @returns The makes
   */
  get #makes(): readonly TVehicleId[] {
    return VEHICLE_IDS.filter(make => !this.#lockedBy(`vehicle:${make}`));
  }

  /**
   * Has a room the player settles raced in only in a car of theirs, and no race run in it without one.
   *
   * @param mode The mode
   * @param car The car a race is run in
   * @returns What's played in it, and the car
   */
  #raced(mode: TModeId, car: TVehicleId): Pick<TRunChoice, "car" | "mode"> {
    const makes = this.#makes;
    const [first] = makes;

    return first ? { mode, car: makes.includes(car) ? car : first } : { mode: mode === "race" ? "survival" : mode, car };
  }

  /**
   * Builds the line that picks the car a race is run in, with what the armory asks for one that isn't the player's yet.
   *
   * @param makes The makes there are to pick from
   * @returns The line, or none for any other mode
   */
  #carChoice(makes: readonly TVehicleId[]): readonly TChoiceItem[] {
    const at = (index: number): TArmoryItem => itemOf(`vehicle:${makes[index] ?? "pickup"}`);

    return this.#choice.mode !== "race"
      ? []
      : [{
          kind: "choice",
          label: t("Car"),
          count: makes.length,
          picked: () => Math.max(0, makes.indexOf(this.#choice.car)),
          pick: index => this.#pick({ car: makes[index] ?? "pickup" }),
          name: index => at(index).name,
          describe: index => at(index).description,
          picture: index => armoryPicture(at(index)),
          more: index => this.#deedLines(at(index)),
        }];
  }

  /**
   * Lists the armory's shelves with anything on them: threat has none until the player has held out long
   * enough to want it.
   *
   * @returns The shelves
   */
  get #shelves(): readonly TShelf[] {
    return SHELVES.filter(shelf => this.#stockOn(shelf).length > 0);
  }

  /**
   * Lists what's on one of the armory's shelves.
   *
   * @param shelf The shelf
   * @returns The things
   */
  #stockOn(shelf: TShelf): readonly TArmoryItem[] {
    return ARMORY.filter(item => shelf.kinds.includes(item.kind) && onShow(this.#progress, item, this.#owned));
  }

  /**
   * Builds the button to the armory, green while the player can afford something there.
   *
   * @returns The button
   */
  #armoryButton(): TButtonItem {
    const count = (): number => SHELVES.reduce((sum, shelf) => sum + this.#readyOn(shelf).length, 0);

    return { kind: "button", label: t("Armory"), use: () => this.show("armory"), aside: () => (count() > 0 ? t("{count} in reach", { count: count() }) : ""), ready: () => count() > 0 };
  }

  /**
   * Builds an item's row.
   *
   * @param item The item
   * @param index Its place in the list
   * @returns The row
   */
  #row(item: TItem, index: number): HTMLElement {
    const row = item.kind === "level"
      ? this.#slider(item.label, item.key)
      : item.kind === "field"
        ? this.#fieldRow(item)
        : button(`menu__item menu__item--${item.kind} plate--steel`, item.kind === "unlock" ? item.unlock.name : item.kind === "tab" ? item.shelf.name : item.label, () => this.#use(this.#items[index] ?? item));

    row.style.setProperty("--index", String(index));

    if (item.kind === "choice") {
      row.append(...(item.picture ? [icon("menu__picture")] : []), label(item.label), element("span", "menu__value"), element("span", "menu__detail one-of"), ...(item.more ? [element("span", "menu__more")] : []));
    }
    else if (item.kind === "unlock") {
      const picture = icon("menu__picture");

      picture.loading = "lazy";
      picture.src = armoryPicture(item.unlock);
      row.style.setProperty("--glow", item.unlock.color);
      row.append(picture, label(item.unlock.name), element("span", "menu__value"), element("span", "menu__detail"), element("span", "menu__more"), ...(item.unlock.deed ? [deedRow()] : []), element("span", "menu__toward"));
    }
    else if (item.kind === "toggle" || item.kind === "lead" || item.kind === "binding") {
      row.append(label(item.label), element("span", "menu__value"));
    }
    else if (item.kind === "button") {
      row.append(chip("menu__text", item.label), element("span", "menu__badge"));
    }
    else if (item.kind === "tab") {
      row.append(chip("menu__text", item.shelf.name), element("span", "menu__count"));
    }

    for (const type of ["pointermove", "focusin"] as const) {
      row.addEventListener(type, () => {
        if (this.#highlighted !== index) {
          this.#highlighted = index;
          this.#showHighlight();
        }
      });
    }

    return row;
  }

  /**
   * Builds the line of something to type in. Its keys stay in it, so typing a P or S types rather than go
   * back or move; Escape goes back, and the arrows move the highlight. Releases still reach the game, so a
   * key held as the field takes the keys isn't left held.
   *
   * @param item What's typed there
   * @returns The row
   */
  #fieldRow(item: TFieldItem): HTMLElement {
    const row = element("label", `menu__item menu__item--field${item.code ? " menu__item--code" : ""} plate--steel`);
    const field = element("input", "menu__field");

    field.type = "text";
    field.placeholder = item.placeholder;
    field.ariaLabel = item.label;
    field.maxLength = item.length;
    field.spellcheck = false;
    field.autocomplete = "off";
    field.autocapitalize = item.code ? "characters" : "off";
    field.value = item.text?.() ?? "";
    field.addEventListener("input", () => item.typed?.(field.value));
    field.addEventListener("keydown", (event) => {
      event.stopPropagation();

      if (event.key === "Enter") {
        item.enter(field.value);
      }
      else if (event.key === "Escape") {
        this.#back();
      }
      else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        this.#move(event.key === "ArrowUp" ? -1 : 1);
      }
    });
    row.append(field);

    return row;
  }

  /**
   * Shows how one of the armory's tabs stands: whether it's open, and how much on its shelf the
   * player can afford, or else has unlocked.
   *
   * @param row Its line
   * @param shelf Its shelf
   */
  #refreshTab(row: HTMLElement, shelf: TShelf): void {
    const all = ARMORY.filter(({ kind }) => shelf.kinds.includes(kind));
    const ready = this.#readyOn(shelf).length;
    const count = row.querySelector<HTMLElement>(".menu__count");
    const text = ready > 0 ? t("{count} in reach", { count: ready }) : t("{count} of {all}", { count: all.filter(({ key }) => this.#owned.has(key)).length, all: all.length });

    row.classList.toggle("menu__item--open", shelf === this.#shelf);
    row.classList.toggle("menu__item--waiting", ready > 0);
    row.setAttribute("aria-pressed", String(shelf === this.#shelf));
    row.setAttribute("aria-label", `${shelf.name}, ${text}`);

    if (count) {
      setText(count, text);
    }
  }

  /**
   * Shows how one thing in the armory stands: owned, new, or its price and how near the bank is to it, with what else it
   * asks for.
   *
   * @param row Its line
   * @param unlock What it is
   */
  #refreshUnlock(row: HTMLElement, unlock: TArmoryItem): void {
    const owned = this.#owned.has(unlock.key);
    const ready = this.#canAfford(unlock);
    const needed = owned ? null : neededFor(this.#owned, unlock);
    const share = needed ? 0 : Math.min(1, this.#progress.bank / unlock.price);
    const note = needed ? t("Unlock first: {name}", { name: needed.name }) : unlock.note;
    const value = row.querySelector<HTMLElement>(".menu__value");
    const detail = row.querySelector<HTMLElement>(".menu__detail");
    const more = row.querySelector<HTMLElement>(".menu__more");
    const line = row.querySelector<HTMLElement>(".menu__deed");
    const { deed } = unlock;
    const asked = deed && !owned ? deedLine(this.#progress.done, deed) : null;
    const state = this.#progress.fresh.includes(unlock.key) ? t("In your next run") : owned ? t("Unlocked") : points(unlock.price);

    row.classList.toggle("menu__item--owned", owned);
    row.classList.toggle("menu__item--short", !owned && share < 1);
    row.classList.toggle("menu__item--ready", ready);
    row.style.setProperty("--share", share.toFixed(3));
    row.setAttribute("aria-label", [`${unlock.name}, ${owned ? state : t("{points} points", { points: state })}`, unlock.description, ...(note === null ? [] : [note]), ...(asked ? [`${asked.goal}, ${asked.count}`] : [])].join(". "));

    if (value && detail && more) {
      setText(value, state);
      setText(detail, unlock.description);
      setText(more, note ?? "");
    }

    if (line) {
      line.hidden = !asked;

      if (asked) {
        showDeed(line, asked);
      }
    }
  }

  /**
   * Checks whether the player can unlock something in the armory now.
   *
   * @param item It
   * @returns Whether they have
   */
  #canAfford(item: TArmoryItem): boolean {
    return canBuy(this.#progress, item, this.#owned);
  }

  /**
   * Says what keeps the player from something in the armory: the points they lack, or else that it asks for more than
   * those.
   *
   * @param item It
   * @returns What it is, or `null` when they can have it
   */
  #lackFor(item: TArmoryItem): TNullable<string> {
    const left = item.price - this.#progress.bank;

    return this.#canAfford(item) ? null : left > 0 ? t("{points} to go", { points: points(left) }) : t("Locked");
  }

  /**
   * Lists what the player can unlock now from one of the armory's shelves.
   *
   * @param shelf The shelf
   * @returns The things
   */
  #readyOn(shelf: TShelf): readonly TArmoryItem[] {
    return ARMORY.filter(item => shelf.kinds.includes(item.kind) && this.#canAfford(item));
  }

  /**
   * Finds what in the armory still holds something back.
   *
   * @param held Its key there
   * @returns Its place in the armory, or `null` when it's the player's, or was never in there
   */
  #lockedBy(held: string): TNullable<TArmoryItem> {
    const item = ARMORY.find(({ key }) => key === held);

    return item && !this.#owned.has(item.key) ? item : null;
  }

  /**
   * What the armory still holds back of the run as picked: whom it's played as, or the car it's raced in.
   *
   * @returns It, or `null` when the run can start
   */
  get #lock(): TNullable<TArmoryItem> {
    const { survivor, mode, car } = this.#choice;

    return this.#lockedBy(`survivor:${survivor}`) ?? (mode === "race" ? this.#lockedBy(`vehicle:${car}`) : null);
  }

  /**
   * Shows what the armory asks for something besides coins, as long as it isn't the player's.
   *
   * @param item The thing
   * @returns The line, or none
   */
  #deedLines(item: TArmoryItem): readonly HTMLElement[] {
    const deed = this.#lockedBy(item.key)?.deed;

    return deed ? [showDeed(deedRow(), deedLine(this.#progress.done, deed))] : [];
  }

  /**
   * Says what's special about the run being set up: that it's today's, or what the last visit to the
   * armory adds to it.
   *
   * @returns The line, or an empty text for nothing
   */
  #setupLine(): string {
    if (this.#daily) {
      return this.#doubles ? t("Today's town, the same for everyone, with what you've unlocked in it. Your first run today banks double.") : t("Today's town, the same for everyone, with what you've unlocked in it. You've had today's double, so this run banks as usual.");
    }

    const fresh = ARMORY.filter(item => this.#progress.fresh.includes(item.key)).map(item => item.name);

    return fresh.length > 0 ? t("New this run: {names}", { names: fresh.join(", ") }) : "";
  }

  /**
   * Tells what more there is to a survivor: their ability, and how far the player is with them, or with what the armory asks
   * for them.
   *
   * @param survivor The survivor
   * @returns The lines
   */
  #survivorMore(survivor: TSurvivorId): readonly HTMLElement[] {
    const deed = this.#even ? null : this.#lockedBy(`survivor:${survivor}`)?.deed;
    const ability = element("span", "one-of");

    setOneOf(ability, SURVIVOR_IDS.map((id) => {
      const { name, description, color } = ABILITIES[id];
      const line = element("span", "menu__ability");
      const title = chip("menu__ability-name", name);

      title.style.color = color;
      line.append(title, ` ${description}`);

      return line;
    }), SURVIVOR_IDS.indexOf(survivor));

    // There's no rank to speak of before they can be played.
    if (deed) {
      return [ability, showDeed(deedRow(), deedLine(this.#progress.done, deed))];
    }

    const { rank, share, next } = masteryOf(this.#progress.mastery[survivor] ?? 0);
    const mastery = element("span", "menu__mastery");

    mastery.append(chip("menu__rank", t("Rank {rank} of {all}", { rank, all: MASTERY.length })), barOf(share), chip("menu__rank-next", next === null ? t("Mastered") : t("{points} earned", { points: points(next) })));

    return [ability, mastery];
  }

  /**
   * Shows what a run banked, and how near that brings the cheapest thing left in the armory, which
   * leads there.
   *
   * @param summary The run
   * @param summary.banked What it banked, or `null` when it banked nothing
   * @param summary.threat The threat it was played at
   * @param summary.streak The days in a row it made, or `null` when it wasn't the day's first run
   * @param summary.tasks The day's tasks it finished
   */
  #showBanked({ banked, threat, streak, tasks }: TRunSummary): void {
    const next = nextItem(this.#progress);
    const lines: HTMLElement[] = [];

    if (banked) {
      const line = element("p", "menu__banked-line");

      line.append(
        chip("menu__banked-points stencil", inOrder(`+${points(banked.points)}`)),
        chip("menu__banked-text", banked.doubled ? t("banked, doubled for today's first daily run") : threat > 0 ? t("banked, {share} more for threat {threat}", { share: percent(threatOf(threat).pay - 1), threat }) : t("banked")),
        chip("menu__bank stencil", points(this.#progress.bank)),
      );
      lines.push(line);
    }

    // What the day paid on top: for playing it, and for the tasks done.
    if (streak) {
      lines.push(extraLine(streakPay(streak), streak === 1 ? t("First run today") : t("Day {days} in a row", { days: streak })));
    }

    lines.push(...tasks.map(({ goal, target }) => extraLine(TASK_PAY.each, goal(target))));

    if (tasks.length > 0 && taskViews(this.#progress, dayOf(Date.now())).every(({ paid }) => paid)) {
      lines.push(extraLine(TASK_PAY.all, t("All of today's tasks")));
    }

    if (next && (banked || this.#progress.bank > 0)) {
      const { name, price, deed } = next;
      const goal = button(`menu__next${this.#canAfford(next) ? " menu__next--ready" : ""}`, t("Armory: {name}", { name }), () => this.show("armory"));
      const open = deedShare(this.#progress.done, deed) < 1 ? deed : null;

      goal.append(icon("menu__picture", armoryPicture(next)), chip("menu__next-name", name), chip("menu__next-left", this.#lackFor(next) ?? t("Ready to unlock")), barOf(Math.min(1, this.#progress.bank / price)), ...(open ? [showDeed(deedRow(), deedLine(this.#progress.done, open))] : []));
      lines.push(goal);
    }

    this.#banked.replaceChildren(...lines);
  }

  /**
   * Moves the highlight to a line, and brings it into view.
   *
   * @param index The line
   */
  #highlight(index: number): void {
    if (index === this.#highlighted) {
      return;
    }

    const item = this.#items[index];
    const between = this.#items[this.#highlighted]?.kind === "tab";

    // Coming up from the cards lands on the open tab; going from tab to tab opens each.
    this.#highlighted = item?.kind === "tab" && !between ? this.#items.findIndex(tab => tab.kind === "tab" && tab.shelf === this.#shelf) : index;
    this.#actions.moved();

    if (item?.kind === "tab" && between) {
      this.#open(item.shelf);
    }

    this.#showHighlight();
    this.#rows[this.#highlighted]?.scrollIntoView({ block: "nearest" });
  }

  /**
   * Finds the line nearest the highlighted one a way from it, as they stand on the screen, where some
   * stand side by side. Past the last going up or down comes the first from the other end. A choice takes
   * going sideways for itself, so one as tall as several beside it comes right before the first of those.
   *
   * @param across Which way across, -1 for left, 1 for right, or 0
   * @param down Which way down, -1 for up, 1 for down, or 0
   * @returns The line's index, or the highlighted one's with none that way
   */
  #toward(across: number, down: number): number {
    const boxes = this.#rows.map(row => row.getBoundingClientRect());
    const from = boxes[this.#highlighted];

    if (!from) {
      return 0;
    }

    // The armory's tabs and its last button stay put as its cards scroll under them, as a room's buttons do.
    const scrolls = this.#screen === "armory" || ROOM_SCREENS.has(this.#screen);
    const pinned = (index: number): number => (!scrolls ? 0 : this.#items[index]?.kind === "tab" ? -PINNED : this.#items[index]?.kind === "button" ? PINNED : 0);
    const apart = boxes.map((box, index) => ({ index, x: box.left - from.left, y: box.top - from.top + pinned(index) - pinned(this.#highlighted) }));

    if (across !== 0) {
      return apart.filter(({ x, y }) => Math.abs(y) < SAME_LINE && x * across > SAME_LINE).toSorted((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]?.index ?? this.#highlighted;
    }

    const beside = (index: number): number => {
      const taller = from.height - (boxes[index]?.height ?? 0);
      const { kind } = this.#items[taller > 0 ? this.#highlighted : index] ?? {};

      return kind === "choice" && Math.abs(taller) > SAME_LINE ? Math.sign(taller) * SAME_LINE * 2 : 0;
    };

    // The next line that way, or the farthest the other way once there's none; along it, the nearest across.
    const lines = apart.map(({ index, x, y }) => ({ index, x, y: Math.abs(y) < SAME_LINE ? beside(index) : y }));
    const ahead = lines.filter(({ y }) => y * down > SAME_LINE);
    const line = Math.min(...(ahead.length > 0 ? ahead : lines).map(({ y }) => y * down));

    return lines.filter(({ y }) => Math.abs(y * down - line) < SAME_LINE).toSorted((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]?.index ?? this.#highlighted;
  }

  /**
   * Shows what the records and daily screens have over their buttons.
   */
  #showBoard(): void {
    if (this.#screen === "records") {
      this.#showRecords();
    }
    else if (this.#screen === "daily") {
      this.#board.replaceChildren(...dayBoard(this.#progress, dayOf(Date.now())));
    }
    else if (this.#screen === "lobby") {
      const { gathering } = this.#room;
      const boarded = JSON.stringify({ ...gathering, startsIn: isDefined(gathering?.startsIn) });
      const sign = this.#board.querySelector(".lobby__code");

      // Built again only when there's more to it than the clock, for no one in it to come in anew each second.
      if (sign instanceof HTMLElement && gathering && boarded === this.#boarded) {
        setText(sign, lobbySign(gathering));
      }
      else {
        this.#board.replaceChildren(...lobbyBoard(gathering));
      }

      this.#boarded = boarded;
    }
  }

  /**
   * Shows the records screen's board: the mode's best runs, and every milestone, lit once reached.
   */
  #showRecords(): void {
    const records = recordsFor(this.#progress, this.#recordsMode, this.#recordsShared).slice(0, RECORDS_SHOWN);
    const best = element("section", "menu__board-part");
    const runs = element("ol", "menu__records");
    const milestones = element("section", "menu__board-part");
    const goals = element("ul", "menu__milestones");
    const reached = MILESTONES.filter(milestone => this.#progress.milestones.includes(milestone.id)).length;

    runs.append(...records.map((record, index) => recordLine(record, index + 1)));

    if (records.length === 0) {
      runs.append(chip("menu__empty", t("No runs yet")));
    }

    goals.append(...MILESTONES.map(milestone => milestoneLine(milestone, this.#progress.milestones.includes(milestone.id))));
    best.append(chip("menu__heading stencil", t("Best runs · {mode}", { mode: MODES[this.#recordsMode].name })), runs);
    milestones.append(chip("menu__heading stencil", t("Milestones · {count} of {all}", { count: reached, all: MILESTONES.length })), goals);
    this.#board.replaceChildren(best, milestones);
  }

  /**
   * Picks between the records screen's best runs alone and with others, once there are any of those.
   *
   * @returns The line, or none
   */
  #companyChoice(): readonly TChoiceItem[] {
    if (!this.#progress.records.some(isShared)) {
      return [];
    }

    const ways = [
      { name: t("Alone"), means: t("Your best runs on your own") },
      { name: t("Co-op"), means: t("Your best runs with friends") },
    ] as const;

    return [eitherChoice(t("Runs"), ways, () => this.#recordsShared, (shared) => {
      this.#recordsShared = shared;
      this.#showBoard();
    })];
  }

  /**
   * Gets the field to type in, on a screen with one.
   *
   * @returns The field, or `null`
   */
  #field(): HTMLInputElement | null {
    return this.#list.querySelector<HTMLInputElement>(".menu__field");
  }

  /**
   * Goes on to pick who to play as, and how, before a run.
   *
   * @param seed The seed typed, or `null` for a random town
   * @param daily Whether it's today's run
   */
  #setUp(seed: TNullable<string>, daily = false): void {
    this.#actions.used();
    this.#pendingSeed = seed;
    this.#daily = daily;
    this.#pick({ mode: this.#runMode });
    this.show("setup");
  }

  /**
   * Starts the run as picked: in the seed's town, if one was typed.
   */
  #start(): void {
    const locked = this.#lock;

    if (locked) {
      this.#actions.buy(locked);
    }
    else if (this.#daily) {
      this.#actions.playDaily(this.#choice);
    }
    else if (isDefined(this.#pendingSeed)) {
      this.#actions.playSeed(this.#pendingSeed, this.#choice);
    }
    else {
      this.#actions.play(this.#choice);
    }
  }

  /**
   * Calls off the run being started, if it's still loading or couldn't. One others start too goes on.
   */
  #cancelPlay(): void {
    if (isDefined(this.#loading) && !this.#room.here) {
      this.#actions.cancelPlay();
    }
  }

  /**
   * Steps a choice to the next or previous option, round and round.
   *
   * @param item The choice
   * @param step Back (-1) or on (1)
   */
  #step(item: TChoiceItem, step: number): void {
    this.#cancelPlay();
    item.pick((item.picked() + step + item.count) % item.count);

    // A race has a car to pick too.
    if (this.#screen === "setup") {
      this.#reline("setup");
    }

    this.#refresh();
  }

  /**
   * Shows the run's seed, ready to copy.
   */
  #showSeed(): void {
    setText(this.#seedLine, t("Seed {seed}", { seed: this.#seed }));
    this.#seedLine.title = t("Copy the seed");
  }

  /**
   * Copies the run's seed, so the town can be shared and played again.
   */
  #copySeed(): void {
    this.#actions.used();
    void navigator.clipboard?.writeText(this.#seed).then(() => {
      setText(this.#seedLine, t("Seed {seed} copied", { seed: this.#seed }));
    }, () => {});
  }

  /**
   * Shares how the last run went, with a link to its town, and says how that went on the button.
   */
  #share(): void {
    const run = this.#ended;

    if (!run) {
      return;
    }

    void share(shareText(run), shareLink(run, this.#seed)).then((shared) => {
      this.#shared = shared;

      if (this.#screen === "over") {
        this.#refresh();
      }
    });
  }

  /**
   * Builds a level's row: its name, a slider and its value.
   *
   * @param name The name
   * @param key The preference it sets
   * @returns The row
   */
  #slider(name: string, key: TLevelPreference): HTMLElement {
    const row = element("label", "menu__item menu__item--level plate--steel");
    const slider = element("input", "menu__slider");

    slider.type = "range";
    slider.min = "0";
    slider.max = String(LEVEL_STEPS);
    slider.step = "1";
    slider.addEventListener("input", () => {
      this.#setPreferences({ ...this.#preferences, [key]: clampLevel(Number(slider.value) / LEVEL_STEPS) });
    });
    row.append(label(name), slider, element("span", "menu__value"));

    return row;
  }

  /**
   * Takes no presses for a moment, as the screen that comes up now does so in the middle of a fight.
   */
  #holdBack(): void {
    this.#heldAt = performance.now();
    this.#heldFrames = 0;
  }

  /**
   * Uses an item: presses a button or flips a toggle. Levels are set by sliding.
   *
   * @param item The item
   */
  #use(item: TItem): void {
    if ((this.#screen === "fallen" || this.#screen === "over") && (performance.now() - this.#heldAt < HELD_BACK.ms || this.#heldFrames < HELD_BACK.frames)) {
      return;
    }

    // Pressing the one that waits for a key again leaves it as it is.
    const waiting = this.#listening?.action;

    this.#stopListening();
    this.#actions.used();

    if (item.kind === "button" || item.kind === "lead") {
      item.use();
    }
    else if (item.kind === "binding") {
      if (item.action !== waiting) {
        this.#listen(item.action);
      }
    }
    else if (item.kind === "toggle") {
      item.flip();
    }
    else if (item.kind === "field") {
      // A keyboard or gamepad lands in the field, to type.
      this.#field()?.focus();
    }
    else if (item.kind === "choice") {
      this.#step(item, 1);
    }
    else if (item.kind === "tab") {
      this.#highlighted = this.#items.indexOf(item);
      this.#open(item.shelf);
    }
    else if (item.kind === "unlock" && !this.#owned.has(item.unlock.key)) {
      this.#actions.buy(item.unlock);
    }
  }

  /**
   * Leaves the screen: settings go back to where they were opened from, the seed screen to the
   * title, and the pause screen resumes.
   */
  #back(): void {
    if (this.#screen === "seed" || this.#screen === "records" || this.#screen === "daily" || this.#screen === "together") {
      this.#actions.used();
      this.show("title");
    }
    else if (this.#screen === "lobby") {
      // Others are there with them, so leaving takes a press of its own.
      this.#field()?.blur();
      this.#highlight(this.#items.length - 1);
    }
    else if (this.#screen === "custom") {
      this.#actions.used();
      this.show("lobby");
    }
    else if (this.#screen === "armory") {
      this.#actions.used();

      // Back to how the run went, with how near the next unlock is now.
      if (this.#returnTo === "over") {
        this.comeBack();
      }
      else {
        this.show(this.#returnTo);
      }
    }
    else if (this.#screen === "setup") {
      this.#actions.used();
      this.show(isDefined(this.#pendingSeed) ? "seed" : this.#daily ? "daily" : "title");
    }
    else if (this.#screen === "settings") {
      this.#actions.used();
      this.show(this.#returnTo);
    }
    else if (this.#screen === "comfort" || this.#screen === "controls") {
      this.#actions.used();

      if (this.#preferences.language === this.#asked) {
        this.show("settings");
      }
      else {
        window.location.reload();
      }
    }
    else if (this.#screen === "paused") {
      this.#actions.used();
      this.#actions.resume();
    }
  }

  /**
   * Changes the preferences and shows them.
   *
   * @param preferences The new preferences
   */
  #setPreferences(preferences: TPreferences): void {
    this.#preferences = preferences;
    this.#actions.change(preferences);
    this.#refresh();
  }

  /**
   * Lights up the highlighted line.
   */
  #showHighlight(): void {
    const highlighted = this.#rows[this.#highlighted];
    const focusable = highlighted?.querySelector<HTMLElement>(".menu__slider") ?? highlighted;

    // Keyboard focus follows the highlight, once the player has tabbed into the menu.
    if (this.#root.contains(document.activeElement) && isDefined(focusable) && document.activeElement !== focusable) {
      focusable.focus();
    }

    this.#rows.forEach((row, index) => row.classList.toggle("menu__item--highlighted", index === this.#highlighted));
  }

  /**
   * Shows the highlight and every value.
   */
  #refresh(): void {
    this.#showHighlight();
    setText(this.#bank, points(this.#progress.bank));

    this.#items.forEach((item, index) => {
      const row = this.#rows[index];

      if (!isDefined(row)) {
        return;
      }

      const value = row.querySelector<HTMLElement>(".menu__value");

      if (item.kind === "button") {
        const text = item.text?.() ?? item.label;
        const badge = item.badge?.() ?? "";
        const aside = item.aside?.() ?? "";
        const [said, corner] = row.querySelectorAll<HTMLElement>(".menu__text, .menu__badge");

        row.classList.toggle("menu__item--ready", item.ready?.() ?? false);

        if (said && corner) {
          setText(said, text);
          setText(corner, badge);
          corner.hidden = badge === "";
          row.setAttribute("aria-label", aside === "" ? text : `${text}, ${aside}`);
        }
      }

      if (item.kind === "tab") {
        this.#refreshTab(row, item.shelf);
      }

      if (item.kind === "unlock") {
        this.#refreshUnlock(row, item.unlock);
      }

      if (item.kind === "level") {
        const level = this.#preferences[item.key];
        const slider = row.querySelector<HTMLInputElement>(".menu__slider");

        if (slider) {
          slider.value = String(Math.round(level * LEVEL_STEPS));
          slider.style.setProperty("--level", `${level * 100}%`);
        }

        if (value) {
          setText(value, percent(level));
        }
      }
      else if (item.kind === "toggle") {
        const on = item.on();

        row.setAttribute("aria-pressed", String(on));

        if (value) {
          setText(value, on ? t("On") : t("Off"));
        }
      }
      else if (item.kind === "lead") {
        const state = item.state();

        row.setAttribute("aria-label", `${item.label}: ${state}`);

        if (value) {
          setText(value, `${state} ›`);
        }
      }
      else if (item.kind === "binding") {
        const waiting = this.#listening?.action === item.action;
        const caps = [pressFor(item.action, "keyboard"), ...(onPad(item.action) ? [pressFor(item.action, "gamepad")] : [])];

        row.setAttribute("aria-label", `${item.label}: ${waiting ? t("press a key") : caps.join(", ")}`);

        if (value) {
          value.replaceChildren(...(waiting ? [chip("menu__waiting", t("Press a key…"))] : caps.map((cap, index) => chip(`menu__cap${index === 1 ? " menu__cap--pad" : ""}`, cap))));
        }
      }
      else if (item.kind === "choice") {
        const index = item.picked();
        const detail = row.querySelector<HTMLElement>(".menu__detail");
        const picture = row.querySelector<HTMLImageElement>(".menu__picture");

        if (value) {
          setText(value, `‹ ${item.name(index)} ›`);
        }

        if (detail) {
          setOneOf(detail, Array.from({ length: item.count }, (_, one) => chip("", item.describe(one))), index);
        }

        if (picture && item.picture && picture.getAttribute("src") !== item.picture(index)) {
          picture.src = item.picture(index);
        }

        const more = row.querySelector<HTMLElement>(".menu__more");

        if (more && item.more) {
          setParts(more, item.more(index));
        }

        row.setAttribute("aria-label", `${item.label}: ${item.name(index)}. ${item.describe(index)}`);
      }
    });
  }
}
