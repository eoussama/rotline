import type { TNullable } from "@eoussama/core";
import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TBindable } from "../core/bindings";
import type { TCallout } from "../core/feel";
import type { THealth } from "../core/health";
import type { TStatChange } from "../core/loadout";
import type { TBlockReason, TOffer } from "../core/stations";
import type { TTips } from "../core/tips";
import type { TAction, TDevice } from "../input/player-input";
import type { TAbilityView } from "../systems/ability";
import type { TGoalView } from "../systems/goals";
import type { TCarView } from "./car-plate";
import type { TMateView } from "./crew-panel";
import type { THudMatch } from "./match-view";
import type { THudRace } from "./race-view";
import type { TSpecialView } from "./special-card";
import type { TWaymark } from "./waymarks";

import { isDefined } from "@eoussama/core";
import { explosiveIcon } from "../art/explosives";
import { EXPLOSIVE_KINDS } from "../content/explosives";
import { TIP_KEYS, TIPS, tipText } from "../content/tips";
import { DEFAULT_BINDINGS } from "../core/bindings";
import { rollToward } from "../core/feel";
import { points } from "../core/format";
import { fixed, GAP, inOrder, t } from "../core/words";
import { CANCEL_KEYS, moveKeys, pressFor } from "../input/controls";
import { IconUrls } from "../resources";
import { CarPlate } from "./car-plate";
import { CrewPanel } from "./crew-panel";
import { button, chip, element, icon, playButton, replay, setHidden, setText, setTicking } from "./dom";
import { KillFeed } from "./kill-feed";
import { RaceStrip } from "./race-strip";
import { SpecialCard } from "./special-card";
import { Waymarks } from "./waymarks";

import "./theme.css";
import "./hud.css";



/**
 * Words the controls hint, leaving out explosives and building while they're still locked.
 *
 * @param device The device used last
 * @param pouch The most of each explosive carried, none while it's locked
 * @param builds Whether there's anything to build with
 * @returns The hint
 */
function hintFor(device: TDevice, pouch: THudWeapons["pouch"], builds: boolean): string {
  if (device === "touch") {
    return [t("Left thumb moves"), t("Right thumb aims and shoots"), t("Tap or hold a prompt to use it"), t("Kills charge your ability"), ...(builds ? [t("The hammer builds")] : [])].join(" · ");
  }

  const mouse = device === "keyboard";
  const press = (action: TBindable): string => pressFor(action, device);

  return [
    mouse ? t("{keys} moves", { keys: moveKeys() }) : t("Left stick moves"),
    mouse ? t("Mouse aims") : t("Right stick aims"),
    mouse ? t("Click shoots") : t("{key} shoots", { key: press("shoot") }),
    mouse ? t("Right click or {key} swings", { key: press("melee") }) : t("{key} swings", { key: press("melee") }),
    t("{key} uses your ability", { key: press("ability") }),
    ...(pouch.grenade > 0 ? [t("{key} throws a grenade", { key: press("grenade") })] : []),
    ...(pouch.mine > 0 ? [t("{key} plants a bomb", { key: press("plant") })] : []),
    mouse ? t("{key} or wheel swaps", { key: press("swap") }) : t("{key} swaps", { key: press("swap") }),
    t("{key} reloads", { key: press("reload") }),
    ...(builds ? [t("{key} builds", { key: press("build") })] : []),
    t("{key} uses", { key: press("interact") }),
    mouse ? t("Esc pauses") : t("Start pauses"),
  ].join(" · ");
}

/**
 * Words the controls hint for a race, which is all at the wheel.
 *
 * @param device The device used last
 * @returns The hint
 */
function raceHintFor(device: TDevice): string {
  const tip = TIPS.find(({ id }) => id === "drive");
  const drives = tip ? [tipText(tip, device).replaceAll(GAP, (_, part: string) => pressFor(TIP_KEYS[part] ?? "interact", device))] : [];

  return [...drives, device === "touch" ? t("Stuck? Hold the prompt to go back to the last checkpoint") : t("Stuck? Hold {key} to go back to the last checkpoint", { key: pressFor("interact", device) })].join(" · ");
}

/**
 * What using something is pressed with, on a device.
 *
 * @param device The device
 * @returns The key or button, or what to do by touch
 */
function useKey(device: TDevice): string {
  return device === "touch" ? t("Tap") : pressFor("interact", device);
}

/**
 * What throws what the player carries, on a device.
 *
 * @param device The device
 * @returns The key or button, or what to do by touch
 */
function throwKey(device: TDevice): string {
  return device === "gamepad" ? pressFor("shoot", device) : device === "touch" ? t("Shoot") : t("Click");
}

/**
 * What turns what the player carries, on a device: what reloads.
 *
 * @param device The device
 * @returns The key or button, or what to do by touch
 */
function turnKey(device: TDevice): string {
  return device === "touch" ? t("Reload") : pressFor("reload", device);
}

/**
 * Lays out a tip: its words, with each key or button it names in a cap of its own.
 *
 * @param text What it says, with a gap for each key, such as `{reload}`
 * @param device The device used last
 * @returns Its parts, in reading order
 */
function tipParts(text: string, device: TDevice): (string | HTMLElement)[] {
  // Split around a gap's name, every other part is one.
  return text.split(GAP).map((part, index) => {
    if (index % 2 === 0) {
      return part;
    }

    const action = TIP_KEYS[part];

    return chip("hud__key", action ? pressFor(action, device) : part === "move" ? moveKeys() : device === "keyboard" ? t("click") : pressFor("shoot", device));
  }).filter(part => part !== "");
}

/**
 * How the score rolls up to what was earned: how fast, and how long points coming in close
 * together count as one gain under it, in seconds.
 */
const SCORE_ROLL = { rate: 11, merge: 0.6 } as const;

/**
 * The biggest call's tier: bigger calls are shown as this one.
 */
const CALL_TIERS = 4;

/**
 * How hot the fight must run for the combo multiplier to burn.
 */
const BLAZING = 0.75;

/**
 * How the prompt reacts when used: a gold pop when it works, a red shake when it's refused.
 */
export type TPromptReaction = "success" | "fail";

/**
 * How far over a prompt what was paid for it starts floating up, in pixels.
 */
const SPENT_RISE = 24;

/**
 * The classes that play each reaction.
 */
const PROMPT_REACTIONS = ["hud__prompt--success", "hud__prompt--fail"] as const;

/**
 * Why a station can't be used, as the prompt says it.
 */
const BLOCKED: Readonly<Record<TBlockReason, (offer: TOffer) => string>> = {
  armory: () => t("Unlock it in the Armory"),
  locked: offer => t("Opens at {points} earned", { points: points(offer.scoreGate) }),
  points: offer => t("Needs {points} points", { points: points(offer.price) }),
  owned: () => t("Already yours"),
  full: () => t("Ammo full"),
  occupied: () => t("A zombie is in the way"),
  busy: () => t("Running"),
  cooling: () => t("Cooling down"),
  noRoom: () => t("No room here"),
  empty: () => t("You carry all it has"),
  whole: () => t("In good shape"),
  parts: offer => offer.needs ?? "",
  fallen: () => t("All your pugs are down"),
};

/**
 * Fills a prompt: the key to press in a big gold cap, what it does in large type, and under that a
 * line of what goes with it, such as its price.
 *
 * @param prompt The prompt
 * @param key The key to press, or `null` when there's none to show
 * @param action What it does
 * @param details What goes under it, if anything
 * @param color The color its action is shown in, if not the usual
 */
function fillPrompt(prompt: HTMLElement, key: TNullable<string>, action: string, details: readonly HTMLElement[], color?: string): void {
  const body = element("span", "hud__prompt-body");
  const title = chip("hud__action", action);

  if (isDefined(color)) {
    title.style.color = color;
  }

  body.append(title);

  if (details.length > 0) {
    const line = element("span", "hud__prompt-line");

    line.append(...details);
    body.append(line);
  }

  prompt.replaceChildren(...(isDefined(key) ? [chip("hud__key hud__key--big", key)] : []), body);
}

/**
 * Builds a locked station's progress toward opening: how much of its score has been earned.
 *
 * @param earned The points earned this run
 * @param gate The points it opens at
 * @returns The bar
 */
function progressOf(earned: number, gate: number): HTMLSpanElement {
  const bar = element("span", "hud__unlock");
  const fill = element("span", "hud__unlock-fill");

  fill.style.width = `${Math.min(100, (earned / Math.max(gate, 1)) * 100)}%`;
  bar.append(fill);

  return bar;
}

/**
 * A short message in the middle of the screen, such as a round starting.
 */
export interface TBanner {
  readonly title: string;
  readonly subtitle?: string;
  /** The modifier the round comes with, named in its color */
  readonly twist?: TTwist;
}

/**
 * What the button that starts the next round early says: the round, the seconds until it starts by
 * itself, and the points for starting it now.
 */
export interface TEarlyStart {
  readonly round: string;
  readonly seconds: number;
  /** Playing with others: how many of them would start now, and whether the player is one, or `null` when it's up to the player alone */
  readonly votes: TNullable<{ readonly ready: number; readonly of: number; readonly mine: boolean }>;
  readonly bonus: number;
}

/**
 * A round's modifier, as the HUD names it.
 */
export interface TTwist {
  readonly name: string;
  /** Its color, as CSS */
  readonly color: string;
}

/**
 * A boss's health bar.
 */
export interface TBossBar {
  readonly name: string;
  /** Its health left, from 0 to 1 */
  readonly health: number;
}

/**
 * Builds an explosive's slot: its icon, with how many are carried on its corner.
 *
 * @param kind The explosive
 * @returns The slot and its count
 */
function explosiveSlot(kind: TExplosive): { readonly slot: HTMLElement; readonly count: HTMLElement; readonly key: HTMLElement } {
  const slot = element("span", "hud__slot hud__explosive frame");
  const count = element("span", "hud__explosive-count");
  const key = element("span", "hud__slot-key");

  // The grenade or bomb as the game draws it.
  slot.style.setProperty("--icon", `url("${explosiveIcon(kind)}")`);
  slot.append(count, key);

  return { slot, count, key };
}

