import type { TNullable } from "@eoussama/core";
import type { TMenuControls } from "./menu";

import { isDefined } from "@eoussama/core";

import { button, chip, element, setText } from "./dom";

import "./dev-panel.css";



/**
 * One of several things to pick from.
 */
export interface TDevChoice {
  readonly id: string;
  readonly name: string;
}

/**
 * One of several things that are each on or off, with what else there is to say of it, such as its rank.
 */
export interface TDevChip extends TDevChoice {
  readonly on: boolean;
  readonly aside?: string;
}

/**
 * What every line has: its name, what there is to know about it, and whether it only does something in the
 * middle of a run.
 */
interface TDevLine {
  readonly label: string;
  readonly note?: string;
  readonly live?: boolean;
}

/**
 * A line of the panel.
 */
export type TDevItem = TDevLine & (
  | { readonly kind: "toggle"; readonly on: () => boolean; readonly set: (on: boolean) => void }
  | { readonly kind: "number"; readonly value: () => number; readonly set: (value: number) => void; readonly least: number; readonly most: number; readonly step: number }
  | { readonly kind: "pick"; readonly choices: readonly TDevChoice[]; readonly picked: () => string; readonly pick: (id: string) => void }
  | { readonly kind: "chips"; readonly chips: () => readonly TDevChip[]; readonly press: (id: string) => void }
  | { readonly kind: "text"; readonly hint: string; readonly action: string; readonly use: (text: string) => void }
  | { readonly kind: "buttons"; readonly buttons: readonly { readonly name: string; readonly use: () => void }[] }
);

/**
 * A tab of the panel, with its lines.
 */
export interface TDevTab {
  readonly name: string;
  readonly items: readonly TDevItem[];
}

/**
 * What the panel needs of the game.
 */
export interface TDevPanelNeeds {
  readonly tabs: readonly TDevTab[];
  /** Whether there's a run under way, which some lines are only for */
  readonly live: () => boolean;
  /** Opens the panel, or closes it, as the player asks */
  readonly toggle: () => void;
  /** Something was moved onto, or used, for a sound */
  readonly moved: () => void;
  readonly used: () => void;
}

/**
 * What a line shows, put on the page, and how to bring it up to date.
 */
interface TShown {
  readonly row: HTMLElement;
  readonly refresh: () => void;
}

/**
 * The key that opens and closes the panel: the one left of 1, whatever it types.
 */
const PANEL_KEY = "Backquote";

/**
 * What a gamepad or the arrow keys can land on.
 */
const CONTROLS = "button:enabled, select:enabled";

/**
 * Rounds away what's left over from adding up decimals.
 *
 * @param value The value
 * @returns It, to two places
 */
