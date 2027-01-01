import type { TBindable, TBindings } from "../core/bindings";
import type { TDevice } from "./player-input";

import { tryCatch } from "@eoussama/core";

import { buttonName, DEFAULT_BINDINGS, keyName, onPad } from "../core/bindings";
import { t } from "../core/words";



/**
 * What does what now, and what's written on the player's keys, where the browser tells: on a French
 * keyboard, the key that moves up says Z.
 */
const controls: { bindings: TBindings; layout: ReadonlyMap<string, string> } = { bindings: DEFAULT_BINDINGS, layout: new Map() };

/**
 * What canceling, or going back, is pressed with on each device.
 */
export const CANCEL_KEYS: Readonly<Record<TDevice, string>> = { keyboard: t("Esc"), gamepad: "B", touch: "" };

/**
 * Part of a browser that tells what's written on each key, which only some have.
 */
interface TKeyboardLayouts {
  readonly keyboard?: { readonly getLayoutMap?: () => Promise<ReadonlyMap<string, string>> };
}

/**
 * Sets what does what.
 *
 * @param bindings The keys and buttons
 */
export function useBindings(bindings: TBindings): void {
  controls.bindings = bindings;
}

/**
 * Gets what does what now.
 *
 * @returns The keys and buttons
 */
export function bindingsNow(): TBindings {
  return controls.bindings;
}

/**
 * Finds what's written on the player's keys, where the browser tells.
 *
 * @returns Resolves once it's found, or never will be
 */
export async function readLayout(): Promise<void> {
  // A page inside another may not be allowed to ask: keys then go by their usual names.
  const [, layout] = await tryCatch(async () => (navigator as TKeyboardLayouts).keyboard?.getLayoutMap?.());

  controls.layout = layout ?? controls.layout;
}

/**
 * Names what does something on a device.
 *
 * @param action What it does
 * @param device The device
 * @param bindings What does what, as the player has it unless given
 * @returns The key's or button's name, or an empty text by touch, where a button shows what it does
 */
export function pressFor(action: TBindable, device: TDevice, bindings: TBindings = controls.bindings): string {
  const { keyboard, gamepad } = bindings;

  switch (device) {
    case "keyboard":
      return keyName(keyboard[action], controls.layout);

    case "gamepad":
      return onPad(action) ? buttonName(gamepad[action]) : t("Left stick");

    case "touch":
      return "";
  }
}

/**
 * Names the keys that move, as one: `WASD` as they come.
 *
 * @returns The names, apart only where any is longer than a letter
 */
export function moveKeys(): string {
  const names = (["up", "left", "down", "right"] as const).map(way => pressFor(way, "keyboard"));

  return names.join(names.every(name => name.length === 1) ? "" : " ");
}