/**
 * Builds a weapon's slot over the weapon panel: its picture, and the key that uses it.
 *
 * @returns The slot, its picture and its key
 */
function weaponSlot(): { readonly slot: HTMLElement; readonly picture: HTMLImageElement; readonly key: HTMLElement } {
  const slot = element("span", "hud__slot hud__weapon-slot frame");
  const picture = icon("hud__icon hud__slot-picture");
  const key = element("span", "hud__slot-key");

  slot.append(picture, key);

  return { slot, picture, key };
}

/**
 * Builds a touch button for something carried: a picture of it and, for explosives, how many are left.
 *
 * @param name Its class's modifier
 * @param label What it does, for screen readers
 * @param use Called when it's pressed
 * @returns The button, its picture and its count
 */
function carriedButton(name: string, label: string, use: () => void): { readonly root: HTMLButtonElement; readonly picture: HTMLImageElement; readonly count: HTMLElement } {
  const root = playButton(`hud__touch hud__touch--${name}`, label, use);
  const picture = icon("hud__icon hud__touch-picture");
  const count = element("span", "hud__explosive-count");

  root.append(picture, count);

  return { root, picture, count };
}

/**
 * The weapons the HUD shows.
 */
export interface THudWeapons {
  readonly gun: TGunId;
  /** Its icon's address, as it looks at its level */
  readonly picture: string;
  readonly gunName: string;
  /** How many upgrades the gun has taken */
  readonly level: number;
  /** The color of the tier its level falls in, as CSS */
  readonly tierColor: string;
  /** The icon's address of the other gun carried, or `null` */
  readonly other: TNullable<string>;
  readonly melee: TMeleeId;
  /** How many grenades and sensor bombs are carried */
  readonly explosives: Readonly<Record<TExplosive, number>>;
  /** The most of each carried at once: none while it's locked, when nothing about it shows */
  readonly pouch: Readonly<Record<TExplosive, number>>;
  /** How much fuel a melee weapon with a motor has left, from 0 to 1, or `null` for one without */
  readonly fuel: TNullable<number>;
}

/**
 * Magazines up to this many rounds show each round under the count; bigger ones show a bar.
 */
const MOST_ROUNDS_SHOWN = 40;

/**
 * The share of a magazine left at which the count turns to a warning.
 */
const LOW_AMMO = 0.25;

/**
 * What the picker shows whatever it's about.
 */
interface TPickerCards {
  /** The address of the picture of what's worked on: a gun as it looks once upgraded, or a car */
  readonly picture: string;
  /** Whether the pick is free, so it can't be canceled */
  readonly free: boolean;
  /** How long the player is still out of harm's way, and what share of it is left, or `null` with nobody else playing on meanwhile */
  readonly safe: TNullable<{ readonly seconds: number; readonly share: number }>;
  /** What rolling the cards again costs, and whether that's more than the player has; `null` with nothing else to roll */
  readonly reroll: TNullable<TPickerCost>;
  readonly choices: readonly TPickerCard[];
  /** The choice a gamepad or the arrow keys would pick */
  readonly highlighted: number;
}

/**
 * What something in the picker costs, and whether that's more than the player has.
 */
interface TPickerCost {
  readonly price: number;
  readonly short: boolean;
}

/**
 * The picker's contents: what the bench can do for a gun, or a repair station for a car.
 */
export type TPicker = TGunPicker | TCarPicker;

/**
 * What a repair station can do for a car, each card with a price of its own.
 */
interface TCarPicker extends TPickerCards {
  readonly kind: "car";
  /** The car's name */
  readonly car: string;
  /** The points the player has to spend */
  readonly points: number;
}

/**
 * What the bench can do for a gun.
 */
interface TGunPicker extends TPickerCards {
  readonly kind: "gun";
  /** The gun's name */
  readonly gun: string;
  /** The level the gun reaches with the pick */
  readonly level: number;
  /**
   * The tier at that level, whether this level is the first of it, and what reaching it brings,
   * if it is
   */
  readonly tier: { readonly name: string; readonly color: string; readonly up: boolean; readonly brings: TNullable<string> };
  /** The names of the mods the gun has already */
  readonly mods: readonly string[];
  /** What the gun can evolve into, and what that needs, or `null` once it has evolved */
  readonly evolution: TNullable<{ readonly name: string; readonly needs: readonly { readonly name: string; readonly owned: boolean }[] }>;
}

/**
 * A card the picker offers: a rank of a stat upgrade, a mod, a rule the gun's shots follow, or what it evolves into, and
 * at a repair station, to fix or fill a car, or a rank of something built into it.
 */
export interface TPickerCard {
  readonly name: string;
  readonly description: string;
  /** What it's badged as, for what changes how the gun plays */
  readonly badge?: keyof typeof PICK_BADGES;
  /** Its rank once picked, and its top one, or `null` when it has none */
  readonly rank?: { readonly at: number; readonly most: TNullable<number> };
  /** The stat it changes, before and after */
  readonly stat?: TStatChange;
  /** What it costs, for one with a price of its own */
  readonly cost?: TPickerCost;
}

/**
 * What the game hears from the upgrade picker's cards.
 */
export interface TPickerListeners {
  /** A card was clicked or tapped, to take it */
  readonly take: (index: number) => void;
  /** The mouse moved onto a card, or focus did, which moves the highlight there */
  readonly point: (index: number) => void;
}

/**
 * What a card that isn't a stat upgrade is badged as, and the class it adds.
 */
const PICK_BADGES = { mod: { text: t("Mod"), modifier: "picker__choice--mod" }, evolution: { text: t("Evolve"), modifier: "picker__choice--evolution" } } as const;

/**
 * What the picker's foot says to do with each device.
 */
const PICK_HINTS: Readonly<Record<TDevice, string>> = {
  keyboard: t("Press 1, 2 or 3, or choose with the arrows and press Enter"),
  gamepad: t("Choose with the D-pad and press A"),
  touch: t("Tap a card to take it"),
};

/**
 * The fuel a motor is low at, as a share of its tank.
 */
const LOW_FUEL = 0.25;

/**
 * The class that names the perks where there's only room for dots, such as a phone, once tapped, and how
 * long they stay named, in milliseconds.
 */
const PERKS_OPEN = "hud__perks--open";
const PERKS_OPEN_MS = 3000;

/**
 * How long the picker takes to close once a card is taken or the pick canceled, in milliseconds:
 * the card taken flares and flies off as the rest fall away.
 */
const PICKER_CLOSE_MS = 420;

/**
 * Builds the rank an upgrade reaches: pips out of its top rank, or the rank's number when it has
 * no top.
 *
 * @param ranked The rank, and its top one
 * @returns The rank's element
 */
function rankOf(ranked: NonNullable<TPickerCard["rank"]>): HTMLElement {
  const { at, most } = ranked;
  const rank = element("span", "picker__rank");

  if (most === null) {
    rank.textContent = t("Rank {rank}", { rank: at });

    return rank;
  }

  rank.append(...Array.from({ length: most }, (_, index) => element("span", index < at ? "picker__pip picker__pip--on" : "picker__pip")));

  return rank;
}

/**
 * Builds the stat an upgrade changes: its name over before and after, the after standing out, and
 * how much it changes.
 *
 * @param stat The stat, before and after
 * @returns The stat's element
 */
function statOf(stat: TStatChange): HTMLElement {
  const box = element("span", "picker__stat");
  const values = element("span", "picker__values");

  values.append(chip("picker__before", stat.before), chip("picker__arrow", "→"), chip("picker__after", stat.after));

  if (isDefined(stat.gain)) {
    values.append(chip("picker__gain", stat.gain));
  }

  box.append(chip("picker__stat-label", stat.label), values);

  return box;
}

/**
 * Builds what the gun can evolve into, and what that still needs, each ticked once it's had.
 *
 * @param evolution The evolution and its needs
 * @param evolution.name What the gun becomes
 * @param evolution.needs The mod and the perk it needs, and whether each is had
 * @returns The line's element
 */
function evolutionOf(evolution: NonNullable<TGunPicker["evolution"]>): HTMLElement {
  const line = element("span", "picker__evolution");

  line.append(chip("picker__extra-label", t("Evolves into {name}", { name: evolution.name })), ...evolution.needs.map(need => chip(need.owned ? "picker__need picker__need--owned" : "picker__need", need.name)));

  return line;
}

/**
 * Shows what something costs, in red when the player is short.
 *
 * @param cost What it costs
 * @returns Its element
 */
function costOf(cost: TPickerCost): HTMLElement {
  const { price, short } = cost;

  return chip(short ? "hud__cost hud__cost--short" : "hud__cost", points(price));
}

/**
 * Lists what a card the picker deals shows: its key and name, its rank or badge, the stat it changes, what it does, and
 * its price if it has one of its own.
 *
 * @param offered What it offers
 * @param index Its place among the cards
 * @returns Its parts
 */
function faceOf(offered: TPickerCard, index: number): HTMLElement[] {
  const { name, description, badge, rank, stat, cost } = offered;
  const head = element("span", "picker__card-head");

  head.append(chip("hud__key picker__key", String(index + 1)), chip("picker__name", name));

  return [
    head,
    ...(badge ? [chip("picker__badge", PICK_BADGES[badge].text)] : []),
    ...(rank ? [rankOf(rank)] : []),
    ...(stat ? [statOf(stat)] : []),
    chip("picker__text", description),
    ...(cost ? [costOf(cost)] : []),
  ];
}

/**
 * Builds a card the picker deals.
 *
 * @param offered What it offers
 * @param index Its place among the cards
 * @param on What the game hears from it
 * @returns The card
 */
