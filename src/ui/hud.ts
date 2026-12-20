import type { TNullable } from "@eoussama/core";
import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { THealth } from "../core/health";
import type { TStatChange } from "../core/loadout";
import type { TBlockReason, TOffer } from "../core/stations";
import type { TAction, TDevice } from "../input/player-input";

import { isDefined } from "@eoussama/core";

import { points } from "../core/format";
import { IconUrls } from "../resources";
import { button, element, replay, setText } from "./dom";

import "./theme.css";
import "./hud.css";



/**
 * The controls shown at the bottom of the screen for each device.
 */
const HINTS: Readonly<Record<TDevice, string>> = {
  keyboard: "WASD moves · Mouse aims · Click shoots · Right click or V swings · G throws a grenade · F plants a bomb · Q or wheel swaps · R reloads · E uses · Esc pauses",
  gamepad: "Left stick moves · Right stick aims · RT shoots · RB swings · LB throws a grenade · LT plants a bomb · Y swaps · X reloads · A uses · Start pauses",
  touch: "Left thumb moves · Right thumb aims and shoots · Tap or hold a prompt to use it",
};

/**
 * The button that uses a station, as shown in the prompt for each device.
 */
const USE_KEYS: Readonly<Record<TDevice, string>> = {
  keyboard: "E",
  gamepad: "A",
  touch: "Tap",
};

/**
 * The button that uses a station by holding it, as shown for each device.
 */
const HOLD_KEYS: Readonly<Record<TDevice, string>> = {
  keyboard: "Hold E",
  gamepad: "Hold A",
  touch: "Hold",
};

/**
 * The button that throws what the player carries, as shown for each device.
 */
const THROW_KEYS: Readonly<Record<TDevice, string>> = {
  keyboard: "Click",
  gamepad: "RT",
  touch: "Shoot",
};

/**
 * The button that starts the next round early, as shown for each device.
 */
const EARLY_KEYS: Readonly<Record<TDevice, string>> = {
  keyboard: "N",
  gamepad: "View",
  touch: "Tap",
};

/**
 * How the prompt reacts when used: a gold pop when it works, a red shake when it's refused.
 */
export type TPromptReaction = "success" | "fail";

/**
 * The classes that play each reaction.
 */
const PROMPT_REACTIONS = ["hud__prompt--success", "hud__prompt--fail"] as const;

/**
 * Creates a span of text for the prompt.
 *
 * @param className Its class name
 * @param text Its text
 * @returns The span
 */
function chip(className: string, text: string): HTMLSpanElement {
  const span = element("span", className);

  span.textContent = text;

  return span;
}

/**
 * Why a station can't be used, as the prompt says it.
 */
const BLOCKED: Readonly<Record<TBlockReason, (offer: TOffer) => string>> = {
  locked: offer => `Opens at ${points(offer.scoreGate)} score`,
  points: offer => `Needs ${points(offer.price)} points`,
  owned: () => "Already yours",
  full: () => "Ammo full",
  occupied: () => "A zombie is in the way",
  busy: () => "Running",
  cooling: () => "Cooling down",
};

/**
 * A short message in the middle of the screen, such as a round starting.
 */
