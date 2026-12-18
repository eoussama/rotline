import type { TNullable } from "@eoussama/core";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { THealth } from "../core/health";
import type { TBlockReason, TOffer } from "../core/stations";
import type { TAction, TDevice } from "../input/player-input";

import { isDefined } from "@eoussama/core";

import { MAX_TIER } from "../content/weapons";
import { IconUrls } from "../resources";

import "./hud.css";



/**
 * The controls shown at the bottom of the screen for each device.
 */
const HINTS: Readonly<Record<TDevice, string>> = {
  keyboard: "WASD moves · Mouse aims · Click shoots · Right click or V swings · Q or wheel swaps · R reloads · E uses · Esc pauses",
  gamepad: "Left stick moves · Right stick aims · RT shoots · RB swings · Y swaps · X reloads · A uses · Start pauses",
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
 * Why a station can't be used, as the prompt says it.
 */
const BLOCKED: Readonly<Record<TBlockReason, (offer: TOffer) => string>> = {
  locked: offer => `Opens at ${points(offer.scoreGate)} score`,
  points: offer => `Needs ${points(offer.price)} points`,
  owned: () => "Already yours",
  full: () => "Ammo full",
  maxed: () => "Fully upgraded",
  occupied: () => "A zombie is in the way",
  busy: () => "Running",
  cooling: () => "Cooling down",
};

/**
 * What the overlay says for each screen it covers.
 */
const OVERLAYS = {
  paused: { title: "Paused", action: "Resume" },
  over: { title: "You died", action: "Try again" },
} as const;

/**
 * A short message in the middle of the screen, such as a round starting.
 */
export interface TBanner {
  readonly title: string;
  readonly subtitle?: string;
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
 * The weapons the HUD shows.
 */
export interface THudWeapons {
  readonly gun: TGunId;
  readonly gunName: string;
  readonly tier: number;
  readonly tierName: string;
  /** The other gun carried, or `null` */
  readonly other: TNullable<TGunId>;
  readonly melee: TMeleeId;
}

/**
 * The upgrade picker's contents.
 */
export interface TPicker {
  readonly title: string;
  readonly choices: readonly { readonly name: string; readonly description: string }[];
  /** The choice a gamepad or the arrow keys would pick */
  readonly highlighted: number;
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
  /** The boss's health, while one is alive */
  readonly boss: TNullable<TBossBar>;
  /** The perks bought this run */
  readonly perks: readonly { readonly name: string; readonly color: string }[];
  /** The timed power-ups running, and the seconds each has left */
  readonly buffs: readonly { readonly name: string; readonly color: string; readonly seconds: number }[];
  readonly alive: number;
  readonly fps: number;
  readonly device: TDevice;
}

/**
 * Formats seconds as minutes and seconds.
 *
 * @param seconds The time
 * @returns The time as `m:ss`
 */
export function clock(seconds: number): string {
  const whole = Math.floor(seconds);

  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Formats a whole number with thousands separators.
 *
 * @param value The number
 * @returns The formatted number, such as `12,480`
 */
export function points(value: number): string {
  return Math.floor(value).toLocaleString("en-US");
}

/**
 * Creates an element with a class name.
 *
 * @param tag The tag name
 * @param className The class name
 * @returns The element
 */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);

  created.className = className;

  return created;
}

/**
 * Creates a HUD button that drops focus after a click, so Space (fire) can't press it again.
 *
 * @param className The class name
 * @param label The accessible name
 * @param onPress Called when pressed
 * @returns The button
 */
function button(className: string, label: string, onPress: () => void): HTMLButtonElement {
  const created = element("button", className);

  created.type = "button";
  created.setAttribute("aria-label", label);
  created.addEventListener("click", () => {
    created.blur();
    onPress();
  });

  return created;
}

/**
 * Sets an element's text only when it changes, to avoid needless page work every frame.
 *
 * @param target The element
 * @param text The text
 */
function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) {
    target.textContent = text;
  }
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
 * touch buttons, the upgrade picker, and the pause and game-over overlays.
 */