function cardOf(offered: TPickerCard, index: number, on: TPickerListeners): HTMLButtonElement {
  const { name, badge, cost } = offered;
  const modifier = badge ? PICK_BADGES[badge].modifier : cost ? "picker__choice--priced" : "";
  const card = button(`picker__choice plate--steel ${modifier}`.trim(), name, () => on.take(index));

  // The mouse and the keys share one highlight: pointing at a card moves it there.
  for (const type of ["pointermove", "focusin"] as const) {
    card.addEventListener(type, () => on.point(index));
  }

  card.style.setProperty("--index", String(index));
  card.append(...faceOf(offered, index));

  return card;
}

/**
 * How building stands: whether the hammer is out, whether a gate goes up next, and whether the player
 * points at a piece they could take down.
 */
export interface TBuildingView {
  readonly active: boolean;
  readonly gate: boolean;
  readonly removable: boolean;
}

/**
 * How the player fares in a run with others while they're not on their feet.
 */
export interface TFallen {
  /** Down, being helped up by a teammate, out until the next round, or soon back in a match */
  readonly state: "down" | "helped" | "out" | "back";
  /** The share of their time that's left, or how far along helping them up is */
  readonly left: number;
  /** The seconds until they're back, for those who will be */
  readonly seconds?: number;
  /** Whether there's someone else to watch */
  readonly watches: boolean;
}

/**
 * What each of those is called.
 */
const FALLEN: Readonly<Record<Exclude<TFallen["state"], "back">, string>> = {
  down: t("You're down"),
  helped: t("A teammate is helping you up"),
  out: t("You're out until the next round"),
};

/**
 * The numbers the HUD shows each frame.
 */
export interface THudState {
  readonly health: THealth;
  readonly score: number;
  /** Every point earned this run, spent or not, which opens stations */
  readonly earned: number;
  readonly multiplier: number;
  /** How much of the combo's window is left before it ends, from 0 to 1 */
  readonly comboLeft: number;
  /** How hot the fight runs, from 0 to 1, which the multiplier burns with */
  readonly heat: number;
  /** The round number, or `null` in dev mode's endless one */
  readonly round: TNullable<number>;
  /** What the run's mode asks beside the round, such as the time left, or `null` */
  readonly goal: TNullable<string>;
  /** The modifier of the round being fought, or `null` */
  readonly twist: TNullable<TTwist>;
  /** The survivor's close-up */
  readonly portrait: string;
  readonly ammo: {
    readonly magazine: number;
    /** How many rounds a full magazine holds */
    readonly capacity: number;
    readonly reserve: number;
    /** Reload progress from 0 to 1, or `null` when not reloading */
    readonly reload: TNullable<number>;
  };
  readonly weapons: THudWeapons;
  /** The car the player is in, or `null` on foot */
  readonly car: TNullable<TCarView>;
  readonly ability: TAbilityView;
  /** It since the player let it go, or `null` with none going on */
  readonly special: TNullable<TSpecialView>;
  /** What the round asks for, or `null` when it asks nothing */
  readonly contract: TNullable<TGoalView>;
  /** How building stands, or `null` with nothing to build with */
  readonly building: TNullable<TBuildingView>;
  /** Where the run's mode wants the player next */
  readonly waymarks: readonly TWaymark[];
  /** The player's team, none in a run played alone */
  readonly mates: readonly TMateView[];
  /** How the player fares while down or out in a run with others, or `null` while they're up */
  readonly fallen: TNullable<TFallen>;
  /** What the station in reach offers, or `null` */
  readonly prompt: TNullable<TOffer>;
  readonly banner: TNullable<TBanner>;
  /** During a break, what starting the next round now pays, or `null` */
  readonly early: TNullable<TEarlyStart>;
  /** Something being called out, such as a long kill streak */
  readonly call: TNullable<TCallout>;
  /** The boss's health, while one is alive */
  readonly boss: TNullable<TBossBar>;
  /** The perks bought this run */
  readonly perks: readonly TChip[];
  /** The timed power-ups running, and the seconds each has left */
  readonly buffs: readonly TChip[];
  /** Whether nothing has come from the others for a while, in a run with them */
  readonly trouble: boolean;
  readonly alive: number;
  /** Zombies killed this run */
  readonly kills: number;
  /** How the match stands, in place of the round and what's killed, or `null` in a run */
  readonly match: TNullable<THudMatch>;
  /** How the race stands, in place of the round, or `null` in any other run */
  readonly race: TNullable<THudRace>;
  /** How ready each dash is, from 0 to 1: one, or more with Footwork */
  readonly cooldowns: readonly number[];
  /** The frame rate, or `null` to hide it, as the settings ask */
  readonly fps: TNullable<number>;
  readonly device: TDevice;
  /** Whether the controls hint shows, at the start of a run */
  readonly hint: boolean;
  /** The tip up, for what the player hasn't learned yet, or `null` */
  readonly tip: TTips["up"];
}

/**
 * A small colored label, such as a perk owned.
 */
interface TChip {
  readonly name: string;
  readonly color: string;
  /** How long it lasts, for one that runs out */
  readonly seconds?: number;
}

/**
 * Shows a row of small colored labels, such as the perks owned, touching the page only when they
 * change.
 *
 * @param row The row's element
 * @param chips The labels and their colors
 */
function showChips(row: HTMLElement, chips: readonly TChip[]): void {
  const key = chips.map(chip => `${chip.name}|${chip.color}`).join(",");

  if (row.dataset.key !== key) {
    row.dataset.key = key;
    row.replaceChildren(...chips.map((chip) => {
      const label = element("span", "hud__chip");

      label.textContent = chip.name;
      label.style.borderColor = chip.color;
      label.style.color = chip.color;

      return label;
    }));
  }

  // One that runs out counts down in its place.
  chips.forEach(({ name, seconds }, index) => {
    const label = row.children[index];

    if (isDefined(seconds) && label instanceof HTMLElement) {
      setTicking(label, Math.ceil(seconds), left => `${name} ${left}`);
    }
  });
}

/**
 * Shows a button of the picker with its key and what it costs, touching the page only when they change.
 *
 * @param target The button
 * @param name What it says
 * @param key The key that presses it, or an empty text for none
 * @param cost The points it takes, and whether the player is short of them, or `null` when it takes none
 */
function showPickerButton(target: HTMLButtonElement, name: string, key: string, cost: TPicker["reroll"] = null): void {
  const shown = `${key}|${cost?.price}|${cost?.short}`;

  if (target.dataset.key === shown) {
    return;
  }

  target.dataset.key = shown;
  target.replaceChildren(...(key === "" ? [] : [chip("hud__key", key)]), chip("picker__button-label", name), ...(cost ? [costOf(cost)] : []));
}

/**
 * Points an icon at a picture, only when it changes.
 *
 * @param target The icon
 * @param url The picture's address, or `null` to hide the icon
 */
function setIcon(target: HTMLImageElement, url: TNullable<string>): void {
  setHidden(target, !isDefined(url));

  if (isDefined(url) && target.dataset.url !== url) {
    target.dataset.url = url;
    target.src = url;
  }
}

/**
 * The heads-up display, drawn in HTML over the game canvas: health, round and score (the points to spend),
 * the weapons and their ammo, station prompts, round banners, the controls for the active device,
 * touch buttons and the upgrade picker.
 */
