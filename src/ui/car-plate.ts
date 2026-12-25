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
  /** How full its tank is, from 0 to 1, and whether that won't take it much farther */
  readonly fuel: number;
  readonly low: boolean;
  /** Whether the player is at its wheel, rather than riding along */
  readonly drives: boolean;
  /** Whether they've pulled up in a repair station's bay */
  readonly bayed: boolean;
}

/**
 * One of the plate's bars, which moves only once what it shows does.
 */
class Gauge {
  readonly root: HTMLElement;
  readonly #fill = element("div", "car__fill");
  /** What it last showed */
  #share = "";

  /**
   * Builds it, full.
   *
   * @param kind What tells it from the other, as a class
   */
  constructor(kind: string) {
    this.root = element("div", `car__bar ${kind}`);
    this.root.append(this.#fill);
  }

  /**
   * Fills it as far as it should be.
   *
   * @param share How far, from 0 to 1
   */
  show(share: number): void {
    const shown = share.toFixed(3);

    if (shown !== this.#share) {
      this.#share = shown;
      this.#fill.style.setProperty("--left", shown);
    }
  }
}

/**
 * The plate of the car the player is in: its name, how much more it takes, and how much gas it has left. Nothing of it
 * shows on foot.
 */
export class CarPlate {
  readonly root = element("div", "car plate--steel");
  readonly #name = element("div", "car__name");
  readonly #health = new Gauge("car__bar--health");
  readonly #fuel = new Gauge("car__bar--fuel");

  /**
   * Builds the plate, hidden.
   */
  constructor() {
    const tank = element("div", "car__tank");

    tank.append(element("span", "car__pump"), this.#fuel.root);
    this.root.append(this.#name, this.#health.root, tank);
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

    setText(this.#name, car.name);
    this.root.classList.toggle("car--failing", car.failing);
    this.root.classList.toggle("car--low", car.low);
    this.#health.show(car.share);
    // It drains all along, so it goes a hundredth at a time, or the bar would never stop being drawn anew. While
    // there's any left, some shows.
    this.#fuel.show(Math.ceil(car.fuel * 100) / 100);
  }
}
