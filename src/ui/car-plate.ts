import type { TNullable } from "@eoussama/core";

import { element, setHidden, setText } from "./dom";
import "./car-plate.css";



/**
 * The car the player is in, as the HUD shows it.
 */
export interface TCarView {
  readonly name: string;
  /** How much of its health is left, from 0 to 1, and whether that's little enough for it to burn */
  readonly share: number;
  readonly failing: boolean;
  /** Whether the player is at its wheel, rather than riding along */
  readonly drives: boolean;
}

/**
 * The plate of the car the player is in: its name, and how much more it takes. Nothing of it shows on foot.
 */
export class CarPlate {
  readonly root = element("div", "car plate--steel");
  readonly #name = element("div", "car__name");
  readonly #fill = element("div", "car__fill");
  /** How much was left of it as last shown */
  #share = "";

  /**
   * Builds the plate, hidden.
   */
  constructor() {
    const bar = element("div", "car__bar");

    bar.append(this.#fill);
    this.root.append(this.#name, bar);
    this.root.hidden = true;
  }

  /**
   * Shows the car, or nothing.
   *
   * @param car The car, or `null` on foot
   */
  show(car: TNullable<TCarView>): void {
    setHidden(this.root, !car);

    if (!car) {
      return;
    }

    const share = car.share.toFixed(3);

    setText(this.#name, car.name);
    this.root.classList.toggle("car--failing", car.failing);

    if (share !== this.#share) {
      this.#share = share;
      this.#fill.style.setProperty("--left", share);
    }
  }
}