export class Hud {
  readonly root: HTMLElement;
  readonly sticks: HTMLElement;
  readonly #healthFill: HTMLElement;
  readonly #round: HTMLElement;
  readonly #twist: HTMLElement;
  readonly #portrait: HTMLImageElement;
  /** The survivor, ringed by how charged their ability is, which also uses it */
  readonly #survivor: HTMLButtonElement;
  readonly #abilityKey: HTMLElement;
  /** The touch button that uses the ability, which only shows once it can */
  readonly #ability: HTMLButtonElement;
  /** The hammer: its slot, its key on it, and its button for touch; and how it was shown last */
  readonly #hammer: HTMLElement;
  readonly #hammerKey: HTMLElement;
  readonly #build: HTMLButtonElement;
  #shownBuilding: TNullable<string> = null;
  /** Marks for where the run's mode wants the player next */
  readonly #waymarks = new Waymarks();
  readonly #crew: CrewPanel;
  readonly #car = new CarPlate();
  readonly #special = new SpecialCard();
  /** The ability's charge last shown, so its ring is only repainted as it changes */
  #shownCharge = "";
  /** What the round asks for, and how far along it is */
  readonly #contract: HTMLElement;
  readonly #contractText: HTMLElement;
  readonly #contractCount: HTMLElement;
  readonly #kills: HTMLElement;
  readonly #alive: HTMLElement;
  readonly #feed = new KillFeed();
  readonly #cooldowns: HTMLElement;
  readonly #score: HTMLElement;
  readonly #multiplier: HTMLElement;
  readonly #multiplierText: HTMLElement;
  /** The points just earned, rising under the score */
  readonly #gain: HTMLElement;
  /** The score shown, rolling up to the real one; the real one last frame; and when it last rolled, on the page's clock, in seconds */
  #rolled = 0;
  #lastScore = 0;
  #rolledAt = 0;
  /** Whether the score shows as it is next frame, without rolling, such as when the HUD comes back */
  #snapScore = true;
  /** The points earned lately, shown as one gain, and when the last came */
  #gained = { amount: 0, at: -Infinity };
  /** The fuse under the multiplier, burning down until the combo ends */
  readonly #fuse: HTMLElement;
  /** The multiplier shown now, to bump it as it climbs */
  #shownMultiplier = 1;
  /** The fuse and heat shown now, in steps, so styles only change when they show a change */
  #shownFuse = -1;
  #shownHeat = -1;
  /** How a race stands: its clock, and how far along everyone is */
  readonly #race = new RaceStrip();
  readonly #boss: HTMLElement;
  /** The perks owned, by name, or where there's no room as dots a tap names, and the timer that turns them back */
  readonly #perks: HTMLButtonElement;
  #perksTimer = 0;
  readonly #buffs: HTMLElement;
  /** Says the connection to the others is in trouble */
  readonly #trouble = chip("hud__trouble stencil", t("Weak connection"));
  readonly #bossName: HTMLElement;
  readonly #bossFill: HTMLElement;
  readonly #gunIcon: HTMLImageElement;
  readonly #other: ReturnType<typeof weaponSlot>;
  readonly #melee: ReturnType<typeof weaponSlot>;
  /** Each explosive's slot, the count on it and its key */
  readonly #explosives: Readonly<Record<TExplosive, ReturnType<typeof explosiveSlot>>>;
  /** The touch buttons for what's carried, which stand in for the slots: each shows what it uses, and goes when there's none */
  readonly #carried: Readonly<Record<TExplosive | "other" | "melee", ReturnType<typeof carriedButton>>>;
  /** How many of each explosive the slots showed, to pop one as it fills */
  #shownExplosives: TNullable<Readonly<Record<TExplosive, number>>> = null;
  /** Each round in the magazine, or a bar for a big one */
  readonly #rounds: HTMLElement;
  /** What the rounds show now, so they're redrawn only when that changes */
  #roundsKey = "";
  /** The magazine shown last, to kick the count on each shot */
  #lastMagazine = 0;
  readonly #weaponPlate: HTMLElement;
  readonly #gunName: HTMLElement;
  readonly #gunLevel: HTMLElement;
  /** The gun and level shown now, to pulse the plate as that gun levels up */
  #shownGun: TNullable<{ readonly gun: TGunId; readonly level: number }> = null;
  readonly #magazine: HTMLElement;
  readonly #reserve: HTMLElement;
  readonly #reloadRow: HTMLElement;
  readonly #ammoStatus: HTMLElement;
  /** What's in reach, over the room a prompt of two lines takes, which is only kept at times */
  readonly #reach = element("div", "hud__reach one-of");
  readonly #reachRoom = element("div", "hud__prompt plate--steel");
  /** The dash's button, and at the wheel the handbrake's */
  readonly #dash: HTMLButtonElement;
  readonly #reload: HTMLButtonElement;
  readonly #prompt: HTMLButtonElement;
  /** What to know about what's going on, over the prompts, and what it shows now */
  readonly #tip: HTMLElement;
  #tipKey = "";
  readonly #banner: HTMLElement;
  readonly #bannerTitle: HTMLElement;
  readonly #bannerSubtitle: HTMLElement;
  readonly #bannerTwist: HTMLElement;
  readonly #bannerTwistName: HTMLElement;
  /** How the player fares while they're down or out, which also calls for help, or watches someone else */
  readonly #fallen: HTMLButtonElement;
  readonly #fallenBar = element("span", "hud__fallen-bar");
  #fallenKey = "";
  /** Starts the next round early, for the bonus it shows */
  readonly #early: HTMLButtonElement;
  /** What it counts down to, and what it pays */
  readonly #earlyRound = chip("hud__detail", "");
  readonly #earlyBonus = chip("hud__cost", "");
  readonly #earlyVotes = chip("hud__votes", "");
  /** The key the early start names, to skip rebuilding it when nothing changed */
  #earlyKey = "";
  readonly #call: HTMLElement;
  readonly #callName: HTMLElement;
  readonly #callDetail: HTMLElement;
  /** The call shown now, by its count, so a new one plays its entrance */
  #shownCall = 0;
  readonly #stats: HTMLElement;
  readonly #hint: HTMLElement;
  readonly #picker: HTMLElement;
  readonly #pickerPanel: HTMLElement;
  readonly #pickerGun: HTMLImageElement;
  readonly #pickerTitle: HTMLElement;
  readonly #pickerSafe: HTMLElement;
  readonly #pickerLevel: HTMLElement;
  readonly #pickerRibbon: HTMLElement;
  readonly #pickerExtras: HTMLElement;
  readonly #pickerChoices: HTMLElement;
  readonly #pickerHint: HTMLElement;
  readonly #pickerCancel: HTMLButtonElement;
  readonly #pickerReroll: HTMLButtonElement;
  /** Whether the picker is playing out its close, and the timer that ends it */
  #pickerClosing = false;
  #pickerTimer = 0;
  /** What the cancel button shows now, so it's rebuilt only when that changes */
  readonly #picking: TPickerListeners;
  #device: TNullable<TDevice> = null;
  /** What the prompt shows now, so it's rebuilt only when that changes */
  #promptKey = "";
  /** What the prompt shown costs, which floats up off it when it's bought */
  #promptPrice = 0;
  #pickerKey = "";
  /** The figures its cards last showed, which may change while they're looked at */
  #pickerFigures = "";
  /** The fuel shown last, as text, empty for none */
  #shownFuel = "";

