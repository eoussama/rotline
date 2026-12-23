import type { Loadable } from "excalibur";
import type { Atlas } from "../art/atlas";

import { DefaultLoader } from "excalibur";

import { version } from "../../package.json";
import { DISPLAY_FAMILY } from "../art/plaque";
import { percent } from "../core/format";
import { t } from "../core/words";
import { element } from "./dom";
import { TITLE_BUTTONS } from "./title";

import "./theme.css";
import "./menu.css";
import "./loading.css";



/**
 * The share of the bar the map art fills, image by image. It's hundreds of small images loaded as
 * one, so counted as one it would hold the bar near full while most of the wait is still to come.
 */
const ART_SHARE = 0.4;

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
    // Laid out as the title is, for the logo to stand where it will.
    this.#root.dataset.screen = "title";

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
    list.append(bar, ...Array.from({ length: TITLE_BUTTONS.length - 1 }, () => element("div", "menu__item menu__item--button plate--steel loading__spacer")));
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
    const done = Math.min(Math.max(share, 0), 1);

    this.#fill.style.width = `${Math.round(done * 100)}%`;
    this.#label.textContent = t("Loading {share}", { share: percent(done) });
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
 * Loads the game's resources for the engine while the loading screen shows how far it's got: the
 * map art image by image, as its own share of the bar, and everything else by count. It draws
 * nothing on the canvas and goes on to the game as soon as everything is in: the title's Play is
 * the gesture browsers want before sound starts.
 */
export class ScreenLoader extends DefaultLoader {
  readonly #art: Atlas;

  /**
   * Creates the loader.
   *
   * @param loadables What to load, the map art among them
   * @param art The map art
   * @param screen The loading screen to update
   */
  constructor(loadables: Loadable<unknown>[], art: Atlas, screen: LoadingScreen) {
    super({ loadables });
    this.#art = art;

    const update = (): void => screen.progress(this.#share());

    this.on("loadresourceend", update);
    art.onProgress = update;
  }

  /**
   * Gets how far loading has got: the map art's images as their own share, everything else by
   * count.
   *
   * @returns The share, from 0 to 1
   */
  #share(): number {
    const others = this.resources.filter(resource => resource !== this.#art);
    const done = others.filter(resource => resource.isLoaded).length;

    return (1 - ART_SHARE) * (done / Math.max(others.length, 1)) + ART_SHARE * this.#art.progress;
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
