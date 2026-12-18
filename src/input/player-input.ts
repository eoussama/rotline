import type { Engine } from "excalibur";
import type { TVec } from "../core/vec";
import type { TouchSticks } from "./touch-sticks";

import { Axes, Buttons, Keys } from "excalibur";

import { length, normalize, ZERO } from "../core/vec";
import { SETTINGS } from "../settings";
import { assistAim } from "./aim-assist";
import { applyDeadzone, moveFromKeys } from "./stick";



/**
 * The kind of device the player used last, which decides the controls shown on screen.
 */
export type TDevice = "keyboard" | "gamepad" | "touch";

/**
 * Everything the player asks for in one frame, whatever the device.
 */
export interface TFrameInput {
  /** Movement, at most length 1 */
  readonly move: TVec;
  /** Aim direction as a unit vector, or zero to face the way the player moves */
  readonly aim: TVec;
  readonly fire: boolean;
  /** Reload was pressed this frame */
  readonly reload: boolean;
  /** Pause was pressed this frame */
  readonly pause: boolean;
  /** Confirm (resume, restart) was pressed this frame */
  readonly confirm: boolean;
  /** A debug change to the zombie target, from the + and - keys */
  readonly zombieStep: number;
  readonly device: TDevice;
}

/**
 * How much the + and - debug keys change the zombie target.
 */
const ZOMBIE_STEP = 25;

/**
 * Reads keyboard and mouse, gamepads and touch sticks into one {@link TFrameInput} per frame.
 * The device used last drives the player.
 */
export class PlayerInput {
  readonly #engine: Engine;
  readonly #touch: TouchSticks;
  #device: TDevice;
  #mouseAim = false;
  #mouseDown = false;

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

    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") {
        this.#mouseAim = true;
        this.#device = "keyboard";
      }
    });
    canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button === 0) {
        this.#mouseAim = true;
        this.#mouseDown = true;
        this.#device = "keyboard";
      }
    });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType === "mouse" && event.button === 0) {
        this.#mouseDown = false;
      }
    });
    window.addEventListener("blur", () => {
      this.#mouseDown = false;
    });
    canvas.addEventListener("contextmenu", event => event.preventDefault());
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
    const pad = this.#engine.input.gamepads.at(0);
    const padMove = pad.isConnected ? applyDeadzone({ x: pad.getAxes(Axes.LeftStickX), y: pad.getAxes(Axes.LeftStickY) }) : ZERO;
    const padAim = pad.isConnected ? applyDeadzone({ x: pad.getAxes(Axes.RightStickX), y: pad.getAxes(Axes.RightStickY) }) : ZERO;
    const padFire = pad.isConnected && (pad.isButtonHeld(Buttons.RightTrigger, 0.3) || pad.isButtonHeld(Buttons.RightBumper));
    const padPause = pad.isConnected && pad.wasButtonPressed(Buttons.Start);
    const padConfirm = pad.isConnected && pad.wasButtonPressed(Buttons.Face1);
    const padReload = pad.isConnected && pad.wasButtonPressed(Buttons.Face3);

    if (length(padMove) > 0 || length(padAim) > 0 || padFire || padPause || padConfirm || padReload) {
      this.#device = "gamepad";
    }

    const shared = {
      pause: keyboard.wasPressed(Keys.Escape) || keyboard.wasPressed(Keys.P) || padPause,
      confirm: keyboard.wasPressed(Keys.Enter) || padConfirm,
      reload: keyboard.wasPressed(Keys.R) || padReload,
      zombieStep: (keyboard.wasPressed(Keys.Equal) || keyboard.wasPressed(Keys.NumpadAdd) ? ZOMBIE_STEP : 0)
        - (keyboard.wasPressed(Keys.Minus) || keyboard.wasPressed(Keys.NumpadSubtract) ? ZOMBIE_STEP : 0),
      device: this.#device,
    };

    switch (this.#device) {
      case "gamepad":
        return { ...shared, move: padMove, aim: normalize(padAim), fire: padFire };

      case "touch": {
        const aim = this.#touch.aim;

        return {
          ...shared,
          move: this.#touch.move,
          aim: length(aim) > 0 ? assistAim(origin, aim, targets, SETTINGS.aimAssist.angle, SETTINGS.aimAssist.range) : ZERO,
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

        return { ...shared, move, aim, fire: this.#mouseDown || keyboard.isHeld(Keys.Space) };
      }
    }
  }
}