export class Hud {
  readonly root: HTMLElement;
  readonly sticks: HTMLElement;
  readonly #healthFill: HTMLElement;
  readonly #round: HTMLElement;
  readonly #score: HTMLElement;
  readonly #multiplier: HTMLElement;
  readonly #boss: HTMLElement;
  readonly #perks: HTMLElement;
  readonly #buffs: HTMLElement;
  readonly #bossName: HTMLElement;
  readonly #bossFill: HTMLElement;
  readonly #gunIcon: HTMLImageElement;
  readonly #otherIcon: HTMLImageElement;
  readonly #meleeIcon: HTMLImageElement;
  readonly #gunName: HTMLElement;
  readonly #pips: HTMLElement[];
  readonly #ammoCount: HTMLElement;
  readonly #ammoStatus: HTMLElement;
  readonly #reloadFill: HTMLElement;
  readonly #prompt: HTMLButtonElement;
  readonly #banner: HTMLElement;
  readonly #bannerTitle: HTMLElement;
  readonly #bannerSubtitle: HTMLElement;
  readonly #stats: HTMLElement;
  readonly #hint: HTMLElement;
  readonly #picker: HTMLElement;
  readonly #pickerTitle: HTMLElement;
  readonly #pickerChoices: HTMLElement;
  readonly #onPick: (index: number) => void;
  readonly #overlay: HTMLElement;
  readonly #overlayTitle: HTMLElement;
  readonly #overlayText: HTMLElement;
  readonly #overlayButton: HTMLButtonElement;
  #device: TNullable<TDevice> = null;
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
    const health = element("div", "hud__health");

