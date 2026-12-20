import type { TNullable } from "@eoussama/core";
import type { Engine } from "excalibur";
import type { TVec } from "../core/vec";
import type { TInputSource } from "./sources";
import type { TouchSticks } from "./touch-sticks";

import { Keys } from "excalibur";

import { length, normalize, ZERO } from "../core/vec";
import { SETTINGS } from "../settings";
import { assistAim } from "./aim-assist";
import { readPad } from "./pad";
import { moveFromKeys } from "./stick";



/**
 * The kind of device the player used last, which decides the controls shown on screen.
 */
export type TDevice = "keyboard" | "gamepad" | "touch";

/**
 * A button press, as opposed to the held fire trigger. `confirm` picks the highlighted menu item or
 * upgrade, and `back` leaves a menu screen; `interact` uses the station in reach.
 */
export type TAction = "pause" | "confirm" | "back" | "reload" | "swap" | "melee" | "interact" | "dash" | "grenade" | "plant" | "nextRound";

/**
 * Everything the player asks for in one frame, whatever the device.
 */
export interface TFrameInput {
  /** Movement, at most length 1 */
  readonly move: TVec;
  /** Aim direction as a unit vector, or zero to face the way the player moves */
  readonly aim: TVec;
  /** The exact point aimed at, when there is one, such as under the mouse */
  readonly target: TNullable<TVec>;
  readonly fire: boolean;
  /** Whether the melee button is held, which keeps swinging like a held trigger keeps firing */
  readonly meleeHeld: boolean;
  /** Whether use (interact) is held, for things used by holding, such as rebuilding a window */
  readonly using: boolean;
  /** The buttons pressed this frame */
  readonly pressed: ReadonlySet<TAction>;
  /** An upgrade picked by its number key this frame, counted from 0, or `null` */
  readonly pick: TNullable<number>;
  /** Moves a menu's highlight up (-1) or down (1), or 0 */
  readonly navigate: number;
  /** Moves left (-1) or right (1) in a menu or the upgrade picker, or 0 */
  readonly adjust: number;
  /** A debug change to the zombie target, from the + and - keys */
  readonly zombieStep: number;
  /** How far the wheel was scrolled with Ctrl held since the last frame, in pixels, toward zooming in */
  readonly zoom: number;
  readonly device: TDevice;
}

/**
 * How much the + and - debug keys change the zombie target.
 */
const ZOMBIE_STEP = 25;

/**
 * The number keys that pick an upgrade, in order.
 */
const PICK_KEYS = [Keys.Digit1, Keys.Digit2, Keys.Digit3] as const;

/**
 * The bits of `PointerEvent.buttons` for the left and right mouse buttons.
 */
const LEFT_BUTTON = 1;
const RIGHT_BUTTON = 2;

/**
 * How many pixels one line of wheel scrolling counts as, for wheels that scroll by lines.
 */
const WHEEL_LINE_PIXELS = 16;

/**
 * Milliseconds the mouse wheel is ignored after it swaps guns, since one flick of a trackpad or
 * smooth-scrolling wheel sends many events.
 */
const WHEEL_COOLDOWN_MS = 250;

/**
 * Gets the first index whose test passes.
 *
 * @param tests The tests, in order
 * @returns The index, or `null`
 */
function firstPassing(tests: readonly boolean[]): TNullable<number> {
  const index = tests.indexOf(true);

  return index === -1 ? null : index;
}

/**
 * Reads keyboard and mouse, gamepads and touch sticks into one {@link TFrameInput} per frame.
 * The device used last drives the player.
 */
export class PlayerInput implements TInputSource {
  /** How hard touch aiming is pulled onto zombies, from 0 (off) to 1 */
  assist = 1;
  readonly #engine: Engine;
  readonly #touch: TouchSticks;
  #device: TDevice;
  #mouseAim = false;
  #mouseDown = false;
  #rightDown = false;
  #lastWheelSwap = -Infinity;
  /** Ctrl and wheel scrolling, collected until the next read */
  #zoom = 0;
  /** Presses from mouse events, collected until the next read */
  readonly #mousePressed = new Set<TAction>();
  /** The gamepad slot these controls read too, or `null` when another player holds it */
  pad: TNullable<number> = 0;

