import type { TNullable } from "@eoussama/core";
import type { TModeId } from "../content/modes";
import type { TSurvivorId } from "../content/survivors";
import type { TOutcome } from "../core/modes";
import type { TLevelPreference, TPreferences, TTogglePreference } from "../core/preferences";

import { isDefined } from "@eoussama/core";

import { version } from "../../package.json";
import { MODES } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { clock, points } from "../core/format";
import { adjustLevel, clampLevel, LEVEL_STEPS, toggle } from "../core/preferences";
import { TYPED_SEED_LENGTH } from "../core/seed";
import { PortraitUrls } from "../resources";
import { button, element, setText } from "./dom";

import "./theme.css";
import "./menu.css";



/**
 * The menu's screens.
 */
export type TMenuScreen = "title" | "seed" | "setup" | "paused" | "settings" | "over";

/**
 * What the player picks before a run: who they play, and how.
 */
export interface TRunChoice {
  readonly survivor: TSurvivorId;
  readonly mode: TModeId;
  /** How many play: one, or two side by side, the second on a gamepad */
  readonly players: number;
  /** Who the second player plays as */
  readonly partner: TSurvivorId;
}

/**
 * The most players who can play together.
 */
const MOST_PLAYERS = 2;

/**
 * What the menu asks the game to do.
 */
export interface TMenuActions {
  /** Plays a random town, as the survivor and in the mode picked */
  readonly play: (choice: TRunChoice) => void;
  /** Plays the town a seed grows, or a random one for blank text, as the survivor and in the mode picked */
  readonly playSeed: (text: string, choice: TRunChoice) => void;
  readonly resume: () => void;
  /** Starts a fresh run after dying */
  readonly retry: () => void;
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
 * How a run went, for the game-over screen.
 */
export interface TRunSummary {
  /** The round reached, or `null` in endless mode */
  readonly round: TNullable<number>;
  /** Every point earned, spent or not */
  readonly score: number;
  readonly kills: number;
  readonly bestCombo: number;
  readonly seconds: number;
  /** How the run ended */
  readonly outcome: TOutcome;
}

/**
 * A line in a menu: a button, a level from 0 to 1, or a toggle.
 */
type TItem
  = | { readonly kind: "button"; readonly label: string; readonly use: () => void }
    | { readonly kind: "level"; readonly label: string; readonly key: TLevelPreference }
    | { readonly kind: "toggle"; readonly label: string; readonly key: TTogglePreference }
    | { readonly kind: "seed" }
    | TChoiceItem;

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
}

/**
 * Every survivor and mode, in the order they're stepped through.
 */
const SURVIVOR_IDS = Object.keys(SURVIVORS) as readonly TSurvivorId[];
const MODE_IDS = Object.keys(MODES) as readonly TModeId[];

/**
 * What the game-over screen says for each way a run ends.
 */
const ENDINGS: Readonly<Record<TOutcome, { readonly title: string; readonly tagline: string }>> = {
  fell: { title: "You died", tagline: "The line broke." },
  timeUp: { title: "Time's up", tagline: "You held the line to the end." },
  held: { title: "You made it", tagline: "The line held." },
};

/**
 * Keys whose native action inside the menu would repeat what the game's own menu controls do,
 * such as Enter clicking a focused button the game also confirms.
 */
