import type { TNullable } from "@eoussama/core";
import type { TLevelPreference, TPreferences, TTogglePreference } from "../core/preferences";

import { isDefined } from "@eoussama/core";

import { adjustLevel, clampLevel, LEVEL_STEPS, toggle } from "../core/preferences";
import { button, element, setText } from "./dom";

import "./menu.css";



/**
 * The menu's screens.
 */
export type TMenuScreen = "title" | "paused" | "settings";

/**
 * What the menu asks the game to do.
 */
export interface TMenuActions {
  readonly play: () => void;
  readonly resume: () => void;
  /** Ends the run and goes back to the title screen */
  readonly quit: () => void;
  /** The preferences changed */
  readonly change: (preferences: TPreferences) => void;
  /** The highlight moved, or an item was used, for a sound */
  readonly moved: () => void;
  readonly used: () => void;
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
}

/**
 * A line in a menu: a button, a level from 0 to 1, or a toggle.
 */
type TItem
  = | { readonly kind: "button"; readonly label: string; readonly use: () => void }
    | { readonly kind: "level"; readonly label: string; readonly key: TLevelPreference }
    | { readonly kind: "toggle"; readonly label: string; readonly key: TTogglePreference };

/**
 * Keys whose native action inside the menu would repeat what the game's own menu controls do,
 * such as Enter clicking a focused button the game also confirms.
 */