function tidy(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Dev mode's dialog, only ever on the page with `?dev` in its address, and so in English alone: tabs of
 * things to turn on, set, pick and do. A small button on the screen and the key left of 1 open it over
 * anything, and it can be used with a mouse, touch, a keyboard or a gamepad.
 */
export class DevPanel {
  readonly #needs: TDevPanelNeeds;
  readonly #root = element("div", "overlay menu dev");
  readonly #tabs = element("div", "dev__tabs");
  readonly #list = element("div", "dev__list");
  readonly #close: HTMLButtonElement;
  /** The tab open, by its place */
  #tab = 0;
  #shown: readonly TShown[] = [];
  /** The line the keys or a gamepad were on last, and which of its controls */
  #at = { line: 0, control: 0 };

  /**
   * Builds the panel inside a container, closed, with the button that opens it.
   *
   * @param container The element the panel covers
   * @param needs What it needs of the game
   */
  constructor(container: HTMLElement, needs: TDevPanelNeeds) {
    this.#needs = needs;
    this.#close = button("menu__item menu__item--button plate--steel", "Close", () => needs.toggle());
    this.#close.textContent = "Close";

    const panel = element("div", "overlay__panel dev__panel plate");
    const opener = button("dev-open plate--steel stencil", "Dev mode", () => needs.toggle());

    opener.textContent = "Dev";
    this.#root.hidden = true;
    this.#root.lang = "en";
    this.#root.dir = "ltr";
    this.#tabs.append(...needs.tabs.map(({ name }, index) => {
      const tab = button("menu__item menu__item--tab plate--steel", name, () => this.#open(index));

      tab.append(chip("menu__text", name));

      return tab;
    }));
    panel.append(chip("dev__title stencil", "Dev mode"), chip("dev__note", "What you change is on at once, and in every run until you change it back. Nothing you earn, reach or buy is saved."), this.#tabs, this.#list, this.#close);
    this.#root.append(panel);
    container.append(opener, this.#root);
    this.#open(0);

    this.#root.addEventListener("focusin", ({ target }) => this.#track(target));
    this.#root.addEventListener("keydown", event => this.#typed(event));
    // Before the game hears of it, wherever the keys are.
    window.addEventListener("keydown", (event) => {
      if (event.code === PANEL_KEY && !event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        needs.toggle();
      }
    }, { capture: true });
  }

  /**
   * Whether the panel is open.
   *
   * @returns Whether it is
   */
  get open(): boolean {
    return !this.#root.hidden;
  }

  /**
   * Opens or closes the panel.
   *
   * @param open Whether it's to be open
   */
  set open(open: boolean) {
    this.#root.hidden = !open;

    if (open) {
      this.refresh();
    }
  }

  /**
   * Brings every line up to date with the game.
   */
  refresh(): void {
    this.#shown.forEach(({ refresh }) => refresh());
  }

  /**
   * Follows this frame's keyboard or gamepad presses.
   *
   * @param controls The presses
   */
  control(controls: TMenuControls): void {
    const { navigate, adjust, confirm, back } = controls;

    if (back) {
      this.#needs.toggle();

      return;
    }

    if (navigate === 0 && adjust === 0 && !confirm) {
      return;
    }

    const { line, control } = this.#at;
    const active = document.activeElement;

    // The first press shows where they are.
    if (!(active instanceof HTMLElement) || !active.matches(CONTROLS) || !this.#root.contains(active)) {
      this.#focus(line, control);
    }
    else if (navigate !== 0) {
      this.#focus(line + navigate, 0);
      this.#needs.moved();
    }
    else if (active instanceof HTMLSelectElement) {
      active.selectedIndex = (active.selectedIndex + (adjust === 0 ? 1 : adjust) + active.options.length) % active.options.length;
      active.dispatchEvent(new Event("change"));
    }
    else if (adjust !== 0) {
      this.#focus(line, control + adjust);
      this.#needs.moved();
    }
    else {
      active.click();
      // Pressing a button lets go of it, but the keys are still there.
      this.#focus(line, control);
    }
  }

  /**
   * Lists what the keys or a gamepad can land on: the tabs, then what each line has, then the way out.
   *
   * @returns The controls, by line
   */
  #lines(): readonly (readonly HTMLElement[])[] {
    return [this.#tabs, ...this.#shown.map(({ row }) => row), this.#close]
      .map(row => (row.matches(CONTROLS) ? [row] : [...row.querySelectorAll<HTMLElement>(CONTROLS)]))
      .filter(controls => controls.length > 0);
  }

  /**
   * Moves the keys onto a control.
   *
   * @param line The line it's on, past the last coming round to the first
   * @param control Which of the line's it is, as near as the line has
   */
  #focus(line: number, control: number): void {
    const lines = this.#lines();
    const controls = lines[(line + lines.length) % lines.length] ?? [];
    const found = controls[Math.min(Math.max(control, 0), controls.length - 1)];

    found?.focus();
    found?.scrollIntoView({ block: "nearest" });
  }

  /**
   * Remembers where the keys are, however they got there.
   *
   * @param target What they're on
   */
  #track(target: TNullable<EventTarget>): void {
    this.#lines().forEach((controls, line) => {
      const control = controls.findIndex(found => found === target);

      if (control >= 0) {
        this.#at = { line, control };
      }
    });
  }

  /**
   * Keeps what's typed into a field from the game, and what the game acts on itself from the browser.
   *
   * @param event The key
   */
  #typed(event: KeyboardEvent): void {
    const { target, key } = event;

    if (target instanceof HTMLInputElement) {
      event.stopPropagation();

      if (key === "Escape") {
        this.#needs.toggle();
      }
    }
    else if (target instanceof HTMLSelectElement && key === " ") {
      // It opens the list to pick from, which has the keys to itself until it closes.
      event.stopPropagation();
    }
    else if (key === "Enter" || key.startsWith("Arrow") || (key.length === 1 && !event.ctrlKey && !event.metaKey)) {
      // Letters too: some move as the arrows do, and a list would jump to what starts with them.
      event.preventDefault();
    }
  }

  /**
   * Opens a tab.
   *
   * @param index Its place
   */
  #open(index: number): void {
    const items = this.#needs.tabs[index]?.items ?? [];

    this.#tab = index;
    this.#shown = items.map(item => this.#show(item));
    this.#list.replaceChildren(...this.#shown.map(({ row }) => row));
    this.#list.scrollTop = 0;
    [...this.#tabs.children].forEach((tab, place) => {
      tab.classList.toggle("menu__item--open", place === this.#tab);
      tab.setAttribute("aria-pressed", String(place === this.#tab));
    });
    this.refresh();
  }

  /**
   * Does something a line asks for, then brings the others up to date with it.
   *
   * @param act What it does
   */
  #do(act: () => void): void {
    act();
    this.#needs.used();
    this.refresh();
  }

  /**
   * Puts a line on the page.
   *
   * @param item The line
   * @returns It, and how to bring it up to date
   */
  #show(item: TDevItem): TShown {
    const { row, refresh } = this.#control(item);

    return {
      row,
      refresh: () => {
        refresh();

        const idle = item.live === true && !this.#needs.live();

        row.toggleAttribute("data-idle", idle);

        for (const control of [row, ...row.querySelectorAll("button, input, select")]) {
          control.toggleAttribute("disabled", idle);
        }
      },
    };
  }

  /**
   * Builds what a line is used with.
   *
   * @param item The line
   * @returns It, and how to bring its value up to date
   */
  #control(item: TDevItem): TShown {
    const label = element("span", "dev__label");

    label.append(chip("dev__name", item.label), ...(isDefined(item.note) ? [chip("dev__hint", item.note)] : []));

    if (item.kind === "toggle") {
      const row = button("menu__item menu__item--toggle dev__line plate--steel", item.label, () => this.#do(() => item.set(!item.on())));
      const value = element("span", "menu__value");

      row.append(label, value);

      return {
        row,
        refresh: () => {
          row.setAttribute("aria-pressed", String(item.on()));
          setText(value, item.on() ? "On" : "Off");
        },
      };
    }

    const row = element("div", `dev__line dev__line--${item.kind} plate--steel`);

    row.append(label);

    switch (item.kind) {
      case "number": {
        const field = element("input", "dev__field dev__field--number");
        const set = (value: number): void => this.#do(() => item.set(tidy(Math.min(Math.max(value, item.least), item.most))));
        const step = (sign: number): HTMLButtonElement => {
          const created = button("dev__step", `${item.label}: ${sign > 0 ? "more" : "less"}`, () => set(item.value() + sign * item.step));

          created.textContent = sign > 0 ? "+" : "−";

          return created;
        };

        field.type = "number";
        field.min = String(item.least);
        field.max = String(item.most);
        field.step = "any";
        field.ariaLabel = item.label;
        field.addEventListener("change", () => {
          const typed = field.valueAsNumber;

          // Left empty, it stays as it was.
          set(Number.isNaN(typed) ? item.value() : typed);
        });
        row.append(step(-1), field, step(1));

        return { row, refresh: () => (field.value = String(tidy(item.value()))) };
      }

      case "pick": {
        const field = element("select", "dev__field");

        field.ariaLabel = item.label;
        field.append(...item.choices.map(({ id, name }) => new Option(name, id)));
        field.addEventListener("change", () => this.#do(() => item.pick(field.value)));
        row.append(field);

        return { row, refresh: () => (field.value = item.picked()) };
      }

      case "chips": {
        const chips = element("div", "dev__chips");
        let ids = "";

        row.append(chips);

        return {
          row,
          refresh: () => {
            const shown = item.chips();
            const now = shown.map(({ id }) => id).join();

            // The same ones are only brought up to date, so the keys stay where they are.
            if (now !== ids) {
              ids = now;
              chips.replaceChildren(...shown.map(({ id, name }) => {
                const created = button("dev__chip", name, () => this.#do(() => item.press(id)));

                created.append(chip("", name), chip("dev__aside", ""));

                return created;
              }));
            }

            shown.forEach(({ on, aside = "" }, index) => {
              const created = chips.children[index];
              const said = created?.querySelector<HTMLElement>(".dev__aside");

              created?.setAttribute("aria-pressed", String(on));

              if (said) {
                setText(said, aside);
              }
            });
          },
        };
      }

      case "text": {
        const field = element("input", "dev__field");
        const use = (): void => this.#do(() => item.use(field.value));
        const go = button("dev__chip", item.action, use);

        go.textContent = item.action;
        field.type = "text";
        field.placeholder = item.hint;
        field.ariaLabel = item.label;
        field.spellcheck = false;
        field.autocomplete = "off";
        field.addEventListener("keydown", ({ key }) => {
          if (key === "Enter") {
            use();
          }
        });
        row.append(field, go);

        return { row, refresh: () => {} };
      }

      case "buttons": {
        const chips = element("div", "dev__chips");

        chips.append(...item.buttons.map(({ name, use }) => {
          const created = button("dev__chip", name, () => this.#do(use));

          created.textContent = name;

          return created;
        }));
        row.append(chips);

        return { row, refresh: () => {} };
      }
    }
  }
}
