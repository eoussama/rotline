import type { Loadable } from "excalibur";

import { DefaultLoader } from "excalibur";

import { version } from "../../package.json";
import { DISPLAY_FAMILY } from "../art/plaque";
import { element } from "./dom";

import "./theme.css";
import "./menu.css";
import "./loading.css";



/**
 * How many buttons the title lists, whose rows the loading screen keeps, so its logo stands exactly
 * where the title's will.
 */
const TITLE_ROWS = 3;

/**
 * How the loading screen leaves, in milliseconds: it holds while the title's logo lands under it,
 * then fades. The longest it waits for the display font before showing its own logo anyway.
 */
const TIMING = { settle: 500, fade: 300, font: 1000 } as const;

/**
 * The loading screen: the title screen's own look, its logo over the dark veil, with the load
 * filling a plate where the title's buttons will be, so the title takes over without a change.
 */
export class LoadingScreen {
  readonly #root: HTMLElement;
  readonly #fill: HTMLElement;
  readonly #label: HTMLElement;

  /**
   * Shows the loading screen over a container.
   *
   * @param container The element it covers
   */
  constructor(container: HTMLElement) {
    this.#root = element("div", "overlay menu loading loading--waiting");
    this.#root.toggleAttribute("data-front", true);

    const panel = element("div", "overlay__panel menu__panel plate");
    const title = element("h1", "overlay__title menu__title stencil");
    const list = element("div", "menu__list");
    const bar = element("div", "menu__item menu__item--button plate--steel loading__bar");
    const build = element("p", "menu__version");

    this.#fill = element("div", "loading__fill");
    this.#label = element("span", "loading__label");
    title.textContent = "Rotline";
    build.textContent = `v${version}`;
    bar.append(this.#fill, this.#label);
    // The bar where the title's first button will be, and unseen rows for the rest.
    list.append(bar, ...Array.from({ length: TITLE_ROWS - 1 }, () => element("div", "menu__item menu__item--button plate--steel loading__spacer")));
    panel.append(title, element("div", "menu__tape tape"), list, build);
    this.#root.append(panel);
    container.append(this.#root);
    this.progress(0);

    // The logo waits for its font, so it never lands in a fallback face.
    void Promise.race([document.fonts.load(`16px "${DISPLAY_FAMILY}"`), new Promise(resolve => setTimeout(resolve, TIMING.font))])
      .catch(() => undefined)
      .finally(() => this.#root.classList.remove("loading--waiting"));
  }

  /**
   * Shows how far loading has got.
   *
   * @param share How much has loaded, from 0 to 1
   */
  progress(share: number): void {
    const percent = Math.round(Math.min(Math.max(share, 0), 1) * 100);

    this.#fill.style.width = `${percent}%`;
    this.#label.textContent = `Loading ${percent}%`;
  }

  /**
   * Leaves once the title is up under it: holds while the title's logo lands, then fades away.
   */
  leave(): void {
    this.progress(1);
    setTimeout(() => {
      this.#root.classList.add("loading--leaving");
      setTimeout(() => this.#root.remove(), TIMING.fade);
    }, TIMING.settle);
  }
}

/**
 * Loads the game's resources for the engine while the loading screen shows how far it's got. It
 * draws nothing on the canvas and goes on to the game as soon as everything is in: the title's
 * Play is the gesture browsers want before sound starts.
 */
export class ScreenLoader extends DefaultLoader {
  /**
   * Creates the loader.
   *
   * @param loadables What to load
   * @param screen The loading screen to update
   */
  constructor(loadables: Loadable<unknown>[], screen: LoadingScreen) {
    super({ loadables });
    this.on("loadresourceend", () => screen.progress(this.progress));
  }

  /**
   * Draws nothing: the loading screen is the page's.
   */
  override onDraw(): void {}

  /**
   * Goes straight on once everything is in, without the engine's pause.
   *
   * @returns Nothing to wait for
   */
  override async onAfterLoad(): Promise<void> {}
}
