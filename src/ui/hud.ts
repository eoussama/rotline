import type { TNullable } from "@eoussama/core";
import type { THealth } from "../core/health";
import type { TDevice } from "../input/player-input";

import { isDefined } from "@eoussama/core";

import "./hud.css";



/**
 * The controls shown at the bottom of the screen for each device.
 */
const HINTS: Readonly<Record<TDevice, string>> = {
  keyboard: "WASD / arrows move · Mouse aims · Click or Space shoots · R reloads · Esc pauses",
  gamepad: "Left stick moves · Right stick aims · RT shoots · X reloads · Start pauses",
  touch: "Left thumb moves · Right thumb aims and shoots",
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
 * The numbers the HUD shows each frame.
 */
export interface THudState {
  readonly health: THealth;
  readonly coins: number;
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
  readonly banner: TNullable<TBanner>;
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
 * The heads-up display, drawn in HTML over the game canvas: health and coins, round and score,
 * ammo, round banners, the controls for the active device, touch buttons, and the pause and
 * game-over overlays.
 */
export class Hud {
  readonly root: HTMLElement;
  readonly sticks: HTMLElement;
  readonly #healthFill: HTMLElement;
  readonly #coins: HTMLElement;
  readonly #round: HTMLElement;
  readonly #score: HTMLElement;
  readonly #multiplier: HTMLElement;
  readonly #ammoCount: HTMLElement;
  readonly #ammoStatus: HTMLElement;
  readonly #reloadFill: HTMLElement;
  readonly #banner: HTMLElement;
  readonly #bannerTitle: HTMLElement;
  readonly #bannerSubtitle: HTMLElement;
  readonly #stats: HTMLElement;
  readonly #hint: HTMLElement;
  readonly #overlay: HTMLElement;
  readonly #overlayTitle: HTMLElement;
  readonly #overlayText: HTMLElement;
  readonly #overlayButton: HTMLButtonElement;
  #device: TNullable<TDevice> = null;

  /**
   * Builds the HUD inside a container.
   *
   * @param container The element the HUD fills
   * @param actions What the on-screen buttons do
   * @param actions.onPause Called when the pause button is pressed
   * @param actions.onConfirm Called when the overlay's button is pressed
   * @param actions.onReload Called when the touch reload button is pressed
   */
  constructor(container: HTMLElement, { onPause, onConfirm, onReload }: { onPause: () => void; onConfirm: () => void; onReload: () => void }) {
    this.root = element("div", "hud");
    this.sticks = element("div", "hud__sticks");

    const left = element("div", "hud__left");
    const health = element("div", "hud__health");

    this.#healthFill = element("div", "hud__health-fill");
    health.append(this.#healthFill);
    this.#coins = element("div", "hud__coins");
    left.append(health, this.#coins);

    const center = element("div", "hud__center");

    this.#round = element("div", "hud__round");
    this.#score = element("div", "hud__score");
    this.#multiplier = element("span", "hud__multiplier");
    center.append(this.#round, this.#score, this.#multiplier);

    const ammo = element("div", "hud__ammo");
    const reload = element("div", "hud__reload");

    this.#ammoCount = element("div", "hud__ammo-count");
    this.#ammoStatus = element("div", "hud__ammo-status");
    this.#reloadFill = element("div", "hud__reload-fill");
    reload.append(this.#reloadFill);
    ammo.append(this.#ammoCount, reload, this.#ammoStatus);

    this.#banner = element("div", "hud__banner");
    this.#bannerTitle = element("div", "hud__banner-title");
    this.#bannerSubtitle = element("div", "hud__banner-subtitle");
    this.#banner.append(this.#bannerTitle, this.#bannerSubtitle);

    this.#stats = element("div", "hud__stats");
    this.#hint = element("div", "hud__hint");

    this.#overlay = element("div", "overlay");
    this.#overlay.hidden = true;

    const panel = element("div", "overlay__panel");

    this.#overlayTitle = element("h2", "overlay__title");
    this.#overlayText = element("p", "overlay__text");
    this.#overlayButton = button("overlay__button", "Continue", onConfirm);
    panel.append(this.#overlayTitle, this.#overlayText, this.#overlayButton);
    this.#overlay.append(panel);

    this.root.append(
      this.sticks,
      left,
      center,
      this.#stats,
      button("hud__pause", "Pause", onPause),
      ammo,
      button("hud__reload-button", "Reload", onReload),
      this.#banner,
      this.#hint,
      this.#overlay,
    );
    container.append(this.root);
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
    setText(this.#coins, points(state.coins));
    setText(this.#round, isDefined(state.round) ? `Round ${state.round}` : "Endless");
    setText(this.#score, points(state.score));
    setText(this.#multiplier, state.multiplier > 1 ? `×${state.multiplier.toFixed(1)}` : "");
    this.#multiplier.hidden = state.multiplier <= 1;

    const { magazine, reserve, reload } = state.ammo;

    setText(this.#ammoCount, `${magazine} / ${reserve}`);
    setText(this.#ammoStatus, isDefined(reload) ? "Reloading" : magazine === 0 ? (reserve === 0 ? "No ammo" : "Reload!") : "");
    this.#ammoCount.classList.toggle("hud__ammo-count--empty", magazine === 0);
    this.#reloadFill.style.width = `${(reload ?? 0) * 100}%`;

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
}