    this.#healthFill = element("div", "hud__health-fill");
    health.append(this.#healthFill);
    this.#perks = element("div", "hud__perks");
    left.append(health, this.#perks);

    const center = element("div", "hud__center");

    this.#round = element("div", "hud__round");
    this.#score = element("div", "hud__score");
    this.#multiplier = element("span", "hud__multiplier");
    this.#boss = element("div", "hud__boss");
    this.#bossName = element("div", "hud__boss-name");
    this.#bossFill = element("div", "hud__boss-fill");

    const bossBar = element("div", "hud__boss-bar");

    bossBar.append(this.#bossFill);
    this.#boss.append(this.#bossName, bossBar);
    this.#buffs = element("div", "hud__buffs");
    center.append(this.#round, this.#score, this.#multiplier, this.#boss, this.#buffs);

    const weapon = element("div", "hud__weapon");
    const arms = element("div", "hud__arms");
    const name = element("div", "hud__gun");
    const pips = element("span", "hud__pips");
    const reload = element("div", "hud__reload");

    this.#gunIcon = icon("hud__icon hud__icon--gun");
    this.#otherIcon = icon("hud__icon hud__icon--other");
    this.#meleeIcon = icon("hud__icon hud__icon--melee");
    arms.append(this.#otherIcon, this.#meleeIcon, this.#gunIcon);
    this.#gunName = element("span", "hud__gun-name");
    this.#pips = Array.from({ length: MAX_TIER }, () => element("span", "hud__pip"));
    pips.append(...this.#pips);
    name.append(this.#gunName, pips);
    this.#ammoCount = element("div", "hud__ammo-count");
    this.#ammoStatus = element("div", "hud__ammo-status");
    this.#reloadFill = element("div", "hud__reload-fill");
    reload.append(this.#reloadFill);
    weapon.append(arms, name, this.#ammoCount, reload, this.#ammoStatus);

    this.#prompt = button("hud__prompt", "Use", () => onAction("interact"));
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
    this.#bannerTitle = element("div", "hud__banner-title");
    this.#bannerSubtitle = element("div", "hud__banner-subtitle");
    this.#banner.append(this.#bannerTitle, this.#bannerSubtitle);

    this.#stats = element("div", "hud__stats");
    this.#hint = element("div", "hud__hint");

    this.#picker = element("div", "overlay picker");
    this.#picker.hidden = true;

    const pickerPanel = element("div", "overlay__panel");

    this.#pickerTitle = element("h2", "overlay__title");
    this.#pickerChoices = element("div", "picker__choices");
    pickerPanel.append(this.#pickerTitle, this.#pickerChoices);
    this.#picker.append(pickerPanel);

    this.#overlay = element("div", "overlay");
    this.#overlay.hidden = true;

    const panel = element("div", "overlay__panel");

    this.#overlayTitle = element("h2", "overlay__title");
    this.#overlayText = element("p", "overlay__text");
    this.#overlayButton = button("overlay__button", "Continue", () => onAction("confirm"));
    panel.append(this.#overlayTitle, this.#overlayText, this.#overlayButton);
    this.#overlay.append(panel);

    this.root.append(
      this.sticks,
      left,
      center,
      this.#stats,
      button("hud__pause", "Pause", () => onAction("pause")),
      weapon,
      button("hud__touch hud__touch--reload", "Reload", () => onAction("reload")),
      button("hud__touch hud__touch--swap", "Swap guns", () => onAction("swap")),
      button("hud__touch hud__touch--melee", "Swing melee weapon", () => onAction("melee")),
      this.#prompt,
      this.#banner,
      this.#hint,
      this.#picker,
      this.#overlay,
    );
    container.append(this.root);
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
    setText(this.#round, isDefined(state.round) ? `Round ${state.round}` : "Endless");
    setText(this.#score, points(state.score));
    setText(this.#multiplier, state.multiplier > 1 ? `×${state.multiplier.toFixed(1)}` : "");
    this.#multiplier.hidden = state.multiplier <= 1;

    this.#showWeapons(state.weapons);

    const { magazine, reserve, reload } = state.ammo;

    setText(this.#ammoCount, `${magazine} / ${reserve}`);
    setText(this.#ammoStatus, isDefined(reload) ? "Reloading" : magazine === 0 ? (reserve === 0 ? "No ammo" : "Reload!") : "");
    this.#ammoCount.classList.toggle("hud__ammo-count--empty", magazine === 0);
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

    setText(this.#stats, `${state.alive} alive · ${Math.round(state.fps)} fps`);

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

    const key = `${picker.title}|${picker.choices.map(choice => choice.name).join("|")}`;

    if (key !== this.#pickerKey) {
      this.#pickerKey = key;
      this.#pickerTitle.textContent = picker.title;
      this.#pickerChoices.replaceChildren(...picker.choices.map((choice, index) => {
        const card = button("picker__choice", choice.name, () => this.#onPick(index));
        const title = element("span", "picker__name");
        const text = element("span", "picker__text");

        title.textContent = `${index + 1}. ${choice.name}`;
        text.textContent = choice.description;
        card.append(title, text);

        return card;
      }));
    }

    [...this.#pickerChoices.children].forEach((card, index) => card.classList.toggle("picker__choice--highlighted", index === picker.highlighted));
  }

  /**
   * Shows an overlay, or hides it.
   *
   * @param screen Which overlay to show, or `null` to hide it
   * @param text The overlay's message
   */
  showOverlay(screen: TNullable<keyof typeof OVERLAYS>, text = ""): void {
    this.#overlay.hidden = !isDefined(screen);

    if (isDefined(screen)) {
      this.#overlayTitle.textContent = OVERLAYS[screen].title;
      this.#overlayText.textContent = text;
      this.#overlayButton.textContent = OVERLAYS[screen].action;
    }
  }

  /**
   * Shows the gun in hand with its tier, the other gun and the melee weapon.
   *
   * @param weapons The weapons
   */
  #showWeapons(weapons: THudWeapons): void {
    setIcon(this.#gunIcon, weapons.gun);
    setIcon(this.#otherIcon, weapons.other);
    setIcon(this.#meleeIcon, weapons.melee);
    setText(this.#gunName, weapons.tier > 0 ? `${weapons.gunName} · ${weapons.tierName}` : weapons.gunName);
    this.#gunName.dataset.tier = String(weapons.tier);
    this.#pips.forEach((pip, index) => pip.classList.toggle("hud__pip--on", index < weapons.tier));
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
      return;
    }

    const key = (offer.hold ? HOLD_KEYS : USE_KEYS)[device];
    const price = offer.price > 0 ? ` · ${points(offer.price)} points` : "";
    const text = isDefined(offer.blocked) ? `${offer.label} · ${BLOCKED[offer.blocked](offer)}` : `${key} · ${offer.label}${price}`;

    setText(this.#prompt, text);
    this.#prompt.classList.toggle("hud__prompt--blocked", isDefined(offer.blocked));
  }
}