export interface TBanner {
  readonly title: string;
  readonly subtitle?: string;
  /** During a break, the points for starting the next round now */
  readonly early?: number;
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
function explosiveSlot(kind: TExplosive): { readonly slot: HTMLElement; readonly count: HTMLElement } {
  const slot = element("span", `hud__slot hud__explosive hud__explosive--${kind} frame`);
  const count = element("span", "hud__explosive-count");

  slot.append(count);

  return { slot, count };
}

/**
 * The weapons the HUD shows.
 */
export interface THudWeapons {
  readonly gun: TGunId;
  readonly gunName: string;
  /** How many upgrades the gun has taken */
  readonly level: number;
  /** The color of the tier its level falls in, as CSS */
  readonly tierColor: string;
  /** The other gun carried, or `null` */
  readonly other: TNullable<TGunId>;
  readonly melee: TMeleeId;
  /** How many grenades and sensor bombs are carried */
  readonly explosives: Readonly<Record<TExplosive, number>>;
}

/**
 * The explosives shown in the slots, in order.
 */
const EXPLOSIVE_SLOTS: readonly TExplosive[] = ["grenade", "mine"];

/**
 * A second player, as their corner of the HUD shows them.
 */
export interface THudPartner {
  readonly portrait: string;
  /** Their health left, from 0 to 1 */
  readonly health: number;
  /** Their gun in hand and its ammo, such as "SMG 21 / 150" */
  readonly gun: string;
  /** Up, down with seconds left to pick them up, or out */
  readonly standing: "up" | "down" | "out";
  readonly bleed: number;
  /** What's in their reach, such as "A: Buy SMG", or `null` */
  readonly prompt: TNullable<string>;
}

/**
 * The upgrade picker's contents.
 */
export interface TPicker {
  /** The gun's name */
  readonly gun: string;
  /** The level the gun reaches with the pick */
  readonly level: number;
  /** The tier at that level, and whether this level is the first of it */
  readonly tier: { readonly name: string; readonly color: string; readonly up: boolean };
  readonly choices: readonly TPickerChoice[];
  /** The choice a gamepad or the arrow keys would pick */
  readonly highlighted: number;
  /** The names of the mods the gun has already */
  readonly mods: readonly string[];
  /** What the gun can evolve into, and what that needs, or `null` once it has evolved */
  readonly evolution: TNullable<{ readonly name: string; readonly needs: readonly { readonly name: string; readonly owned: boolean }[] }>;
}

/**
 * What the picker offers: a rank of a stat upgrade, or a mod, a rule the gun's shots follow.
 */
export type TPickerChoice = TPickerUpgrade | TPickerMod | TPickerEvolution;

/**
 * A stat upgrade the picker offers.
 */
export interface TPickerUpgrade {
  readonly kind: "upgrade";
  readonly name: string;
  readonly description: string;
  /** Its rank once picked */
  readonly rank: number;
  /** Its top rank, or `null` when it has none */
  readonly cap: TNullable<number>;
  /** The stat it changes, before and after */
  readonly stat: TStatChange;
}

/**
 * A mod the picker offers.
 */
export interface TPickerMod {
  readonly kind: "mod";
  readonly name: string;
  readonly description: string;
}

/**
 * The gun's evolution, offered once it can evolve.
 */
export interface TPickerEvolution {
  readonly kind: "evolution";
  readonly name: string;
  readonly description: string;
}

/**
 * The badge on a card that isn't a stat upgrade, and the class it adds.
 */
const PICK_BADGES = { mod: { text: "Mod", modifier: "picker__choice--mod" }, evolution: { text: "Evolve", modifier: "picker__choice--evolution" } } as const;

/**
 * Builds the rank an upgrade reaches: pips out of its top rank, or the rank's number when it has
 * no top.
 *
 * @param choice The upgrade offered
 * @returns The rank's element
 */
function rankOf(choice: TPickerUpgrade): HTMLElement {
  const rank = element("span", "picker__rank");

  if (choice.cap === null) {
    rank.textContent = `Rank ${choice.rank}`;

    return rank;
  }

  rank.append(...Array.from({ length: choice.cap }, (_, index) => element("span", index < choice.rank ? "picker__pip picker__pip--on" : "picker__pip")));

  return rank;
}

/**
 * Builds the line showing the stat an upgrade changes, such as "Damage 1.20 → 1.40".
 *
 * @param stat The stat, before and after
 * @returns The line's element
 */
function statOf(stat: TStatChange): HTMLElement {
  const line = element("span", "picker__stat");

  line.append(chip("picker__label", stat.label), chip("picker__before", stat.before), chip("picker__arrow", "→"), chip("picker__after", stat.after));

  return line;
}

/**
 * Builds the line showing what a gun can evolve into, and what that still needs, each ticked once
 * it's had.
 *
 * @param evolution The evolution and its needs
 * @param evolution.name What the gun becomes
 * @param evolution.needs The mod and the perk it needs, and whether each is had
 * @returns The line's element
 */
function evolutionOf(evolution: NonNullable<TPicker["evolution"]>): HTMLElement {
  const line = element("span", "picker__evolution");

  line.append(chip("picker__label", `Evolves into ${evolution.name}:`), ...evolution.needs.map(need => chip(need.owned ? "picker__need picker__need--owned" : "picker__need", need.name)));

  return line;
}

/**
 * The numbers the HUD shows each frame.
 */
export interface THudState {
  readonly health: THealth;
  readonly score: number;
  readonly multiplier: number;
  /** The round number, or `null` in the endless testing mode */
  readonly round: TNullable<number>;
  /** What the run's mode asks beside the round, such as the time left, or `null` */
  readonly goal: TNullable<string>;
  /** The survivor's close-up */
  readonly portrait: string;
  /** The second player, when two play */
  readonly partner: TNullable<THudPartner>;
  readonly ammo: {
    readonly magazine: number;
    readonly reserve: number;
    /** Reload progress from 0 to 1, or `null` when not reloading */
    readonly reload: TNullable<number>;
  };
  readonly weapons: THudWeapons;
  /** What the station in reach offers, or `null` */
  readonly prompt: TNullable<TOffer>;
  readonly banner: TNullable<TBanner>;
  /** A combo being called out, such as "Rampage" */
  readonly call: TNullable<string>;
  /** The boss's health, while one is alive */
  readonly boss: TNullable<TBossBar>;
  /** The perks bought this run */
  readonly perks: readonly { readonly name: string; readonly color: string }[];
  /** The timed power-ups running, and the seconds each has left */
  readonly buffs: readonly { readonly name: string; readonly color: string; readonly seconds: number }[];
  readonly alive: number;
  /** Zombies killed this run */
  readonly kills: number;
  /** How ready each ability with a cooldown is, from 0 to 1, the dash first */
  readonly cooldowns: readonly number[];
  /** The frame rate, or `null` to hide it, as the settings ask */
  readonly fps: TNullable<number>;
  readonly device: TDevice;
  /** Whether the controls hint shows, at the start of a run */
  readonly hint: boolean;
}

/**
 * Shows a row of small colored labels, such as the perks owned, touching the page only when they
 * change.
 *
 * @param row The row's element
 * @param chips The labels and their colors
 */
function showChips(row: HTMLElement, chips: readonly { readonly text: string; readonly color: string }[]): void {
  const key = chips.map(chip => `${chip.text}|${chip.color}`).join(",");

  if (row.dataset.key === key) {
    return;
  }

  row.dataset.key = key;
  row.replaceChildren(...chips.map((chip) => {
    const label = element("span", "hud__chip");

    label.textContent = chip.text;
    label.style.borderColor = chip.color;
    label.style.color = chip.color;

    return label;
  }));
}

/**
 * Creates a weapon icon.
 *
 * @param className The class name
 * @returns The icon
 */
function icon(className: string): HTMLImageElement {
  const created = element("img", className);

  created.alt = "";
  created.draggable = false;

  return created;
}

/**
 * Points an icon at a weapon's image, only when it changes.
 *
 * @param target The icon
 * @param weapon The weapon, or `null` to hide the icon
 */
function setIcon(target: HTMLImageElement, weapon: TNullable<TGunId | TMeleeId>): void {
  target.hidden = !isDefined(weapon);

  if (isDefined(weapon) && target.dataset.weapon !== weapon) {
    target.dataset.weapon = weapon;
    target.src = IconUrls[weapon];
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
  readonly #portrait: HTMLImageElement;
  readonly #partner: HTMLElement;
  readonly #partnerFace: HTMLImageElement;
  readonly #partnerHealth: HTMLElement;
  readonly #partnerFill: HTMLElement;
  readonly #partnerGun: HTMLElement;
  readonly #partnerPrompt: HTMLElement;
  readonly #tally: HTMLElement;
  readonly #cooldowns: HTMLElement;
  readonly #score: HTMLElement;
  readonly #multiplier: HTMLElement;
  /** The multiplier shown now, to bump it as it climbs */
  #shownMultiplier = 1;
  readonly #boss: HTMLElement;
  readonly #perks: HTMLElement;
  readonly #buffs: HTMLElement;
  readonly #bossName: HTMLElement;
  readonly #bossFill: HTMLElement;
  readonly #gunIcon: HTMLImageElement;
  readonly #otherIcon: HTMLImageElement;
  readonly #meleeIcon: HTMLImageElement;
  /** Each explosive's slot and the count on it */
  readonly #explosives: Readonly<Record<TExplosive, { readonly slot: HTMLElement; readonly count: HTMLElement }>>;
  readonly #weaponPlate: HTMLElement;
  readonly #gunName: HTMLElement;
  readonly #gunLevel: HTMLElement;
  /** The gun and level shown now, to pulse the plate as that gun levels up */
  #shownGun: TNullable<{ readonly gun: TGunId; readonly level: number }> = null;
  readonly #magazine: HTMLElement;
  readonly #reserve: HTMLElement;
  readonly #reloadRow: HTMLElement;
  readonly #ammoStatus: HTMLElement;
  readonly #reloadFill: HTMLElement;
  readonly #prompt: HTMLButtonElement;
  readonly #banner: HTMLElement;
  readonly #bannerTitle: HTMLElement;
  readonly #bannerSubtitle: HTMLElement;
  /** Starts the next round early, for the bonus it shows */
  readonly #bannerEarly: HTMLButtonElement;
  /** What the early start shows, to skip rebuilding it when nothing changed */
  #earlyKey = "";
  readonly #call: HTMLElement;
  readonly #stats: HTMLElement;
  readonly #hint: HTMLElement;
  readonly #picker: HTMLElement;
  readonly #pickerPanel: HTMLElement;
  readonly #pickerTitle: HTMLElement;
  readonly #pickerLevel: HTMLElement;
  readonly #pickerChoices: HTMLElement;
  readonly #onPick: (index: number) => void;
  #device: TNullable<TDevice> = null;
  /** What the prompt shows now, so it's rebuilt only when that changes */
  #promptKey = "";
  #pickerKey = "";
  #promptHeld = false;

  /**
   * Builds the HUD inside a container.
   *
   * @param container The element the HUD fills
   * @param onAction Called when an on-screen button is pressed, with the action it stands for
   * @param onPick Called when an upgrade is clicked or tapped in the picker, with its index
   */
  constructor(container: HTMLElement, onAction: (action: TAction) => void, onPick: (index: number) => void) {
    this.root = element("div", "hud");
    this.sticks = element("div", "hud__sticks");
    this.#onPick = onPick;

    const left = element("div", "hud__left");
    const portrait = element("img", "hud__portrait frame");

    this.#portrait = portrait;
    const health = element("div", "hud__health frame");

    portrait.alt = "";
    portrait.draggable = false;

    this.#healthFill = element("div", "hud__health-fill");
    health.append(this.#healthFill);
    this.#perks = element("div", "hud__perks");
    this.#round = element("div", "hud__round stencil");
    this.#tally = element("div", "hud__tally legible");
    this.#cooldowns = element("div", "hud__cooldowns");

    // Under the health, the cooldowns; then the round, with kills and zombies up beside it.
    const standing = element("div", "hud__standing");

    standing.append(this.#round, this.#tally);
    left.append(portrait, health, this.#cooldowns, standing, this.#perks);

    // The second player's corner, under the first's: their face, health, gun and what's in reach.
    this.#partner = element("div", "hud__partner plate--steel");
    this.#partnerFace = element("img", "hud__partner-face frame");
    this.#partnerFace.alt = "";
    this.#partnerFace.draggable = false;
    this.#partnerHealth = element("div", "hud__partner-health");
    this.#partnerFill = element("div", "hud__partner-fill");
    this.#partnerHealth.append(this.#partnerFill);
    this.#partnerGun = element("div", "hud__partner-gun legible");
    this.#partnerPrompt = element("div", "hud__partner-prompt legible");
    this.#partner.append(this.#partnerFace, this.#partnerHealth, this.#partnerGun, this.#partnerPrompt);
    this.#partner.hidden = true;
    left.append(this.#partner);

    const center = element("div", "hud__center");

    const scorePlate = element("div", "hud__score-plate plate--steel");

    this.#score = element("span", "hud__score");
    this.#multiplier = element("span", "hud__multiplier");
    this.#multiplier.hidden = true;
    scorePlate.append(this.#score, this.#multiplier);
    this.#boss = element("div", "hud__boss");
    this.#bossName = element("div", "hud__boss-name stencil");
    this.#bossFill = element("div", "hud__boss-fill");

    const bossBar = element("div", "hud__boss-bar");

    bossBar.append(this.#bossFill);
    this.#boss.append(this.#bossName, bossBar);
    this.#buffs = element("div", "hud__buffs");
    center.append(scorePlate, this.#boss, this.#buffs);

    // The gun in hand on a plate: its icon, ammo, name and level, and the reload under them; the
    // other gun and the melee weapon wait in slots above.
    const weapon = element("div", "hud__weapon");
    const slots = element("div", "hud__slots");
    const plate = element("div", "hud__weapon-plate plate--steel");
    const ammo = element("div", "hud__ammo");
    const name = element("div", "hud__gun");
    const reload = element("div", "hud__reload");

    this.#weaponPlate = plate;

    this.#gunIcon = icon("hud__icon hud__icon--gun");
    this.#otherIcon = icon("hud__icon hud__slot frame");
    this.#meleeIcon = icon("hud__icon hud__slot frame");
    this.#explosives = {
      grenade: explosiveSlot("grenade"),
      mine: explosiveSlot("mine"),
    };
    slots.append(...EXPLOSIVE_SLOTS.map(kind => this.#explosives[kind].slot), this.#otherIcon, this.#meleeIcon);
    this.#gunName = element("span", "hud__gun-name");
    this.#gunLevel = element("span", "hud__gun-level");
    name.append(this.#gunName, this.#gunLevel);
    this.#magazine = element("span", "hud__magazine stencil");
    this.#reserve = element("span", "hud__reserve");
    ammo.append(this.#magazine, this.#reserve);
    this.#reloadRow = element("div", "hud__reload-row");
    this.#ammoStatus = element("span", "hud__ammo-status");
    this.#reloadFill = element("div", "hud__reload-fill");
    reload.append(this.#reloadFill);
    this.#reloadRow.append(this.#ammoStatus, reload);
    plate.append(this.#gunIcon, ammo, name, this.#reloadRow);
    weapon.append(slots, plate);

    this.#prompt = button("hud__prompt plate--steel", "Use", () => onAction("interact"));
    // Some prompts are used by holding, such as rebuilding a window.
    this.#prompt.addEventListener("pointerdown", () => {
      this.#promptHeld = true;
    });

    for (const release of ["pointerup", "pointercancel", "pointerleave"] as const) {
      this.#prompt.addEventListener(release, () => {
        this.#promptHeld = false;
      });
    }

    this.#banner = element("div", "hud__banner");
    this.#bannerTitle = element("div", "hud__banner-title stencil");
    this.#bannerSubtitle = element("div", "hud__banner-subtitle legible");
    this.#bannerEarly = button("hud__banner-early", "Start the next round now", () => onAction("nextRound"));
    this.#banner.append(this.#bannerTitle, this.#bannerSubtitle, this.#bannerEarly);
    this.#call = element("div", "hud__call stencil");
    this.#call.hidden = true;

    this.#stats = element("div", "hud__stats legible");
    this.#hint = element("div", "hud__hint legible");

    this.#picker = element("div", "overlay picker");
    this.#picker.hidden = true;

    // The gun and the level it reaches over the cards, in its tier's color.
    this.#pickerPanel = element("div", "overlay__panel plate");
    this.#pickerTitle = element("h2", "overlay__title");
    this.#pickerLevel = element("div", "picker__level");
    this.#pickerChoices = element("div", "picker__choices");
    this.#pickerPanel.append(this.#pickerTitle, this.#pickerLevel, this.#pickerChoices);
    this.#picker.append(this.#pickerPanel);

    this.root.append(
      this.sticks,
      left,
      center,
      this.#stats,
      button("hud__pause plate--steel", "Pause", () => onAction("pause")),
      weapon,
      button("hud__touch hud__touch--reload", "Reload", () => onAction("reload")),
      button("hud__touch hud__touch--swap", "Swap guns", () => onAction("swap")),
      button("hud__touch hud__touch--melee", "Swing melee weapon", () => onAction("melee")),
      button("hud__touch hud__touch--dash", "Dash", () => onAction("dash")),
      button("hud__touch hud__touch--grenade", "Throw a grenade", () => onAction("grenade")),
      button("hud__touch hud__touch--plant", "Plant a sensor bomb", () => onAction("plant")),
      this.#prompt,
      this.#banner,
      this.#call,
      this.#hint,
      this.#picker,
    );
    container.append(this.root);
  }

  /**
   * Shows or hides the whole HUD, such as behind the title screen.
   *
   * @param visible Whether it shows
   */
  show(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /**
   * Whether the on-screen prompt is being held down, for prompts used by holding.
   *
   * @returns Whether it is held
   */
  get promptHeld(): boolean {
    return this.#promptHeld && !this.#prompt.hidden;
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
    setText(this.#round, isDefined(state.round) ? `Round ${state.round}${isDefined(state.goal) ? ` · ${state.goal}` : ""}` : "Endless");

    if (this.#portrait.getAttribute("src") !== state.portrait) {
      this.#portrait.src = state.portrait;
    }

    this.#showPartner(state.partner);
    setText(this.#score, points(state.score));
    this.#showMultiplier(state.multiplier);

    this.#showWeapons(state.weapons);

    const { magazine, reserve, reload } = state.ammo;

    const status = isDefined(reload) ? "Reloading" : magazine === 0 ? (reserve === 0 ? "No ammo" : "Reload!") : "";

    setText(this.#magazine, String(magazine));
    setText(this.#reserve, `/ ${reserve}`);
    setText(this.#ammoStatus, status);
    this.#magazine.classList.toggle("hud__magazine--empty", magazine === 0);
    // The reload row only shows while reloading or out of ammo; its bar only while reloading.
    const idle = status === "";

    if (this.#reloadRow.hidden !== idle) {
      this.#reloadRow.hidden = idle;
    }

    this.#reloadRow.classList.toggle("hud__reload-row--reloading", isDefined(reload));
    this.#reloadFill.style.width = `${(reload ?? 0) * 100}%`;

    this.#showPrompt(state.prompt, state.device);

    showChips(this.#perks, state.perks.map(perk => ({ text: perk.name, color: perk.color })));
    showChips(this.#buffs, state.buffs.map(buff => ({ text: `${buff.name} ${Math.ceil(buff.seconds)}`, color: buff.color })));

    this.#boss.hidden = !isDefined(state.boss);
    setText(this.#bossName, state.boss?.name ?? "");
    this.#bossFill.style.width = `${(state.boss?.health ?? 0) * 100}%`;

    this.#banner.hidden = !isDefined(state.banner);
    setText(this.#bannerTitle, state.banner?.title ?? "");
    setText(this.#bannerSubtitle, state.banner?.subtitle ?? "");
    this.#showEarly(state.banner?.early, state.device);

    this.#showCall(state.call);
    setText(this.#tally, `${points(state.kills)} kills · ${points(state.alive)} alive`);
    this.#showCooldowns(state.cooldowns);
    this.#stats.hidden = !isDefined(state.fps);
    setText(this.#stats, isDefined(state.fps) ? `${Math.round(state.fps)} FPS` : "");

    this.#hint.classList.toggle("hud__hint--shown", state.hint);

    if (state.device !== this.#device) {
      this.#device = state.device;
      this.#hint.textContent = HINTS[state.device];
      this.root.dataset.device = state.device;
    }
  }

  /**
   * Shows the upgrade picker, or hides it.
   *
   * @param picker What it offers, or `null` to hide it
   */
  showPicker(picker: TNullable<TPicker>): void {
    this.#picker.hidden = !isDefined(picker);

    if (!isDefined(picker)) {
      this.#pickerKey = "";

      return;
    }

    const key = `${picker.gun}|${picker.level}|${picker.choices.map(choice => choice.name).join("|")}|${picker.evolution?.needs.map(need => need.owned).join() ?? ""}`;

    if (key !== this.#pickerKey) {
      this.#pickerKey = key;
      this.#pickerPanel.style.setProperty("--tier", picker.tier.color);
      this.#pickerTitle.textContent = picker.choices.every(choice => choice.kind === "mod") ? `Mod ${picker.gun}` : `Upgrade ${picker.gun}`;
      this.#pickerLevel.replaceChildren(
        chip("picker__levels", `Lv ${picker.level - 1} → ${picker.level}`),
        chip(picker.tier.up ? "picker__tier picker__tier--up" : "picker__tier", picker.tier.up ? `New tier: ${picker.tier.name}` : picker.tier.name),
        ...(picker.mods.length > 0 ? [chip("picker__mods", picker.mods.join(" · "))] : []),
        ...(isDefined(picker.evolution) ? [evolutionOf(picker.evolution)] : []),
      );
      this.#pickerChoices.replaceChildren(...picker.choices.map((choice, index) => {
        // A mod or an evolution changes how the gun plays, so its card says what it does rather
        // than a stat.
        const badge = choice.kind === "upgrade" ? null : PICK_BADGES[choice.kind];
        const card = button(`picker__choice plate--steel ${badge?.modifier ?? ""}`.trim(), choice.name, () => this.#onPick(index));

        card.append(chip("picker__name", `${index + 1}. ${choice.name}`), ...(choice.kind === "upgrade"
          ? [rankOf(choice), statOf(choice.stat)]
          : [chip("picker__badge", badge?.text ?? "")]), chip("picker__text", choice.description));

        return card;
      }));
    }

    [...this.#pickerChoices.children].forEach((card, index) => card.classList.toggle("picker__choice--highlighted", index === picker.highlighted));
  }

  /**
   * Shows the gun in hand with its level in its tier's color, the other gun and the melee weapon.
   *
   * @param weapons The weapons
   */
  #showWeapons(weapons: THudWeapons): void {
    setIcon(this.#gunIcon, weapons.gun);
    setIcon(this.#otherIcon, weapons.other);
    setIcon(this.#meleeIcon, weapons.melee);

    for (const kind of EXPLOSIVE_SLOTS) {
      const { slot, count } = this.#explosives[kind];
      const carried = weapons.explosives[kind];

      setText(count, String(carried));
      slot.classList.toggle("hud__explosive--empty", carried === 0);
    }
    setText(this.#gunName, weapons.gunName);
    setText(this.#gunLevel, weapons.level > 0 ? `Lv ${weapons.level}` : "");
    this.#gunLevel.hidden = weapons.level === 0;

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
   * Calls out a combo, replaying its entrance each time a new one is called.
   *
   * @param call The call, or `null` to hide it
   */
  #showCall(call: TNullable<string>): void {
    const text = call ?? "";

    if (this.#call.textContent === text) {
      return;
    }

    // Showing it again replays its entrance; one call replacing another restarts it by hand.
    const replacing = !this.#call.hidden && isDefined(call);

    this.#call.hidden = !isDefined(call);
    this.#call.textContent = text;

    if (replacing) {
      this.#call.style.animation = "none";
      void this.#call.offsetWidth;
      this.#call.style.animation = "";
    }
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
    setText(this.#multiplier, `×${shown.toFixed(1)}`);

    if (shown > this.#shownMultiplier) {
      replay(this.#multiplier, "hud__multiplier--bump");
    }

    this.#shownMultiplier = shown;
  }

  /**
   * Shows the second player's corner, or hides it when one plays alone.
   *
   * @param partner The second player, or `null`
   */
  #showPartner(partner: TNullable<THudPartner>): void {
    this.#partner.hidden = !isDefined(partner);

    if (!isDefined(partner)) {
      return;
    }

    if (this.#partnerFace.getAttribute("src") !== partner.portrait) {
      this.#partnerFace.src = partner.portrait;
    }

    this.#partner.dataset.standing = partner.standing;
    this.#partnerFill.style.width = `${Math.round(partner.health * 100)}%`;
    setText(this.#partnerGun, partner.standing === "down" ? `Down · ${Math.ceil(partner.bleed)}` : partner.standing === "out" ? "Out" : partner.gun);
    setText(this.#partnerPrompt, partner.prompt ?? "");
    this.#partnerPrompt.hidden = !isDefined(partner.prompt);
  }

  /**
   * Shows the button that starts the next round early, with its bonus, or hides it.
   *
   * @param bonus The points for starting now, or nothing outside a break
   * @param device The device used last, which names the button to press
   */
  #showEarly(bonus: number | undefined, device: TDevice): void {
    this.#bannerEarly.hidden = !isDefined(bonus);

    const key = EARLY_KEYS[device];
    const shown = isDefined(bonus) ? `${key}|${bonus}` : "";

    if (!isDefined(bonus) || shown === this.#earlyKey) {
      return;
    }

    this.#earlyKey = shown;
    this.#bannerEarly.setAttribute("aria-label", `${key}: start the next round now, for ${points(bonus)} points`);
    this.#bannerEarly.replaceChildren(chip("hud__key", key), chip("hud__action", "Start now"), chip("hud__cost", `+${points(bonus)}`));
  }

  /**
   * Shows what the station in reach offers, or hides the prompt.
   *
   * @param offer The offer, or `null`
   * @param device The device used last, which names the button to press
   */
  #showPrompt(offer: TNullable<TOffer>, device: TDevice): void {
    this.#prompt.hidden = !isDefined(offer);

    if (!isDefined(offer)) {
      // Shown again later, it pops in afresh.
      this.#prompt.classList.remove(...PROMPT_REACTIONS);

      return;
    }

    const key = (offer.hold ? HOLD_KEYS : USE_KEYS)[device];
    // Short on points shows the price in red; any other reason is spelled out.
    const short = offer.blocked === "points";
    const why = isDefined(offer.blocked) && !short ? BLOCKED[offer.blocked](offer) : null;
    const price = !isDefined(why) && offer.price > 0 ? points(offer.price) : null;
    const thrown = offer.throws === true ? THROW_KEYS[device] : null;
    const shown = [key, offer.label, why, price, short, thrown].join("|");

    if (shown === this.#promptKey) {
      return;
    }

    this.#promptKey = shown;
    this.#prompt.setAttribute("aria-label", isDefined(offer.blocked) ? `${offer.label}: ${BLOCKED[offer.blocked](offer)}` : `${key}: ${offer.label}${isDefined(price) ? `, ${price} points` : ""}${isDefined(thrown) ? `; ${thrown}: throw` : ""}`);
    this.#prompt.classList.toggle("hud__prompt--blocked", isDefined(offer.blocked));
    // The key to press, what it does, then its price (red when short), or why it can't be done
    // yet; then the key that throws, for what's carried.
    this.#prompt.replaceChildren(
      ...(isDefined(offer.blocked) ? [] : [chip("hud__key", key)]),
      chip("hud__action", offer.label),
      ...(isDefined(thrown) ? [chip("hud__key", thrown), chip("hud__action", "Throw")] : []),
      ...(isDefined(price) ? [chip(short ? "hud__cost hud__cost--short" : "hud__cost", price)] : []),
      ...(isDefined(why) ? [chip("hud__why", why)] : []),
    );
  }
}