  /**
   * Starts listening to every device.
   *
   * @param engine The engine object
   * @param touch The touch sticks
   */
  constructor(engine: Engine, touch: TouchSticks) {
    this.#engine = engine;
    this.#touch = touch;
    this.#device = window.matchMedia("(pointer: coarse)").matches ? "touch" : "keyboard";

    engine.input.gamepads.setEnabled(true);
    engine.input.keyboard.on("press", () => {
      this.#device = "keyboard";
    });
    touch.onTouch(() => {
      this.#device = "touch";
    });

    const canvas = engine.canvas;

    // Buttons are read from `buttons`, not `button`: a second button pressed while one is held
    // arrives as a move, and only the last button released sends a pointer up.
    const onCanvas = (event: PointerEvent): void => {
      if (event.pointerType === "mouse") {
        this.#mouseAim = true;
        this.#device = "keyboard";
        this.#readButtons(event.buttons);
      }
    };

    canvas.addEventListener("pointerdown", onCanvas);
    canvas.addEventListener("pointermove", onCanvas);
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType === "mouse") {
        this.#readButtons(event.buttons);
      }
    });
    canvas.addEventListener("wheel", (event) => {
      // Kept from the page, which would zoom itself or scroll.
      event.preventDefault();
      this.#device = "keyboard";

      // With Ctrl, or a trackpad pinch, which browsers send the same way, the wheel zooms.
      if (event.ctrlKey) {
        this.#zoom -= event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PIXELS : 1);

        return;
      }

      if (event.timeStamp - this.#lastWheelSwap >= WHEEL_COOLDOWN_MS) {
        this.#lastWheelSwap = event.timeStamp;
        this.#mousePressed.add("swap");
      }
    }, { passive: false });
    window.addEventListener("blur", () => this.#readButtons(0));
    canvas.addEventListener("contextmenu", event => event.preventDefault());
  }

  /**
   * Follows the mouse buttons: the left one holds the trigger, and pressing the right one swings.
   *
   * @param buttons The buttons held, as `PointerEvent.buttons` bits
   */
  #readButtons(buttons: number): void {
    const right = (buttons & RIGHT_BUTTON) !== 0;

    if (right && !this.#rightDown) {
      this.#mousePressed.add("melee");
    }

    this.#rightDown = right;
    this.#mouseDown = (buttons & LEFT_BUTTON) !== 0;
  }

  /**
   * The device used last.
   *
   * @returns The device
   */
  get device(): TDevice {
    return this.#device;
  }

  /**
   * Reads this frame's input.
   *
   * @param origin The player's position, which aim is measured from
   * @param targets The zombie positions, for touch aim assist
   * @returns The input
   */
  read(origin: TVec, targets: Iterable<TVec>): TFrameInput {
    const keyboard = this.#engine.input.keyboard;
    const pad = readPad(this.pad === null ? null : this.#engine.input.gamepads.at(this.pad));
    const keyPressed = (...keys: Keys[]): boolean => keys.some(key => keyboard.wasPressed(key));
    const pressed = new Set<TAction>([...this.#mousePressed, ...pad.pressed]);
    // Each action's keys.
    const keys: Readonly<Record<TAction, readonly Keys[]>> = {
      pause: [Keys.Escape, Keys.P],
      confirm: [Keys.Enter, Keys.Space],
      back: [Keys.Backspace],
      reload: [Keys.R],
      swap: [Keys.Q],
      dash: [Keys.ShiftLeft, Keys.ShiftRight],
      melee: [Keys.V],
      interact: [Keys.E],
      grenade: [Keys.G],
      plant: [Keys.F],
      nextRound: [Keys.N],
    };

    this.#mousePressed.clear();

    const zoom = this.#zoom;

    this.#zoom = 0;

    for (const [action, bound] of Object.entries(keys) as [TAction, readonly Keys[]][]) {
      if (keyPressed(...bound)) {
        pressed.add(action);
      }
    }

    if (pad.used) {
      this.#device = "gamepad";
    }

    const shared = {
      pressed,
      meleeHeld: this.#rightDown || keyboard.isHeld(Keys.V) || pad.meleeHeld,
      using: keyboard.isHeld(Keys.E) || pad.using,
      pick: firstPassing(PICK_KEYS.map(key => keyboard.wasPressed(key))),
      navigate: (keyPressed(Keys.Down, Keys.S) ? 1 : 0) - (keyPressed(Keys.Up, Keys.W) ? 1 : 0) + pad.navigate,
      adjust: (keyPressed(Keys.Right, Keys.D) ? 1 : 0) - (keyPressed(Keys.Left, Keys.A) ? 1 : 0) + pad.adjust,
      zombieStep: (keyboard.wasPressed(Keys.Equal) || keyboard.wasPressed(Keys.NumpadAdd) ? ZOMBIE_STEP : 0)
        - (keyboard.wasPressed(Keys.Minus) || keyboard.wasPressed(Keys.NumpadSubtract) ? ZOMBIE_STEP : 0),
      device: this.#device,
      zoom,
    };

    switch (this.#device) {
      case "gamepad":
        return { ...shared, move: pad.move, aim: normalize(pad.aim), target: null, fire: pad.fire };

      case "touch": {
        const aim = this.#touch.aim;

        return {
          ...shared,
          move: this.#touch.move,
          aim: length(aim) > 0 ? assistAim(origin, aim, targets, SETTINGS.aimAssist.angle * this.assist, SETTINGS.aimAssist.range) : ZERO,
          target: null,
          fire: this.#touch.firing,
        };
      }

      case "keyboard": {
        const move = moveFromKeys(
          keyboard.isHeld(Keys.W) || keyboard.isHeld(Keys.Up),
          keyboard.isHeld(Keys.S) || keyboard.isHeld(Keys.Down),
          keyboard.isHeld(Keys.A) || keyboard.isHeld(Keys.Left),
          keyboard.isHeld(Keys.D) || keyboard.isHeld(Keys.Right),
        );
        // From the screen position each frame: the world under a still mouse changes as the camera follows the player.
        const mouse = this.#engine.screen.screenToWorldCoordinates(this.#engine.input.pointers.primary.lastScreenPos);
        const aim = this.#mouseAim ? normalize({ x: mouse.x - origin.x, y: mouse.y - origin.y }) : ZERO;

        return { ...shared, move, aim, target: this.#mouseAim ? { x: mouse.x, y: mouse.y } : null, fire: this.#mouseDown || keyboard.isHeld(Keys.Space) };
      }
    }
  }
}
