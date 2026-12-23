import { element } from "./dom";



/**
 * How long a hit marker shows, in seconds.
 */
const HIT_SECONDS = 0.14;

/**
 * How long a shot's kick takes to settle, in seconds, and how far it opens the crosshair.
 */
const KICK = { seconds: 0.09, opening: 5 } as const;

/**
 * The narrowest and widest the crosshair's gap gets, in pixels.
 */
const GAP = { least: 5, most: 64 } as const;

/**
 * The crosshair that stands in for the mouse pointer while playing: its gap shows how far shots
 * can stray at the pointer's distance, it opens with each shot, and it marks hits, red for kills.
 */
export class Crosshair {
  readonly #root: HTMLElement;
  #x = 0;
  #y = 0;
  #kick = 0;
  #hit = 0;
  #kill = false;
  #critical = false;
  #shown: boolean | null = null;
  #drawn = "";

  /**
   * Builds the crosshair and starts following the mouse.
   *
   * @param container The element it's drawn in
   */
  constructor(container: HTMLElement) {
    this.#root = element("div", "crosshair");

    for (const side of ["up", "right", "down", "left"]) {
      this.#root.append(element("span", `crosshair__tick crosshair__tick--${side}`));
    }

    for (const corner of ["a", "b", "c", "d"]) {
      this.#root.append(element("span", `crosshair__hit crosshair__hit--${corner}`));
    }

    this.#root.append(element("span", "crosshair__dot"));
    container.append(this.#root);
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") {
        this.#x = event.clientX;
        this.#y = event.clientY;
      }
    }, { passive: true });
  }

  /**
   * A shot went off: the crosshair kicks open.
   */
  shot(): void {
    this.#kick = KICK.seconds;
  }

  /**
   * A shot struck a zombie: a marker flashes, red if it killed.
   *
   * @param killed Whether it killed
   * @param critical Whether it was a critical hit, which marks bigger
   */
  hit(killed: boolean, critical: boolean): void {
    this.#hit = HIT_SECONDS;
    this.#kill = killed;
    this.#critical = critical;
  }

  /**
   * Moves the crosshair to the mouse and sizes it, or hides it and gives the pointer back.
   *
   * @param seconds The real time passed
   * @param visible Whether it shows, such as while playing with a mouse
   * @param spread How far shots stray at the pointer's distance, in pixels
   */
  update(seconds: number, visible: boolean, spread: number): void {
    this.#kick = Math.max(0, this.#kick - seconds);
    this.#hit = Math.max(0, this.#hit - seconds);

    if (this.#shown !== visible) {
      this.#shown = visible;
      this.#root.hidden = !visible;
      document.documentElement.classList.toggle("is-aiming", visible);
    }

    if (!visible) {
      return;
    }

    const gap = Math.min(GAP.most, Math.max(GAP.least, spread)) + KICK.opening * (this.#kick / KICK.seconds);
    const hit = this.#hit / HIT_SECONDS;
    const drawn = `${this.#x}|${this.#y}|${gap.toFixed(1)}|${hit.toFixed(2)}|${this.#kill}|${this.#critical}`;

    // The page is touched only when something changed.
    if (drawn === this.#drawn) {
      return;
    }

    this.#drawn = drawn;
    this.#root.style.transform = `translate(${this.#x}px, ${this.#y}px)`;
    this.#root.style.setProperty("--gap", `${gap.toFixed(1)}px`);
    this.#root.style.setProperty("--hit", hit.toFixed(2));
    this.#root.classList.toggle("crosshair--kill", this.#kill);
    this.#root.classList.toggle("crosshair--critical", this.#critical);
  }
}