  /**
   * Builds the HUD inside a container.
   *
   * @param container The element the HUD fills
   * @param onAction Called when an on-screen button is pressed, with the action it stands for
   * @param picking What the game hears from the upgrade picker's cards
   */
  constructor(container: HTMLElement, onAction: (action: TAction) => void, picking: TPickerListeners) {
    this.root = element("div", "hud");
    this.sticks = element("div", "hud__sticks");
    this.#picking = picking;

    const left = element("div", "hud__left");
    const portrait = element("img", "hud__portrait frame");

    this.#portrait = portrait;
    this.#abilityKey = element("span", "hud__slot-key hud__ability-key");
    this.#survivor = playButton("hud__survivor", t("Use your ability"), () => onAction("ability"));
    this.#survivor.tabIndex = -1;
    this.#survivor.append(portrait, element("span", "hud__charge"), this.#abilityKey);
    this.#ability = playButton("hud__touch hud__touch--ability", t("Use your ability"), () => onAction("ability"));
    this.#ability.append(element("span", "hud__charge"));
    this.#ability.hidden = true;
    this.#build = playButton("hud__touch hud__touch--build", t("Build"), () => onAction("build"));
    this.#build.hidden = true;

    const health = element("div", "hud__health frame");

    portrait.alt = "";
    portrait.draggable = false;

    this.#healthFill = element("div", "hud__health-fill");
    health.append(this.#healthFill);
    this.#perks = playButton("hud__perks", t("Perks owned"), () => this.#openPerks(!this.#perks.classList.contains(PERKS_OPEN)));
    // Only a tap or a click opens it, where the perks are dots: anywhere else they're always named.
    this.#perks.tabIndex = -1;
    this.#round = element("div", "hud__round stencil");
    this.#twist = element("div", "hud__twist stencil");
    this.#kills = element("span", "hud__count");
    this.#alive = element("span", "hud__count");
    this.#cooldowns = element("div", "hud__cooldowns");

    // Under the health, the cooldowns; then the round, with its modifier beside it.
    const standing = element("div", "hud__standing");

    // What the round asks for, a line of its own under it, or at the end of its line upright.
    this.#contract = element("div", "hud__contract");
    this.#contractText = element("span", "hud__contract-text");
    this.#contractCount = element("span", "hud__contract-count");
    this.#contract.append(this.#contractText, this.#contractCount);
    this.#contract.hidden = true;
    standing.append(this.#round, this.#twist, this.#contract);
    this.#crew = new CrewPanel(() => onAction("call"));
    left.append(this.#survivor, health, this.#cooldowns, standing, this.#perks, this.#crew.root);

    const center = element("div", "hud__center");

    const scorePlate = element("div", "hud__score-plate plate--steel");

    this.#score = element("span", "hud__score");
    this.#multiplier = element("span", "hud__multiplier");
    this.#multiplierText = element("span", "hud__multiplier-text");
    this.#fuse = element("span", "hud__fuse");
    this.#multiplier.append(this.#multiplierText, this.#fuse);
    this.#multiplier.hidden = true;
    this.#gain = element("span", "hud__gain stencil");
    this.#gain.hidden = true;
    scorePlate.append(this.#score, this.#multiplier, this.#gain);
    this.#boss = element("div", "hud__boss");
    this.#bossName = element("div", "hud__boss-name stencil");
    this.#bossFill = element("div", "hud__boss-fill");

    const bossBar = element("div", "hud__boss-bar");

    bossBar.append(this.#bossFill);
    this.#boss.append(this.#bossName, bossBar);
    this.#buffs = element("div", "hud__buffs");
    this.#trouble.hidden = true;
    center.append(scorePlate, this.#race.root, this.#boss, this.#special.timer, this.#buffs, this.#trouble);

    // The gun in hand on a plate: its picture on a glow in its tier's color, the ammo with each
    // round under it, its name and level, and why it won't fire; the explosives, the other gun and
    // the melee weapon wait in slots above, each with its key.
    const weapon = element("div", "hud__weapon");
    const slots = element("div", "hud__slots");
    const plate = element("div", "hud__weapon-plate plate--steel");
    const art = element("div", "hud__gun-art");
    const ammo = element("div", "hud__ammo");
    const name = element("div", "hud__gun");

    this.#weaponPlate = plate;

    this.#gunIcon = icon("hud__icon hud__icon--gun");
    art.append(this.#gunIcon);
    this.#other = weaponSlot();
    this.#melee = weaponSlot();
    this.#explosives = {
      grenade: explosiveSlot("grenade"),
      mine: explosiveSlot("mine"),
    };
    this.#hammer = element("span", "hud__slot hud__hammer frame");
    this.#hammerKey = element("span", "hud__slot-key");
    this.#hammer.append(this.#hammerKey);
    slots.append(this.#hammer, ...EXPLOSIVE_KINDS.map(kind => this.#explosives[kind].slot), this.#other.slot, this.#melee.slot);
    this.#gunName = element("span", "hud__gun-name");
    this.#gunLevel = element("span", "hud__gun-level");
    name.append(this.#gunName, this.#gunLevel);
    this.#magazine = element("span", "hud__magazine stencil");
    this.#reserve = element("span", "hud__reserve");
    ammo.append(this.#magazine, this.#reserve);
    this.#rounds = element("div", "hud__rounds");
    this.#reloadRow = element("div", "hud__reload-row");
    this.#ammoStatus = element("span", "hud__ammo-status");
    this.#reloadRow.append(this.#ammoStatus);
    plate.append(art, ammo, this.#rounds, name, this.#reloadRow);
    weapon.append(this.#car.root, slots, plate);

    this.#carried = {
      grenade: carriedButton("grenade", t("Throw a grenade"), () => onAction("grenade")),
      mine: carriedButton("plant", t("Plant a sensor bomb"), () => onAction("plant")),
      other: carriedButton("swap", t("Swap guns"), () => onAction("swap")),
      melee: carriedButton("melee", t("Swing melee weapon"), () => onAction("melee")),
    };

    for (const kind of EXPLOSIVE_KINDS) {
      this.#carried[kind].picture.src = explosiveIcon(kind);
    }

    this.#dash = playButton("hud__touch hud__touch--dash", t("Dash"), () => onAction("dash"));
    this.#reload = playButton("hud__touch hud__touch--reload", t("Reload"), () => onAction("reload"));
    this.#prompt = playButton("hud__prompt plate--steel", t("Use"), () => onAction("interact"));
    // As tall as a prompt with a line under it.
    this.#reachRoom.toggleAttribute("data-spare", true);
    fillPrompt(this.#reachRoom, null, "\u00A0", [chip("hud__cost", "\u00A0")]);
    this.#reach.append(this.#prompt, this.#reachRoom);

    this.#banner = element("div", "hud__banner");
    this.#bannerTitle = element("div", "hud__banner-title stencil");
    this.#bannerSubtitle = element("div", "hud__banner-subtitle legible");
    this.#bannerTwist = element("div", "hud__banner-twist");
    this.#bannerTwistName = element("div", "hud__banner-twist-name stencil");
    this.#bannerTwist.append(this.#bannerTwistName);
    this.#banner.append(this.#bannerTitle, this.#bannerSubtitle, this.#bannerTwist);
    // Starting the next round early is offered with the other prompts, over the station's.
    this.#early = playButton("hud__prompt plate--steel", t("Start the next round now"), () => onAction("nextRound"));

    const prompts = element("div", "hud__prompts");

    this.#tip = element("div", "hud__tip legible");
    this.#tip.role = "status";
    this.#tip.hidden = true;
    this.#fallen = playButton("hud__prompt hud__fallen plate--steel", t("Call to your team"), () => onAction(this.#fallen.dataset.state === "out" ? "swap" : "call"));
    prompts.append(this.#tip, this.#early, this.#fallen, this.#reach);
    this.#call = element("div", "hud__call");
    this.#callName = element("div", "hud__call-name stencil");
    this.#callDetail = element("div", "hud__call-detail legible");
    this.#call.append(this.#callName, this.#callDetail);
    this.#call.hidden = true;

    this.#stats = element("div", "hud__stats legible");
    this.#hint = element("div", "hud__hint legible");

    // Top right, by the pause button: the frame rate when shown, and under it kills and zombies up.
    const corner = element("div", "hud__corner");

    const tally = element("div", "hud__tally legible");

    tally.append(this.#kills, this.#alive);
    corner.append(this.#stats, tally, this.#feed.root);

    this.#picker = element("div", "overlay picker");
    this.#picker.hidden = true;

    // The gun and the level it reaches over the cards, in its tier's color; a new tier's ribbon,
    // the mods it has and what it can evolve into; the cards; and how to choose, or cancel.
    const head = element("div", "picker__head");
    const heading = element("div", "picker__heading");
    const foot = element("div", "picker__foot");

    this.#pickerPanel = element("div", "overlay__panel picker__panel plate");
    this.#pickerGun = element("img", "picker__gun");
    this.#pickerGun.alt = "";
    this.#pickerGun.draggable = false;
    this.#pickerTitle = element("h2", "picker__title");
    this.#pickerSafe = element("div", "picker__safe");
    this.#pickerLevel = element("div", "picker__level");
    this.#pickerRibbon = element("div", "picker__ribbon");
    this.#pickerExtras = element("div", "picker__extras");
    this.#pickerChoices = element("div", "picker__choices");
    this.#pickerHint = element("span", "picker__hint");
    this.#pickerCancel = button("picker__button plate--steel", t("Cancel"), () => onAction("back"));
    heading.append(this.#pickerTitle, this.#pickerSafe);
    head.append(this.#pickerGun, heading, this.#pickerLevel);
    this.#pickerReroll = button("picker__button plate--steel", t("Roll again"), () => onAction("reroll"));
    foot.append(this.#pickerHint, this.#pickerReroll, this.#pickerCancel);
    this.#pickerPanel.append(head, this.#pickerRibbon, this.#pickerExtras, this.#pickerChoices, foot);
    this.#picker.append(this.#pickerPanel);

    this.root.append(
      this.sticks,
      // Under everything else, so a mark never covers a number or a button.
      this.#waymarks.root,
      center,
      corner,
      // Over the score and the tally: on an upright screen the perks' names open out across them.
      left,
      playButton("hud__pause plate--steel", t("Pause"), () => onAction("pause")),
      weapon,
      this.#reload,
      this.#dash,
      ...Object.values(this.#carried).map(({ root }) => root),
      this.#build,
      this.#ability,
      prompts,
      this.#special.title,
      this.#banner,
      this.#call,
      this.#hint,
      this.#picker,
    );
    container.append(this.root);
  }

  /**
   * Names the perks owned for a moment, or turns them back to dots, where that's all there's room for.
   *
   * @param open Whether they're named
   */
  #openPerks(open: boolean): void {
    window.clearTimeout(this.#perksTimer);
    this.#perks.classList.toggle(PERKS_OPEN, open);

    if (open) {
      this.#perksTimer = window.setTimeout(() => this.#openPerks(false), PERKS_OPEN_MS);
    }
  }

  /**
   * Shows or hides the whole HUD, such as behind the title screen.
   *
   * @param visible Whether it shows
   */
  show(visible: boolean): void {
    this.root.hidden = !visible;
    this.#snapScore = true;
  }

  /**
   * Has whatever moves on the HUD stand still, such as behind the pause menu, or go on.
   *
   * @param held Whether it stands still
   */
  hold(held: boolean): void {
    this.root.classList.toggle("hud--held", held);
  }

  /**
   * Whether the on-screen prompt is being held down, for prompts used by holding.
   *
   * @returns Whether it is held
   */
  get promptHeld(): boolean {
    return "held" in this.#prompt.dataset && !this.#prompt.hidden;
  }

  /**
   * Has the on-screen prompt no longer count as held, though a finger may still be on it, until it's pressed again.
   */
  dropPrompt(): void {
    this.#prompt.toggleAttribute("data-held", false);
  }

  /**
   * Whether the melee weapon's button is held down, which keeps a motor cutting.
   *
   * @returns Whether it is
   */
  get meleeHeld(): boolean {
    return "held" in this.#carried.melee.root.dataset;
  }

  /**
   * Whether the dash's button is held down, which is a car's handbrake.
   *
   * @returns Whether it is
   */
  get dashHeld(): boolean {
    return "held" in this.#dash.dataset;
  }

  /**
   * Shows this frame's numbers.
   *
   * @param state The numbers
   */
  update(state: THudState): void {
    const healthShare = state.health.current / state.health.max;

    this.#healthFill.style.width = `${healthShare * 100}%`;
    this.#healthFill.classList.toggle("hud__health-fill--low", healthShare < 0.35);
    this.#showMatch(state.match);
    this.#race.show(state.race);
    this.root.classList.toggle("hud--race", state.race !== null);
    setText(this.#round, state.race ? state.race.line : state.match ? state.match.line : isDefined(state.round) ? [t("Round {round}", { round: state.round }), ...(isDefined(state.goal) ? [state.goal] : [])].join(" · ") : t("Endless"));
    this.#showTwist(this.#twist, this.#twist, state.twist);

    if (this.#portrait.getAttribute("src") !== state.portrait) {
      this.#portrait.src = state.portrait;
    }
    this.#rollScore(state.score);
    this.#showMultiplier(state.multiplier);
    this.#burn(state.comboLeft, state.heat);

    this.#showWeapons(state.weapons);
    this.#showCar(state.car);
    this.#showAbility(state.ability);
    this.#special.show(state.special);
    this.#showContract(state.contract);
    this.#showBuilding(state.building);

    const { magazine, capacity, reserve, reload } = state.ammo;

    const status = isDefined(reload) ? t("Reloading") : magazine === 0 ? (reserve === 0 ? t("No ammo") : t("Reload!")) : "";

    setText(this.#magazine, String(magazine));
    setText(this.#reserve, `/ ${reserve}`);
    setText(this.#ammoStatus, status);
    this.#magazine.classList.toggle("hud__magazine--empty", magazine === 0);
    this.#weaponPlate.classList.toggle("hud__weapon-plate--low", magazine > 0 && magazine <= capacity * LOW_AMMO && !isDefined(reload));

    // Each shot kicks the count.
    if (magazine < this.#lastMagazine) {
      replay(this.#magazine, "hud__magazine--kick");
    }

    this.#lastMagazine = magazine;
    this.#showRounds(magazine, capacity, reload);

    // The reload row only shows while reloading or out of ammo.
    setHidden(this.#reloadRow, status === "");
    this.#reloadRow.classList.toggle("hud__reload-row--reloading", isDefined(reload));

    this.#showPrompt(state.prompt, state.device, state.score, state.earned);
    this.#waymarks.show(state.waymarks);
    this.#crew.show(state.mates, state.device);
    this.#showFallen(state.fallen, state.device);

    showChips(this.#perks, state.perks);
    showChips(this.#buffs, state.buffs);

    setHidden(this.#trouble, !state.trouble);
    setHidden(this.#boss, !isDefined(state.boss));
    setText(this.#bossName, state.boss?.name ?? "");
    this.#bossFill.style.width = `${(state.boss?.health ?? 0) * 100}%`;

    setHidden(this.#banner, !isDefined(state.banner));
    setText(this.#bannerTitle, state.banner?.title ?? "");
    setText(this.#bannerSubtitle, state.banner?.subtitle ?? "");
    this.#showTwist(this.#bannerTwist, this.#bannerTwistName, state.banner?.twist ?? null);
    this.#showEarly(state.early, state.device);
    // While the next round can be started, what's in reach keeps its room under that, for it to stay in its place
    // as things come in reach and go.
    setHidden(this.#reachRoom, !isDefined(state.early));
    setHidden(this.#reach, !isDefined(state.early) && !isDefined(state.prompt));

    this.#showCall(state.call);
    setText(this.#kills, state.match ? `${t("Kills")} ${points(state.match.kills)}` : t("{count} kills", { count: points(state.kills) }));
    setText(this.#alive, state.match ? `${t("Deaths")} ${points(state.match.deaths)}` : t("{count} alive", { count: points(state.alive) }));
    this.#showCooldowns(state.cooldowns);
    setHidden(this.#stats, !isDefined(state.fps));
    setText(this.#stats, isDefined(state.fps) ? `${Math.round(state.fps)} FPS` : "");

    // Upright, the time an ability has left takes its place.
    this.#hint.classList.toggle("hud__hint--shown", state.hint && !state.special);

    if (state.hint) {
      setText(this.#hint, state.race ? raceHintFor(state.device) : hintFor(state.device, state.weapons.pouch, isDefined(state.building)));
    }

    this.#showTip(state.tip, state.device);

    if (state.device !== this.#device) {
      this.#device = state.device;
      this.root.dataset.device = state.device;
    }

    this.#showSlotKeys(state.device);
  }

  /**
   * Shows the car the player is in, whose handbrake the dash's button is at the wheel.
   *
   * @param car The car, or `null` on foot
   */
  #showCar(car: TNullable<TCarView>): void {
    const seated = !car ? "" : car.drives ? "drives" : "rides";

    this.#car.show(car);

    if (("bay" in this.root.dataset) !== (car?.bayed === true)) {
      this.root.toggleAttribute("data-bay", car?.bayed === true);
      this.#reload.ariaLabel = car?.bayed ? t("Repair station") : t("Reload");
    }

    if ((this.root.dataset.car ?? "") === seated) {
      return;
    }

    if (car) {
      this.root.dataset.car = seated;
    }
    else {
      delete this.root.dataset.car;
    }

    this.#dash.ariaLabel = car?.drives ? t("Handbrake") : t("Dash");
  }

  /**
   * Shows the tip that's up, ticked once the player did what it asks.
   *
   * @param up The tip, or `null` for none
   * @param device The device used last, which words it
   */
  #showTip(up: TTips["up"], device: TDevice): void {
    const text = up ? tipText(up.tip, device) : "";
    const key = up ? `${device}|${text}` : "";

    this.#tip.classList.toggle("hud__tip--done", up?.done === true);

    if (key === this.#tipKey) {
      return;
    }

    this.#tipKey = key;
    this.#tip.hidden = !up;

    if (up) {
      this.#tip.replaceChildren(...tipParts(text, device));
      replay(this.#tip, "hud__tip--in");
    }
  }

  /**
   * Shows the upgrade picker, or hides it, unless it's playing out its close.
   *
   * @param picker What it offers, or `null` to hide it
   */
  showPicker(picker: TNullable<TPicker>): void {
    if (!isDefined(picker)) {
      if (!this.#pickerClosing) {
        setHidden(this.#picker, true);
        this.#pickerKey = "";
      }

      return;
    }

    if (this.#pickerClosing) {
      this.#finishClosing();
    }

    setHidden(this.#picker, false);

    const about = picker.kind === "gun" ? [picker.gun, picker.level, ...picker.evolution?.needs.map(need => need.owned) ?? []] : [picker.car];
    const key = [...about, ...picker.choices.map(({ name }) => name)].join("|");
    // With others in the run, a car wears down and points come in meanwhile, which deals no new cards.
    const figures = picker.kind === "gun" ? "" : [picker.points, ...picker.choices.map(({ stat }) => stat?.before)].join("|");

    if (key !== this.#pickerKey) {
      this.#fillPicker(picker);
    }
    else if (figures !== this.#pickerFigures && picker.kind === "car") {
      this.#fillForCar(picker);
      picker.choices.forEach((offered, index) => this.#pickerChoices.children[index]?.replaceChildren(...faceOf(offered, index)));
    }

    this.#pickerKey = key;
    this.#pickerFigures = figures;

    const device = this.#device ?? "keyboard";

    setText(this.#pickerHint, PICK_HINTS[device]);
    // Cancel takes nothing, so it names no price; rolling again does, in red when the player is short.
    setHidden(this.#pickerCancel, picker.free);
    showPickerButton(this.#pickerCancel, t("Cancel"), CANCEL_KEYS[device]);
    setHidden(this.#pickerReroll, !isDefined(picker.reroll));
    showPickerButton(this.#pickerReroll, t("Reroll"), pressFor("reload", device, DEFAULT_BINDINGS), picker.reroll);
    [...this.#pickerChoices.children].forEach((card, index) => card.classList.toggle("picker__choice--highlighted", index === picker.highlighted));
    setHidden(this.#pickerSafe, !picker.safe);

    if (picker.safe) {
      const { seconds, share } = picker.safe;

      setText(this.#pickerSafe, seconds > 0 ? t("Safe for {seconds} s", { seconds }) : t("No longer safe"));
      this.#pickerSafe.classList.toggle("picker__safe--over", seconds <= 0);
      this.#pickerSafe.style.setProperty("--left", share.toFixed(2));
    }
  }

  /**
   * Plays out the picker's close: the card taken flares and flies off as the rest fall away, or on
   * a cancel they all fall away, while the game carries on under it.
   *
   * @param taken The card taken, or `null` for a cancel
   */
  closePicker(taken: TNullable<number>): void {
    if (this.#picker.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    this.#pickerClosing = true;
    this.#picker.classList.add("picker--closing");

    if (isDefined(taken)) {
      this.#pickerChoices.children[taken]?.classList.add("picker__choice--taken");
    }

    window.clearTimeout(this.#pickerTimer);
    this.#pickerTimer = window.setTimeout(() => this.#finishClosing(), PICKER_CLOSE_MS);
  }

  /**
   * Ends the picker's close, hiding it.
   */
  #finishClosing(): void {
    window.clearTimeout(this.#pickerTimer);
    this.#pickerClosing = false;
    this.#picker.hidden = true;
    this.#picker.classList.remove("picker--closing");
    this.#pickerKey = "";
  }

  /**
   * Fills the picker for what it offers: the picture and name of what's worked on, what else there is to know of it,
   * and the cards.
   *
   * @param picker What it offers
   */
  #fillPicker(picker: TPicker): void {
    this.#pickerGun.src = picker.picture;
    this.#pickerPanel.classList.toggle("picker__panel--car", picker.kind === "car");

    if (picker.kind === "gun") {
      this.#fillForGun(picker);
    }
    else {
      this.#fillForCar(picker);
    }

    this.#pickerChoices.replaceChildren(...picker.choices.map((choice, index) => cardOf(choice, index, this.#picking)));
  }

  /**
   * Fills in what the picker shows of a car over its cards: its name, and what the player has to spend on it.
   *
   * @param picker What it offers
   */
  #fillForCar(picker: TCarPicker): void {
    setText(this.#pickerTitle, picker.car);
    this.#pickerLevel.replaceChildren(chip("hud__cost", points(picker.points)));
    this.#pickerRibbon.hidden = true;
    this.#pickerExtras.hidden = true;
  }

  /**
   * Fills in what the picker shows of a gun over its cards: its name and level in its tier's color, what a new tier
   * brings, its mods and what it can evolve into.
   *
   * @param picker What it offers
   */
  #fillForGun(picker: TGunPicker): void {
    const { gun, choices } = picker;
    const title = choices.some(({ badge }) => badge === "evolution") ? t("Evolve {gun}", { gun }) : choices.length > 0 && choices.every(({ badge }) => badge === "mod") ? t("Mod {gun}", { gun }) : t("Upgrade {gun}", { gun });

    this.#pickerPanel.style.setProperty("--tier", picker.tier.color);
    setText(this.#pickerTitle, title);
    this.#pickerLevel.replaceChildren(chip("picker__lv", t("Lv {level}", { level: picker.level - 1 })), chip("picker__lv-arrow", "→"), chip("picker__lv picker__lv--next", t("Lv {level}", { level: picker.level })), chip("picker__tier", picker.tier.name));
    this.#pickerRibbon.hidden = !picker.tier.up;
    this.#pickerRibbon.replaceChildren(chip("picker__ribbon-title", t("New tier: {name}", { name: picker.tier.name })), ...(isDefined(picker.tier.brings) ? [chip("picker__ribbon-text", picker.tier.brings)] : []));

    const mods = picker.mods.length > 0 ? [chip("picker__mods", t("Fitted with {names}", { names: picker.mods.join(", ") }))] : [];

    this.#pickerExtras.replaceChildren(...mods, ...(isDefined(picker.evolution) ? [evolutionOf(picker.evolution)] : []));
    this.#pickerExtras.hidden = this.#pickerExtras.childElementCount === 0;
  }

  /**
   * Shows the gun in hand with its level in its tier's color, the other gun and the melee weapon.
   *
   * @param weapons The weapons
   */
  #showWeapons(weapons: THudWeapons): void {
    setIcon(this.#gunIcon, weapons.picture);
    setIcon(this.#other.picture, weapons.other);
    setIcon(this.#melee.picture, IconUrls[weapons.melee]);
    setIcon(this.#carried.other.picture, weapons.other);
    setIcon(this.#carried.melee.picture, IconUrls[weapons.melee]);
    this.#showFuel(weapons.fuel);
    setHidden(this.#other.slot, !isDefined(weapons.other));
    setHidden(this.#carried.other.root, !isDefined(weapons.other));

    for (const kind of EXPLOSIVE_KINDS) {
      const { slot, count } = this.#explosives[kind];
      const { root, count: left } = this.#carried[kind];
      const carried = weapons.explosives[kind];

      setText(count, String(carried));
      setText(left, String(carried));
      setHidden(slot, weapons.pouch[kind] === 0);
      slot.classList.toggle("hud__explosive--empty", carried === 0);
      setHidden(root, carried === 0);

      // One filling up pops.
      if (isDefined(this.#shownExplosives) && carried > this.#shownExplosives[kind]) {
        replay(slot, "hud__slot--pop");
        replay(root, "hud__slot--pop");
      }
    }

    this.#shownExplosives = weapons.explosives;

    // Swapping guns slides the new one in.
    if (isDefined(this.#shownGun) && weapons.gun !== this.#shownGun.gun) {
      replay(this.#weaponPlate, "hud__weapon-plate--swap");
      this.#lastMagazine = 0;
    }
    setText(this.#gunName, weapons.gunName);
    setText(this.#gunLevel, weapons.level > 0 ? t("Lv {level}", { level: weapons.level }) : "");
    setHidden(this.#gunLevel, weapons.level === 0);

    if (this.#weaponPlate.style.getPropertyValue("--tier") !== weapons.tierColor) {
      this.#weaponPlate.style.setProperty("--tier", weapons.tierColor);
    }

    // The plate glows as the gun in hand levels up, but not on swapping to a gun already higher.
    if (weapons.gun === this.#shownGun?.gun && weapons.level > this.#shownGun.level) {
      replay(this.#weaponPlate, "hud__weapon-plate--up");
    }

    this.#shownGun = { gun: weapons.gun, level: weapons.level };
  }

  /**
   * Shows each round in the magazine under the count, spent ones dark, or for a big magazine a bar
   * of what's left; while reloading they fill back up in the hazard color as the reload goes.
   *
   * @param magazine The rounds in the magazine
   * @param capacity How many it holds
   * @param reload How far the reload is, from 0 to 1, or `null` when not reloading
   */
  #showRounds(magazine: number, capacity: number, reload: TNullable<number>): void {
    const loaded = isDefined(reload) ? Math.max(magazine, Math.floor(capacity * reload)) : magazine;
    const each = capacity <= MOST_ROUNDS_SHOWN;
    const key = `${capacity}|${loaded}|${isDefined(reload)}`;

    if (key === this.#roundsKey) {
      return;
    }

    const rebuilt = this.#roundsKey.split("|")[0] !== String(capacity);

    this.#roundsKey = key;
    this.#rounds.classList.toggle("hud__rounds--bar", !each);
    this.#rounds.classList.toggle("hud__rounds--reloading", isDefined(reload));

    if (rebuilt) {
      this.#rounds.replaceChildren(...(each ? Array.from({ length: capacity }, () => element("span", "hud__bullet")) : [element("span", "hud__rounds-fill")]));
    }

    if (each) {
      [...this.#rounds.children].forEach((round, index) => round.classList.toggle("hud__bullet--spent", index >= loaded));
    }
    else if (this.#rounds.firstElementChild instanceof HTMLElement) {
      this.#rounds.firstElementChild.style.width = `${(loaded / Math.max(capacity, 1)) * 100}%`;
    }
  }

  /**
   * Shows each slot's key for the device used last; touch has its own buttons, so none show.
   *
   * @param device The device
   */
  #showSlotKeys(device: TDevice): void {
    for (const [action, key] of [["swap", this.#other.key], ["melee", this.#melee.key], ["ability", this.#abilityKey], ["build", this.#hammerKey], ["grenade", this.#explosives.grenade.key], ["plant", this.#explosives.mine.key]] as const) {
      setText(key, pressFor(action, device));
    }
  }

  /**
   * Shows how much fuel a motor has left, along the bottom of its slot and its button.
   *
   * @param fuel The fuel, from 0 to 1, or `null` for a weapon without a motor
   */
  #showFuel(fuel: TNullable<number>): void {
    const shown = fuel?.toFixed(2) ?? "";

    if (shown === this.#shownFuel) {
      return;
    }

    this.#shownFuel = shown;

    for (const box of [this.#melee.slot, this.#carried.melee.root]) {
      box.classList.toggle("hud__fueled", isDefined(fuel));
      box.classList.toggle("hud__fueled--low", isDefined(fuel) && fuel < LOW_FUEL);

      if (isDefined(fuel)) {
        box.style.setProperty("--fuel", shown);
      }
    }
  }

  /**
   * Shows how charged the survivor's ability is, as a ring around them, which glows once it can be
   * used and drains while it lasts. The touch button only shows when it can be used.
   *
   * @param ability The ability
   */
  #showAbility(ability: TAbilityView): void {
    const running = ability.left > 0;
    const ready = !running && ability.charge >= 1;
    const share = (running ? ability.left : Math.min(1, ability.charge)).toFixed(2);
    const shown = `${ability.name}|${share}|${ready}|${running}`;

    if (shown === this.#shownCharge) {
      return;
    }

    this.#shownCharge = shown;

    for (const box of [this.#survivor, this.#ability]) {
      box.style.setProperty("--charge", share);
      box.style.setProperty("--ability", ability.color);
      box.classList.toggle("hud__ability--ready", ready);
      box.classList.toggle("hud__ability--running", running);
      box.title = ability.name;
    }

    this.#ability.hidden = !ready && !running;
    // The prompts make room for the button while it's up.
    this.root.toggleAttribute("data-able", ready || running);
  }

  /**
   * Shows how building stands: the hammer lit while it's out, and by touch, the other buttons turned to
   * what they do for it.
   *
   * @param building How it stands, or `null` with nothing to build with
   */
  #showBuilding(building: TNullable<TBuildingView>): void {
    const shown = building ? `${building.active}|${building.gate}|${building.removable}` : "";

    if (shown === this.#shownBuilding) {
      return;
    }

    this.#shownBuilding = shown;
    this.#hammer.hidden = !building;
    this.#build.hidden = !building;
    this.root.toggleAttribute("data-building", building?.active === true);
    this.root.toggleAttribute("data-gate", building?.gate === true);
    this.root.toggleAttribute("data-removable", building?.removable === true);
  }

  /**
   * Shows what the round asks for: how far along it is, then whether it was met.
   *
   * @param contract The goal, or `null` for none
   */
  #showContract(contract: TNullable<TGoalView>): void {
    setHidden(this.#contract, !isDefined(contract));

    if (!isDefined(contract)) {
      return;
    }

    if (this.#contract.dataset.state !== contract.state) {
      this.#contract.dataset.state = contract.state;
    }

    if ((contract.count ?? "") !== this.#contractCount.textContent && this.#contractText.textContent === contract.text) {
      replay(this.#contractCount, "hud__contract-count--bump");
    }

    setText(this.#contractText, contract.text);
    setText(this.#contractCount, contract.count ?? "");
  }

  /**
   * Calls something out: it slams in over a dark band, hotter and bigger the bigger the moment,
   * with what it counts under it, then flies off as its time runs out. Each new call plays its
   * entrance afresh, even over one still showing.
   *
   * @param call The call, or `null` to hide it
   */
  #showCall(call: TNullable<TCallout>): void {
    setHidden(this.#call, !isDefined(call));

    if (!isDefined(call)) {
      this.#shownCall = 0;

      return;
    }

    this.#call.classList.toggle("hud__call--leaving", call.leaving);

    if (call.id === this.#shownCall) {
      return;
    }

    this.#shownCall = call.id;
    setText(this.#callName, call.name);
    setText(this.#callDetail, call.detail ?? "");
    this.#callDetail.hidden = !isDefined(call.detail);
    this.#call.dataset.tier = String(Math.min(call.tier, CALL_TIERS));
    this.#call.style.setProperty("--tier", String(Math.min(call.tier, CALL_TIERS)));

    if (isDefined(call.color)) {
      this.#call.style.setProperty("--call", call.color);
    }
    else {
      this.#call.style.removeProperty("--call");
    }

    replay(this.#call, "hud__call--in", ["hud__call--leaving"]);
  }

  /**
   * Shows how ready each ability is: the line under the health split into a meter for each,
   * filling as it cools down, lit when ready.
   *
   * @param cooldowns How ready each is, from 0 to 1
   */
  #showCooldowns(cooldowns: readonly number[]): void {
    while (this.#cooldowns.children.length !== cooldowns.length) {
      if (this.#cooldowns.children.length < cooldowns.length) {
        this.#cooldowns.append(element("div", "hud__cooldown"));
      }
      else {
        this.#cooldowns.lastElementChild?.remove();
      }
    }

    cooldowns.forEach((readiness, index) => {
      const meter = this.#cooldowns.children[index];
      const shown = String(Math.round(readiness * 20) / 20);

      if (meter instanceof HTMLElement && meter.dataset.ready !== shown) {
        meter.dataset.ready = shown;
        meter.style.setProperty("--ready", shown);
        meter.classList.toggle("hud__cooldown--ready", readiness >= 1);
      }
    });
  }

  /**
   * Plays the prompt's reaction to being used, from the start even if one is still playing.
   *
   * @param reaction How it went
   */
  react(reaction: TPromptReaction): void {
    replay(this.#prompt, `hud__prompt--${reaction}`, PROMPT_REACTIONS);

    // What was paid floats up from over the price and fades. It stands on the HUD, under any cards it
    // was paid for, rather than with the prompts, as those are rebuilt, move and go once what they offer changes.
    if (reaction === "success" && this.#promptPrice > 0) {
      const spent = chip("hud__spent", `-${points(this.#promptPrice)}`);
      const price = (this.#prompt.querySelector(".hud__cost") ?? this.#prompt).getBoundingClientRect();
      const top = this.#prompt.getBoundingClientRect().top;

      spent.style.left = `${price.left}px`;
      spent.style.top = `${top - SPENT_RISE}px`;
      spent.addEventListener("animationend", () => spent.remove());
      this.#picker.before(spent);
    }
  }

  /**
   * Rolls the score up to what was earned, the plate bumping as points come in, and shows what came
   * in lately rising under it. Spending drops it straight to what's left.
   *
   * @param score The score now
   */
  #rollScore(score: number): void {
    const now = performance.now() / 1000;
    const seconds = Math.min(0.1, now - this.#rolledAt);
    // What comes in by fractions of a point only shows once it makes a whole one.
    const whole = Math.floor(score);

    this.#rolledAt = now;

    if (this.#snapScore) {
      this.#snapScore = false;
      this.#rolled = whole;
      this.#lastScore = whole;
    }

    if (whole > this.#lastScore) {
      const merged = now - this.#gained.at <= SCORE_ROLL.merge;

      this.#gained = { amount: (merged ? this.#gained.amount : 0) + whole - this.#lastScore, at: now };
      this.#gain.hidden = false;
      setText(this.#gain, `+${points(this.#gained.amount)}`);
      replay(this.#gain, "hud__gain--in");
      replay(this.#score, "hud__score--bump");
    }

    this.#lastScore = whole;
    this.#rolled = whole < this.#rolled ? whole : rollToward(this.#rolled, whole, seconds, SCORE_ROLL.rate);
    setText(this.#score, points(Math.round(this.#rolled)));
  }

  /**
   * Burns the combo's fuse down as its window runs out, and sets the multiplier glowing as the
   * fight heats up.
   *
   * @param left How much of the combo's window is left, from 0 to 1
   * @param heat How hot the fight runs, from 0 to 1
   */
  #burn(left: number, heat: number): void {
    const fuse = Math.round(left * 100);
    const hot = Math.round(heat * 20);

    if (fuse !== this.#shownFuse) {
      this.#shownFuse = fuse;
      this.#fuse.style.setProperty("--fuse", String(fuse / 100));
    }

    if (hot !== this.#shownHeat) {
      this.#shownHeat = hot;
      this.#multiplier.style.setProperty("--heat", String(hot / 20));
      this.#multiplier.classList.toggle("hud__multiplier--blazing", hot >= BLAZING * 20);
    }
  }

  /**
   * Shows the combo multiplier on the score plate while a combo runs, bumping it each time it
   * climbs.
   *
   * @param multiplier The multiplier, 1 with no combo
   */
  #showMultiplier(multiplier: number): void {
    const shown = Math.round(multiplier * 10) / 10;

    if (shown === this.#shownMultiplier) {
      return;
    }

    this.#multiplier.hidden = shown <= 1;
    setText(this.#multiplierText, `×${fixed(shown, 1)}`);

    if (shown > this.#shownMultiplier) {
      replay(this.#multiplier, "hud__multiplier--bump");
    }

    this.#shownMultiplier = shown;
  }

  /**
   * Shows a round's modifier in its color, or hides it.
   *
   * @param box What holds it
   * @param name What shows its name
   * @param twist The modifier, or `null` to hide it
   */
  #showTwist(box: HTMLElement, name: HTMLElement, twist: TNullable<TTwist>): void {
    setHidden(box, !isDefined(twist));

    if (!isDefined(twist)) {
      return;
    }

    setText(name, twist.name);
    box.style.setProperty("--twist", twist.color);
  }

  /**
   * Shows the button that starts the next round early, counting down to it with its bonus, or hides it.
   *
   * @param early The next round and what starting it now pays, or `null` outside a break
   * @param device The device used last, which names the button to press
   */
  #showEarly(early: TNullable<TEarlyStart>, device: TDevice): void {
    setHidden(this.#early, !isDefined(early));

    if (!isDefined(early)) {
      return;
    }

    const key = device === "touch" ? t("Tap") : pressFor("nextRound", device);
    const { votes } = early;
    const mine = votes?.mine === true;
    const parts = `${key}|${mine}`;

    // Its parts stay as it counts down, so a press that spans a second still lands on it.
    if (parts !== this.#earlyKey) {
      this.#earlyKey = parts;
      this.#early.classList.toggle("hud__prompt--ready", mine);
      fillPrompt(this.#early, device === "touch" ? null : key, mine ? t("Ready: waiting for the others") : t("Start now"), [this.#earlyVotes, this.#earlyRound, this.#earlyBonus]);
    }

    setHidden(this.#earlyVotes, !isDefined(votes));

    if (votes) {
      const count = t("{ready} of {all} ready", { ready: votes.ready, all: votes.of });

      // One more, or one fewer, catches the eye.
      if (setText(this.#earlyVotes, count)) {
        replay(this.#earlyVotes, "hud__votes--in");
      }
    }

    const bonus = inOrder(`+${points(early.bonus)}`);

    if (bonus !== this.#earlyBonus.textContent) {
      this.#early.setAttribute("aria-label", t("{key}: start the next round now, for {points} points", { key, points: points(early.bonus) }));
    }

    setTicking(this.#earlyRound, early.seconds, seconds => t("{round} in {seconds}", { round: early.round, seconds }));
    setText(this.#earlyBonus, bonus);
  }

  /**
   * Shows who took out whom in a match, and hurries the player once it's nearly over.
   *
   * @param match How it stands, or `null` in a run
   */
  #showMatch(match: TNullable<THudMatch>): void {
    this.#feed.show(match?.feed ?? []);
    this.#round.classList.toggle("hud__round--hurry", match?.hurry === true);
  }

  /**
   * Shows how the player fares while they're down or out.
   *
   * @param fallen How, or `null` while they're up
   * @param device The device used last, which names the buttons to press
   */
  #showFallen(fallen: TNullable<TFallen>, device: TDevice): void {
    setHidden(this.#fallen, !fallen);

    if (!fallen) {
      this.#fallenKey = "";

      return;
    }

    const { state, left, watches, seconds = 0 } = fallen;
    const key = `${state}|${device}|${watches}`;

    if (key !== this.#fallenKey) {
      const press = pressFor(state === "out" ? "swap" : "call", device);
      const does = state === "down" ? t("Call for help") : state === "out" && watches ? t("Watch someone else") : null;

      this.#fallenKey = key;
      this.#fallen.dataset.state = state;
      fillPrompt(this.#fallen, null, state === "back" ? "" : FALLEN[state], does === null ? [] : [...(press === "" ? [] : [chip("hud__key", press)]), chip("hud__detail", does)]);
      this.#fallen.append(this.#fallenBar);
    }

    const says = state === "back" ? this.#fallen.querySelector<HTMLElement>(".hud__action") : null;

    if (says) {
      setTicking(says, seconds, left => t("Back in {seconds}", { seconds: left }));
    }

    this.#fallenBar.style.setProperty("--share", left.toFixed(3));
  }

  /**
   * Shows what the station in reach offers, or hides the prompt.
   *
   * @param offer The offer, or `null`
   * @param device The device used last, which names the button to press
   * @param score The points to spend, to say how many more a price needs
   * @param earned The points earned this run, to show how near a locked station is to opening
   */
  #showPrompt(offer: TNullable<TOffer>, device: TDevice, score: number, earned: number): void {
    setHidden(this.#prompt, !isDefined(offer));

    if (!isDefined(offer)) {
      // Shown again later, it pops in afresh.
      this.#prompt.classList.remove(...PROMPT_REACTIONS);
      this.#promptKey = "";

      return;
    }

    const key = useKey(device);
    // Short on points shows the price in red, and how many more it needs; locked shows how near it
    // is to opening; any other reason is spelled out.
    const short = offer.blocked === "points";
    const locked = offer.blocked === "locked";
    const why = isDefined(offer.blocked) && !short ? BLOCKED[offer.blocked](offer) : null;
    const price = !isDefined(why) && offer.price > 0 ? points(offer.price) : null;
    const missing = short ? Math.max(0, offer.price - score) : 0;
    const progress = locked ? Math.round((earned / Math.max(offer.scoreGate, 1)) * 50) : 0;
    // By touch, the buttons themselves show what they do while building.
    const byKeys = device !== "touch";
    // What else can be done with it, each with its key.
    const extras: readonly (readonly [press: string, does: string])[] = [
      ...(offer.throws === true ? [[throwKey(device), t("Throw")] as const] : []),
      ...(offer.turns === true ? [[turnKey(device), t("Turn")] as const] : []),
      ...(byKeys && isDefined(offer.switches) ? [[turnKey(device), offer.switches] as const] : []),
      ...(byKeys && isDefined(offer.salvage) ? [[pressFor("melee", device), t("Take down +{points}", { points: points(offer.salvage) })] as const] : []),
    ];
    const shown = [key, offer.label, offer.detail, offer.color, why, price, missing, progress, ...extras.flat()].join("|");

    if (shown === this.#promptKey) {
      return;
    }

    this.#promptKey = shown;
    this.#promptPrice = isDefined(offer.blocked) ? 0 : offer.price;
    this.#prompt.setAttribute("aria-label", isDefined(offer.blocked)
      ? `${offer.label}: ${BLOCKED[offer.blocked](offer)}`
      : [
          `${key}: ${offer.label}`,
          ...(isDefined(price) ? [t("{points} points", { points: price })] : []),
          ...extras.map(([press, does]) => `${press}: ${does}`),
        ].join("; "));
    this.#prompt.classList.toggle("hud__prompt--blocked", isDefined(offer.blocked));

    // Under what it does: what it does in more words, then its price (red when short, with how
    // many more it needs), or why it can't be done yet, with how near a locked station is to
    // opening; then the keys that throw and turn, for what's carried.
    const details = [
      ...(isDefined(offer.detail) ? [chip("hud__detail", offer.detail)] : []),
      ...(offer.hold === true && !isDefined(offer.blocked) ? [chip("hud__tag", t("Hold"))] : []),
      ...(isDefined(price) ? [costOf({ price: offer.price, short })] : []),
      ...(short ? [chip("hud__short", t("{points} more", { points: points(missing) }))] : []),
      ...(isDefined(why) ? [chip(locked ? "hud__why hud__why--locked" : "hud__why", why)] : []),
      ...(locked ? [progressOf(earned, offer.scoreGate)] : []),
      ...extras.flatMap(([press, does]) => [chip("hud__key", press), chip("hud__detail", does)]),
    ];

    fillPrompt(this.#prompt, isDefined(offer.blocked) || device === "touch" ? null : key, offer.label, details, offer.color);
  }
}
