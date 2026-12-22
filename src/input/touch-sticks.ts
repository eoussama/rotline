import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";
import { isDefined } from "@eoussama/core";

import { length, ZERO } from "../core/vec";
import { dragToStick } from "./stick";



/**
 * How far, in CSS pixels, a thumb drags for full tilt.
 */
const RADIUS = 56;

/**
 * One floating virtual stick: it appears where the thumb lands and follows the drag.
 */
class Stick {
  readonly #base: HTMLElement;
  readonly #knob: HTMLElement;
  #pointer: TNullable<number> = null;
  #origin: TVec = ZERO;
  value: TVec = ZERO;

  /**
   * Creates a stick's elements inside a layer.
   *
   * @param layer The element the stick is drawn in
   * @param name A modifier for styling, such as `move` or `aim`
   */
  constructor(layer: HTMLElement, name: string) {
    this.#base = document.createElement("div");
    this.#base.className = `stick stick--${name}`;
    this.#knob = document.createElement("div");
    this.#knob.className = "stick__knob";
    this.#base.append(this.#knob);
    layer.append(this.#base);
  }

  /**
   * Whether a touch is driving the stick.
   *
   * @returns Whether it is held
   */
  get held(): boolean {
    return isDefined(this.#pointer);
  }

  /**
   * Starts the stick under a touch.
   *
   * @param pointer The touch's pointer id
   * @param position Where the touch landed, in CSS pixels
   */
  start(pointer: number, position: TVec): void {
    this.#pointer = pointer;
    this.#origin = position;
    this.value = ZERO;
    this.#base.style.left = `${position.x}px`;
    this.#base.style.top = `${position.y}px`;
    this.#base.classList.add("stick--held");
    this.#render();
  }

  /**
   * Follows a touch, if it is the one driving the stick.
   *
   * @param pointer The touch's pointer id
   * @param position Where the touch is, in CSS pixels
   */
  drag(pointer: number, position: TVec): void {
    if (pointer !== this.#pointer) {
      return;
    }

    this.value = dragToStick(this.#origin, position, RADIUS);
    this.#render();
  }

  /**
   * Releases the stick, if the touch is the one driving it.
   *
   * @param pointer The touch's pointer id
   */
  end(pointer: number): void {
    if (pointer === this.#pointer) {
      this.release();
    }
  }

  /**
   * Lets go of the stick, whatever touch is driving it, until another lands.
   */
  release(): void {
    this.#pointer = null;
    this.value = ZERO;
    this.#base.classList.remove("stick--held");
  }

  /**
   * Moves the knob to the stick's value.
   */
  #render(): void {
    this.#knob.style.transform = `translate(${this.value.x * RADIUS}px, ${this.value.y * RADIUS}px)`;
  }
}

/**
 * Two floating virtual sticks for touch screens: the left half of the screen moves,
 * the right half aims and shoots.
 */
export class TouchSticks {
  readonly #move: Stick;
  readonly #aim: Stick;
  readonly #listeners: (() => void)[] = [];

  /**
   * Creates the sticks and starts listening for touches.
   *
   * @param surface The element touched, normally the game canvas
   * @param layer A full-screen element that draws the sticks and ignores pointers
   */
  constructor(surface: HTMLElement, layer: HTMLElement) {
    this.#move = new Stick(layer, "move");
    this.#aim = new Stick(layer, "aim");

    surface.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") {
        return;
      }

      event.preventDefault();
      surface.setPointerCapture(event.pointerId);

      const position = { x: event.clientX, y: event.clientY };
      const stick = position.x < window.innerWidth / 2 ? this.#move : this.#aim;

      if (!stick.held) {
        stick.start(event.pointerId, position);
      }

      for (const listener of this.#listeners) {
        listener();
      }
    });

    surface.addEventListener("pointermove", (event) => {
      const position = { x: event.clientX, y: event.clientY };

      this.#move.drag(event.pointerId, position);
      this.#aim.drag(event.pointerId, position);
    });

    for (const type of ["pointerup", "pointercancel"] as const) {
      surface.addEventListener(type, (event) => {
        this.#move.end(event.pointerId);
        this.#aim.end(event.pointerId);
      });
    }

    // Turning the device moves the page under a thumb still down, so where it landed means nothing now.
    window.matchMedia("(orientation: portrait)").addEventListener("change", () => {
      this.#move.release();
      this.#aim.release();
    });
  }

  /**
   * The movement stick, at most length 1.
   *
   * @returns The movement
   */
  get move(): TVec {
    return this.#move.value;
  }

  /**
   * The aim stick, at most length 1. Zero when not held.
   *
   * @returns The aim
   */
  get aim(): TVec {
    return this.#aim.value;
  }

  /**
   * Whether the aim stick is pushed far enough to shoot.
   *
   * @returns Whether to fire
   */
  get firing(): boolean {
    return length(this.#aim.value) > 0.35;
  }

  /**
   * Calls a function whenever a touch starts, to switch the active device.
   *
   * @param listener The function
   */
  onTouch(listener: () => void): void {
    this.#listeners.push(listener);
  }
}