const HANDLED_KEYS = new Set(["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

/**
 * Shows a level as a percentage.
 *
 * @param level The level, from 0 to 1
 * @returns The text, such as `60%` or `Off`
 */
function percent(level: number): string {
  return level === 0 ? "Off" : `${Math.round(level * 100)}%`;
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
 * The title, pause and settings screens, drawn in HTML over the game. Mouse and touch use them
 * directly; a keyboard or gamepad moves a highlight and uses or adjusts what it is on.
 */
export class Menu {
  readonly #actions: TMenuActions;
  readonly #root: HTMLElement;
  readonly #title: HTMLElement;
  readonly #tagline: HTMLElement;
  readonly #list: HTMLElement;
  #preferences: TPreferences;
  #screen: TNullable<TMenuScreen> = null;
  /** The screen settings go back to */
  #returnTo: TMenuScreen = "title";
  #items: readonly TItem[] = [];
  #rows: HTMLElement[] = [];
  #highlighted = 0;

  /**
   * Builds the menu inside a container, hidden.
   *
   * @param container The element the menu covers
   * @param preferences The player's preferences
   * @param actions What the menu asks the game to do
   */
  constructor(container: HTMLElement, preferences: TPreferences, actions: TMenuActions) {
    this.#actions = actions;
    this.#preferences = preferences;
    this.#root = element("div", "menu");
    this.#root.hidden = true;

    const panel = element("div", "menu__panel");

    this.#title = element("h1", "menu__title");
    this.#tagline = element("p", "menu__tagline");
    this.#list = element("div", "menu__list");
    panel.append(this.#title, this.#tagline, this.#list);
    this.#root.append(panel);
    container.append(this.#root);

    // One cursor: the highlight. Tabbing moves it, and keys act through the game's controls only.
    this.#root.addEventListener("keydown", (event) => {
      if (!HANDLED_KEYS.has(event.key)) {
        return;
      }

      event.preventDefault();

      // Space isn't a menu key in the game, which fires with it, so the menu takes it here.
      const item = this.#items[this.#highlighted];

      if (event.key === " " && isDefined(item)) {
        this.#use(item);
      }
    });
  }

  /**
   * The screen showing, or `null` when the menu is closed.
   *
   * @returns The screen
   */
  get screen(): TNullable<TMenuScreen> {
    return this.#screen;
  }

  /**
   * Shows a screen, or closes the menu.
   *
   * @param screen The screen, or `null`
   */
  show(screen: TNullable<TMenuScreen>): void {
    this.#screen = screen;
    this.#root.hidden = !isDefined(screen);
    this.#root.dataset.screen = screen ?? "";

    if (!isDefined(screen)) {
      return;
    }

    if (screen !== "settings") {
      this.#returnTo = screen;
    }

    const titles = { title: "Rotline", paused: "Paused", settings: "Settings" } as const;
    const taglines = { title: "Hold the line. The dead keep coming.", paused: "The horde waits for you.", settings: "" } as const;

    setText(this.#title, titles[screen]);
    setText(this.#tagline, taglines[screen]);
    this.#tagline.hidden = taglines[screen] === "";
    this.#items = this.#itemsOf(screen);
    this.#rows = this.#items.map((item, index) => this.#row(item, index));
    this.#list.replaceChildren(...this.#rows);
    this.#highlighted = 0;
    this.#refresh();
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

    if (controls.back) {
      this.#back();

      return;
    }

    if (controls.navigate !== 0) {
      this.#highlighted = (this.#highlighted + controls.navigate + this.#items.length) % this.#items.length;
      this.#actions.moved();
      this.#refresh();
    }

    const item = this.#items[this.#highlighted];

    if (item?.kind === "level" && controls.adjust !== 0) {
      this.#setPreferences(adjustLevel(this.#preferences, item.key, controls.adjust));
      this.#actions.moved();
    }

    if (isDefined(item) && controls.confirm) {
      this.#use(item);
    }
  }

  /**
   * Lists a screen's items.
   *
   * @param screen The screen
   * @returns Its items, top to bottom
   */
  #itemsOf(screen: TMenuScreen): readonly TItem[] {
    const settings: TItem = { kind: "button", label: "Settings", use: () => this.show("settings") };

    switch (screen) {
      case "title":
        return [{ kind: "button", label: "Play", use: this.#actions.play }, settings];

      case "paused":
        return [
          { kind: "button", label: "Resume", use: this.#actions.resume },
          settings,
          { kind: "button", label: "Quit to title", use: this.#actions.quit },
        ];

      case "settings":
        return [
          { kind: "level", label: "Music volume", key: "musicVolume" },
          { kind: "level", label: "Effects volume", key: "effectsVolume" },
          { kind: "level", label: "Touch aim assist", key: "aimAssist" },
          { kind: "toggle", label: "Screen shake", key: "screenShake" },
          { kind: "toggle", label: "Damage numbers", key: "damageNumbers" },
          { kind: "button", label: "Back", use: () => this.#back() },
        ];
    }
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
      : button(`menu__item menu__item--${item.kind}`, item.label, () => this.#use(item));

    if (item.kind === "toggle") {
      row.append(label(item.label), element("span", "menu__value"));
    }
    else if (item.kind === "button") {
      row.textContent = item.label;
    }

    for (const type of ["pointermove", "focusin"] as const) {
      row.addEventListener(type, () => {
        if (this.#highlighted !== index) {
          this.#highlighted = index;
          this.#refresh();
        }
      });
    }

    return row;
  }

  /**
   * Builds a level's row: its name, a slider and its value.
   *
   * @param name The name
   * @param key The preference it sets
   * @returns The row
   */
  #slider(name: string, key: TLevelPreference): HTMLElement {
    const row = element("label", "menu__item menu__item--level");
    const slider = element("input", "menu__slider");

    slider.type = "range";
    slider.min = "0";
    slider.max = String(LEVEL_STEPS);
    slider.step = "1";
    slider.addEventListener("input", () => {
      this.#setPreferences({ ...this.#preferences, [key]: clampLevel(Number(slider.value) / LEVEL_STEPS) });
    });
    // Drop focus once let go, so the arrow keys don't move it a second time.
    slider.addEventListener("change", () => slider.blur());
    row.append(label(name), slider, element("span", "menu__value"));

    return row;
  }

  /**
   * Uses an item: presses a button or flips a toggle. Levels are set by sliding.
   *
   * @param item The item
   */
  #use(item: TItem): void {
    this.#actions.used();

    if (item.kind === "button") {
      item.use();
    }
    else if (item.kind === "toggle") {
      this.#setPreferences(toggle(this.#preferences, item.key));
    }
  }

  /**
   * Leaves the screen: settings go back to where they were opened from, and the pause screen resumes.
   */
  #back(): void {
    if (this.#screen === "settings") {
      this.#actions.used();
      this.show(this.#returnTo);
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
   * Shows the highlight and every value.
   */
  #refresh(): void {
    const highlighted = this.#rows[this.#highlighted];
    const focusable = highlighted?.querySelector<HTMLElement>(".menu__slider") ?? highlighted;

    // Keyboard focus follows the highlight, once the player has tabbed into the menu.
    if (this.#root.contains(document.activeElement) && isDefined(focusable) && document.activeElement !== focusable) {
      focusable.focus();
    }

    this.#items.forEach((item, index) => {
      const row = this.#rows[index];

      if (!isDefined(row)) {
        return;
      }

      row.classList.toggle("menu__item--highlighted", index === this.#highlighted);

      const value = row.querySelector<HTMLElement>(".menu__value");

      if (item.kind === "level") {
        const level = this.#preferences[item.key];
        const slider = row.querySelector<HTMLInputElement>(".menu__slider");

        if (slider) {
          slider.value = String(Math.round(level * LEVEL_STEPS));
        }

        if (value) {
          setText(value, percent(level));
        }
      }
      else if (item.kind === "toggle") {
        const on = this.#preferences[item.key];

        row.setAttribute("aria-pressed", String(on));

        if (value) {
          setText(value, on ? "On" : "Off");
        }
      }
    });
  }
}
