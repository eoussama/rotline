import type { THealth } from "../core/health";
import type { TDevice } from "../input/player-input";

import "./hud.css";



/**
 * The controls shown at the bottom of the screen for each device.
 */
const HINTS: Readonly<Record<TDevice, string>> = {
  keyboard: "WASD / arrows move · Mouse aims · Click or Space shoots · Esc pauses · +/- zombies",
  gamepad: "Left stick moves · Right stick aims · RT shoots · Start pauses",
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
 * The numbers the HUD shows each frame.
 */
export interface THudState {
  readonly health: THealth;
  readonly zombies: number;
  readonly target: number;
  readonly kills: number;
  readonly seconds: number;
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
 * The heads-up display, drawn in HTML over the game canvas: health, stats, the controls for the
 * active device, a pause button for touch screens, and the pause and game-over overlays.
 */
export class Hud {
  readonly root: HTMLElement;
  readonly sticks: HTMLElement;
  readonly #healthFill: HTMLElement;
  readonly #stats: HTMLElement;
  readonly #hint: HTMLElement;
  readonly #overlay: HTMLElement;
  readonly #overlayTitle: HTMLElement;
  readonly #overlayText: HTMLElement;
  readonly #overlayButton: HTMLButtonElement;
  readonly #pauseButton: HTMLButtonElement;
  #device: TDevice | undefined;

  /**
   * Builds the HUD inside a container.
   *
   * @param container The element the HUD fills
   * @param actions What the on-screen buttons do
   * @param actions.onPause Called when the pause button is pressed
   * @param actions.onConfirm Called when the overlay's button is pressed
   */
  constructor(container: HTMLElement, { onPause, onConfirm }: { onPause: () => void; onConfirm: () => void }) {
    this.root = element("div", "hud");
    this.sticks = element("div", "hud__sticks");

    const health = element("div", "hud__health");

    this.#healthFill = element("div", "hud__health-fill");
    health.append(this.#healthFill);
    this.#stats = element("div", "hud__stats");
    this.#hint = element("div", "hud__hint");

    this.#pauseButton = element("button", "hud__pause");
    this.#pauseButton.type = "button";
    this.#pauseButton.setAttribute("aria-label", "Pause");
    this.#pauseButton.addEventListener("click", () => {
      // Drop focus, or Space (fire) would press the button again.
      this.#pauseButton.blur();
      onPause();
    });

    this.#overlay = element("div", "overlay");
    this.#overlay.hidden = true;

    const panel = element("div", "overlay__panel");

    this.#overlayTitle = element("h2", "overlay__title");
    this.#overlayText = element("p", "overlay__text");
    this.#overlayButton = element("button", "overlay__button");
    this.#overlayButton.type = "button";
    this.#overlayButton.addEventListener("click", () => {
      this.#overlayButton.blur();
      onConfirm();
    });
    panel.append(this.#overlayTitle, this.#overlayText, this.#overlayButton);
    this.#overlay.append(panel);

    this.root.append(this.sticks, health, this.#stats, this.#pauseButton, this.#hint, this.#overlay);
    container.append(this.root);
  }

  /**
   * Shows this frame's numbers.
   *
   * @param state The numbers
   */
  update(state: THudState): void {
    this.#healthFill.style.width = `${(state.health.current / state.health.max) * 100}%`;
    this.#healthFill.classList.toggle("hud__health-fill--low", state.health.current / state.health.max < 0.35);
    this.#stats.textContent = `Kills ${state.kills} · ${clock(state.seconds)} · Zombies ${state.zombies}/${state.target} · ${Math.round(state.fps)} fps`;

    if (state.device !== this.#device) {
      this.#device = state.device;
      this.#hint.textContent = HINTS[state.device];
      this.root.dataset.device = state.device;
    }
  }

  /**
   * Shows an overlay, or hides it.
   *
   * @param screen Which overlay to show, or `undefined` to hide it
   * @param text The overlay's message
   */
  showOverlay(screen: keyof typeof OVERLAYS | undefined, text = ""): void {
    this.#overlay.hidden = screen === undefined;

    if (screen) {
      this.#overlayTitle.textContent = OVERLAYS[screen].title;
      this.#overlayText.textContent = text;
      this.#overlayButton.textContent = OVERLAYS[screen].action;
    }
  }
}