const HANDLED_KEYS = new Set(["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

const TITLES: Readonly<Record<TMenuScreen, string>> = { title: "Rotline", seed: "Rotline", setup: "Rotline", paused: "Paused", settings: "Settings", over: "You died" };

const TAGLINES: Readonly<Record<TMenuScreen, string>> = {
  title: "",
  seed: "",
  setup: "",
  paused: "",
  settings: "",
  over: "The line broke.",
};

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
 * Lists how a run went, as label and value pairs.
 *
 * @param summary The run
 * @returns The rows, top to bottom
 */
function summaryRows(summary: TRunSummary): readonly (readonly [string, string])[] {
  return [
    ...(isDefined(summary.round) ? [["Round", String(summary.round)] as const] : []),
    ["Score", points(summary.score)],
    ["Kills", points(summary.kills)],
    ["Best combo", `×${summary.bestCombo}`],
    ["Survived", clock(summary.seconds)],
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
  readonly #list: HTMLElement;
  /** The run's seed, under the pause and game-over screens, which copies it when pressed */
  readonly #seedLine: HTMLButtonElement;
  #seed = "";
  #preferences: TPreferences;
  #screen: TNullable<TMenuScreen> = null;
  /** The screen settings go back to */
  #returnTo: TMenuScreen = "title";
  #items: readonly TItem[] = [];
  #rows: HTMLElement[] = [];
  #highlighted = 0;
  /** Who the next run is played as, and how */
  #choice: TRunChoice = { survivor: "sam", mode: "survival", players: 1, partner: "lis" };
  /** The seed typed before picking, which the run then grows its town from, or `null` for a random town */
  #pendingSeed: TNullable<string> = null;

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
    this.#root = element("div", "overlay menu");
    this.#root.hidden = true;

    const panel = element("div", "overlay__panel menu__panel plate");

    this.#title = element("h1", "overlay__title menu__title stencil");
    this.#tagline = element("p", "menu__tagline");
    this.#summary = element("dl", "menu__summary");
    this.#list = element("div", "menu__list");
    this.#seedLine = button("menu__seed-line", "", () => this.#copySeed());
    const build = element("p", "menu__version");

    build.textContent = `v${version}`;
    panel.append(this.#title, element("div", "menu__tape tape"), this.#tagline, this.#summary, this.#list, this.#seedLine, build);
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
    this.#screen = screen;
    this.#root.hidden = !isDefined(screen);
    this.#root.dataset.screen = screen ?? "";

    if (!isDefined(screen)) {
      return;
    }

    if (screen !== "settings") {
      this.#returnTo = screen;
    }

    // The screens before a run keep the title's look, its logo over the dark veil, so moving
    // between them only changes what's listed.
    const front = screen === "title" || screen === "seed" || screen === "setup" || (screen === "settings" && this.#returnTo === "title");

    this.#root.toggleAttribute("data-front", front);
    setText(this.#title, front ? TITLES.title : TITLES[screen]);
    setText(this.#tagline, TAGLINES[screen]);
    this.#tagline.hidden = TAGLINES[screen] === "";
    this.#summary.hidden = screen !== "over";
    this.#seedLine.hidden = screen !== "paused" && screen !== "over";
    this.#showSeed();
    this.#items = this.#itemsOf(screen);
    this.#rows = this.#items.map((item, index) => this.#row(item, index));
    this.#list.replaceChildren(...this.#rows);
    this.#highlighted = 0;
    this.#refresh();

    // The seed screen is for typing: its field takes the keys straight away.
    this.#seedInput()?.focus();
  }

  /**
   * Shows a note under the title, such as why a run can't start yet.
   *
   * @param text The note
   */
  note(text: string): void {
    setText(this.#tagline, text);
    this.#tagline.hidden = false;
  }

  /**
   * Shows the game-over screen with how the run went.
   *
   * @param summary The run
   */
  showSummary(summary: TRunSummary): void {
    const ending = ENDINGS[summary.outcome];

    this.#summary.replaceChildren(...summaryRows(summary).flatMap(([name, value]) => {
      const term = element("dt", "menu__summary-name");
      const detail = element("dd", `menu__summary-value stencil${name === "Score" ? " menu__summary-value--score" : ""}`);

      term.textContent = name;
      detail.textContent = value;

      return [term, detail];
    }));
    this.show("over");
    setText(this.#title, ending.title);
    setText(this.#tagline, ending.tagline);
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

    if (controls.back) {
      this.#back();

      return;
    }

    if (controls.navigate !== 0) {
      this.#move(controls.navigate);
    }

    const item = this.#items[this.#highlighted];

    if (item?.kind === "level" && controls.adjust !== 0) {
      this.#setPreferences(adjustLevel(this.#preferences, item.key, controls.adjust));
      this.#actions.moved();
    }

    if (item?.kind === "choice" && controls.adjust !== 0) {
      this.#step(item, controls.adjust);
      this.#actions.moved();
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
    this.#highlighted = (this.#highlighted + step + this.#items.length) % this.#items.length;
    this.#actions.moved();
    this.#refresh();

    const field = this.#seedInput();

    if (this.#items[this.#highlighted]?.kind === "seed") {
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
    const settings: TItem = { kind: "button", label: "Settings", use: () => this.show("settings") };

    switch (screen) {
      case "title":
        return [
          { kind: "button", label: "Play", use: () => this.#setUp(null) },
          { kind: "button", label: "Load seed", use: () => this.show("seed") },
          settings,
        ];

      case "setup":
        return [
          {
            kind: "choice",
            label: "Survivor",
            count: SURVIVOR_IDS.length,
            picked: () => SURVIVOR_IDS.indexOf(this.#choice.survivor),
            pick: index => (this.#choice = { ...this.#choice, survivor: SURVIVOR_IDS[index] ?? "sam" }),
            name: index => SURVIVORS[SURVIVOR_IDS[index] ?? "sam"].name,
            describe: index => SURVIVORS[SURVIVOR_IDS[index] ?? "sam"].benefit,
            picture: index => PortraitUrls[SURVIVOR_IDS[index] ?? "sam"],
          },
          {
            kind: "choice",
            label: "Players",
            count: MOST_PLAYERS,
            picked: () => this.#choice.players - 1,
            pick: index => (this.#choice = { ...this.#choice, players: index + 1 }),
            name: index => (index === 0 ? "Alone" : "Together"),
            describe: index => (index === 0 ? "Hold the line by yourself" : "A second player joins on a gamepad, sharing the points"),
          },
          {
            kind: "choice",
            label: "Player 2",
            count: SURVIVOR_IDS.length,
            picked: () => SURVIVOR_IDS.indexOf(this.#choice.partner),
            pick: index => (this.#choice = { ...this.#choice, partner: SURVIVOR_IDS[index] ?? "lis" }),
            name: index => SURVIVORS[SURVIVOR_IDS[index] ?? "lis"].name,
            describe: index => SURVIVORS[SURVIVOR_IDS[index] ?? "lis"].benefit,
            picture: index => PortraitUrls[SURVIVOR_IDS[index] ?? "lis"],
          },
          {
            kind: "choice",
            label: "Mode",
            count: MODE_IDS.length,
            picked: () => MODE_IDS.indexOf(this.#choice.mode),
            pick: index => (this.#choice = { ...this.#choice, mode: MODE_IDS[index] ?? "survival" }),
            name: index => MODES[MODE_IDS[index] ?? "survival"].name,
            describe: index => MODES[MODE_IDS[index] ?? "survival"].description,
          },
          { kind: "button", label: "Start", use: () => this.#start() },
          { kind: "button", label: "Return", use: () => this.#back() },
        ];

      case "seed":
        return [
          { kind: "seed" },
          { kind: "button", label: "Play", use: () => this.#setUp(this.#seedInput()?.value ?? "") },
          { kind: "button", label: "Return", use: () => this.#back() },
        ];

      case "paused":
        return [
          { kind: "button", label: "Resume", use: this.#actions.resume },
          settings,
          { kind: "button", label: "Quit to title", use: this.#actions.quit },
        ];

      case "over":
        return [
          { kind: "button", label: "Try again", use: this.#actions.retry },
          { kind: "button", label: "Quit to title", use: this.#actions.quit },
        ];

      case "settings":
        return [
          { kind: "level", label: "Ambiance volume", key: "musicVolume" },
          { kind: "level", label: "Effects volume", key: "effectsVolume" },
          { kind: "level", label: "Touch aim assist", key: "aimAssist" },
          { kind: "toggle", label: "Screen shake", key: "screenShake" },
          { kind: "toggle", label: "Damage numbers", key: "damageNumbers" },
          { kind: "toggle", label: "High effects", key: "highEffects" },
          { kind: "toggle", label: "Show FPS", key: "showFps" },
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
      : item.kind === "seed"
        ? this.#seedField()
        : button(`menu__item menu__item--${item.kind} plate--steel`, item.label, () => this.#use(item));

    if (item.kind === "choice") {
      const picture = element("img", "menu__picture");

      picture.alt = "";
      picture.draggable = false;
      picture.hidden = !isDefined(item.picture);
      row.append(picture, label(item.label), element("span", "menu__value"), element("span", "menu__detail"));
    }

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
   * Builds the seed's row: an empty field for the seed a town grows from. The field keeps its key
   * presses from the game, so keys such as Backspace, P or S type rather than go back or move;
   * Enter plays the seed, Escape goes back, and the arrows move the highlight. Releases still reach
   * the game, so a key held as the field takes the keys isn't left held.
   *
   * @returns The row
   */
  #seedField(): HTMLElement {
    const row = element("label", "menu__item menu__item--seed plate--steel");
    const field = element("input", "menu__seed-input");

    field.type = "text";
    field.placeholder = "Type a seed";
    field.ariaLabel = "Seed";
    field.maxLength = TYPED_SEED_LENGTH;
    field.spellcheck = false;
    field.autocomplete = "off";
    field.addEventListener("keydown", (event) => {
      event.stopPropagation();

      if (event.key === "Enter") {
        this.#setUp(field.value);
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
   * Gets the seed screen's field, while it's shown.
   *
   * @returns The field, or `null`
   */
  #seedInput(): HTMLInputElement | null {
    return this.#list.querySelector<HTMLInputElement>(".menu__seed-input");
  }

  /**
   * Goes on to pick who to play as, and how, before a run.
   *
   * @param seed The seed typed, or `null` for a random town
   */
  #setUp(seed: TNullable<string>): void {
    this.#actions.used();
    this.#pendingSeed = seed;
    this.show("setup");
  }

  /**
   * Starts the run as picked: in the seed's town, if one was typed.
   */
  #start(): void {
    if (isDefined(this.#pendingSeed)) {
      this.#actions.playSeed(this.#pendingSeed, this.#choice);
    }
    else {
      this.#actions.play(this.#choice);
    }
  }

  /**
   * Steps a choice to the next or previous option, round and round.
   *
   * @param item The choice
   * @param step Back (-1) or on (1)
   */
  #step(item: TChoiceItem, step: number): void {
    item.pick((item.picked() + step + item.count) % item.count);
    this.#refresh();
  }

  /**
   * Shows the run's seed, ready to copy.
   */
  #showSeed(): void {
    setText(this.#seedLine, `Seed ${this.#seed}`);
    this.#seedLine.title = "Copy the seed";
  }

  /**
   * Copies the run's seed, so the town can be shared and played again.
   */
  #copySeed(): void {
    this.#actions.used();
    void navigator.clipboard?.writeText(this.#seed).then(() => {
      setText(this.#seedLine, `Seed ${this.#seed} copied`);
    }, () => {});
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
    else if (item.kind === "seed") {
      // A keyboard or gamepad lands in the field, to type a seed.
      this.#seedInput()?.focus();
    }
    else if (item.kind === "choice") {
      this.#step(item, 1);
    }
  }

  /**
   * Leaves the screen: settings go back to where they were opened from, the seed screen to the
   * title, and the pause screen resumes.
   */
  #back(): void {
    if (this.#screen === "seed") {
      this.#actions.used();
      this.show("title");
    }
    else if (this.#screen === "setup") {
      this.#actions.used();
      this.show(isDefined(this.#pendingSeed) ? "seed" : "title");
    }
    else if (this.#screen === "settings") {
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
          slider.style.setProperty("--level", `${level * 100}%`);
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
      else if (item.kind === "choice") {
        const index = item.picked();
        const detail = row.querySelector<HTMLElement>(".menu__detail");
        const picture = row.querySelector<HTMLImageElement>(".menu__picture");

        if (value) {
          setText(value, `‹ ${item.name(index)} ›`);
        }

        if (detail) {
          setText(detail, item.describe(index));
        }

        if (picture && item.picture && picture.getAttribute("src") !== item.picture(index)) {
          picture.src = item.picture(index);
        }

        row.setAttribute("aria-label", `${item.label}: ${item.name(index)}. ${item.describe(index)}`);
      }
    });
  }
}
