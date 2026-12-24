import { isObject } from "@eoussama/core";

import { recordOf } from "./record";
import { t } from "./words";



/**
 * Something a key can be bound to.
 */
export type TBindable = "up" | "left" | "down" | "right" | "shoot" | "melee" | "dash" | "interact" | "reload" | "swap" | "grenade" | "plant" | "ability" | "build" | "nextRound" | "call";

/**
 * Something a gamepad's button can be bound to: its sticks move and aim.
 */
export type TPadBindable = Exclude<TBindable, "up" | "left" | "down" | "right">;

/**
 * What does what: for a keyboard, the code of each key, such as `KeyW`; for a gamepad, the number of each
 * button, as browsers count them.
 */
export interface TBindings {
  readonly keyboard: Readonly<Record<TBindable, string>>;
  readonly gamepad: Readonly<Record<TPadBindable, number>>;
}

/**
 * What does what until the player changes it.
 */
export const DEFAULT_BINDINGS: TBindings = {
  keyboard: { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", shoot: "Space", melee: "KeyV", dash: "ShiftLeft", interact: "KeyE", reload: "KeyR", swap: "KeyQ", grenade: "KeyG", plant: "KeyF", ability: "KeyC", build: "KeyB", nextRound: "KeyN", call: "KeyT" },
  gamepad: { shoot: 7, melee: 5, dash: 1, interact: 0, reload: 2, swap: 3, grenade: 4, plant: 6, ability: 11, build: 12, nextRound: 8, call: 13 },
};

/**
 * What each is called where the player changes it, in the order it's listed.
 */
export const BINDABLE_NAMES: Readonly<Record<TBindable, string>> = {
  up: t("Move up"),
  left: t("Move left"),
  down: t("Move down"),
  right: t("Move right"),
  shoot: t("Shoot"),
  melee: t("Melee attack"),
  dash: t("Dash"),
  interact: t("Use"),
  reload: t("Reload"),
  swap: t("Swap guns"),
  grenade: t("Throw a grenade"),
  plant: t("Plant a sensor bomb"),
  ability: t("Use your ability"),
  build: t("Build"),
  nextRound: t("Start the next round"),
  call: t("Call to your team"),
};

/**
 * Keys that always do the same: they pause, pick and move in menus, or belong to the browser.
 */
const FIXED_KEYS = /^(?:Escape|Enter|NumpadEnter|Backspace|Tab|Arrow\w+|F\d+|Meta\w+|Control\w+|Alt\w+|ContextMenu|CapsLock)$/;

/**
 * The gamepad's button that pauses, which nothing else can have.
 */
const START = 9;

/**
 * How many buttons a gamepad has that can be bound: past them comes the one that leaves the game.
 */
export const PAD_BUTTONS = 16;

/**
 * What a gamepad's buttons are called, by number.
 */
const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Start", "LS", "RS", "▲", "▼", "◀", "▶"] as const;

/**
 * What keys are called whose code doesn't say it: those with a word on them, and what the others have on an
 * American keyboard, for when the player's can't be known.
 */
const KEY_NAMES: Readonly<Record<string, string>> = { Space: t("Space"), ShiftLeft: t("Shift"), Delete: t("Del"), Insert: t("Ins"), Home: t("Home"), End: t("End"), PageUp: t("PgUp"), PageDown: t("PgDn"), Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Backquote: "`", Backslash: "\\", IntlBackslash: "<", Comma: ",", Period: ".", Slash: "/" };

/**
 * Takes either of a pair of keys as the same one.
 *
 * @param code The key's code
 * @returns The code it's bound by
 */
function sameKey(code: string): string {
  return code === "ShiftRight" ? "ShiftLeft" : code;
}

/**
 * Lists the keys a binding answers to: both of a pair.
 *
 * @param code The code it's bound by
 * @returns The codes
 */
export function keysOf(code: string): readonly string[] {
  return code === "ShiftLeft" ? ["ShiftLeft", "ShiftRight"] : [code];
}

/**
 * Checks whether something can be bound to a key.
 *
 * @param code The key's code
 * @returns Whether it can
 */
export function canBindKey(code: string): boolean {
  return code !== "" && !FIXED_KEYS.test(code);
}

/**
 * Checks whether something can be bound to a gamepad's button.
 *
 * @param button The button's number
 * @returns Whether it can
 */
export function canBindButton(button: number): boolean {
  return Number.isInteger(button) && button >= 0 && button < PAD_BUTTONS && button !== START;
}

/**
 * Gives something a key or a button. Whatever had it takes the one given up, so nothing is ever left
 * without one.
 *
 * @param bound What has what
 * @param action What to give it to
 * @param to The key or button
 * @returns What has what after
 */
function given<K extends string, T>(bound: Readonly<Record<K, T>>, action: K, to: T): Readonly<Record<K, T>> {
  const holder = (Object.keys(bound) as K[]).find(other => bound[other] === to);

  return { ...bound, ...(holder === undefined ? {} : { [holder]: bound[action] }), [action]: to };
}

/**
 * Binds something to a key.
 *
 * @param bindings What does what
 * @param action What to bind
 * @param code The key's code
 * @returns What does what after, or the same for a key that can't be bound
 */
export function bindKey(bindings: TBindings, action: TBindable, code: string): TBindings {
  return canBindKey(code) ? { ...bindings, keyboard: given(bindings.keyboard, action, sameKey(code)) } : bindings;
}

/**
 * Binds something to a gamepad's button.
 *
 * @param bindings What does what
 * @param action What to bind
 * @param button The button's number
 * @returns What does what after, or the same for a button that can't be bound
 */
export function bindButton(bindings: TBindings, action: TPadBindable, button: number): TBindings {
  return canBindButton(button) ? { ...bindings, gamepad: given(bindings.gamepad, action, button) } : bindings;
}

/**
 * Checks whether something can be bound to a gamepad's button at all, rather than belong to its sticks.
 *
 * @param action What
 * @returns Whether it can
 */
export function onPad(action: TBindable): action is TPadBindable {
  return action in DEFAULT_BINDINGS.gamepad;
}

/**
 * Reads saved bindings of one device, which may be missing, old or tampered with. An action that came with a
 * later version has the key it comes with, or, with that one taken, one that's free. Unless every one can be
 * read and no two are the same, they're all as they come.
 *
 * @param saved The saved value
 * @param defaults What they are as they come
 * @param able Checks a key or button
 * @returns The bindings
 */
function readDevice<K extends string, T>(saved: unknown, defaults: Readonly<Record<K, T>>, able: (value: unknown) => value is T): Readonly<Record<K, T>> {
  if (!isObject(saved)) {
    return defaults;
  }

  const kept: Record<string, unknown> = { ...saved };
  const actions = Object.keys(defaults) as K[];

  for (const action of actions.filter(name => kept[name] === undefined)) {
    const taken = new Set(actions.map(name => kept[name]));

    kept[action] = [defaults[action], ...Object.values<T>(defaults)].find(key => !taken.has(key));
  }

  const read = actions.map(action => kept[action]);

  return read.every(able) && new Set(read).size === actions.length ? recordOf(actions, action => kept[action] as T) : defaults;
}

/**
 * Reads saved bindings.
 *
 * @param saved The saved value, as parsed from storage
 * @returns The bindings
 */
export function readBindings(saved: unknown): TBindings {
  const { keyboard, gamepad } = isObject(saved) ? saved : {};

  return {
    keyboard: readDevice(keyboard, DEFAULT_BINDINGS.keyboard, (value): value is string => typeof value === "string" && canBindKey(value)),
    gamepad: readDevice(gamepad, DEFAULT_BINDINGS.gamepad, (value): value is number => typeof value === "number" && canBindButton(value)),
  };
}

/**
 * Names a key as it's written on the player's keyboard, where that's known.
 *
 * @param code The key's code
 * @param layout What's written on each key, by code, where the browser tells
 * @returns The name, such as `W`
 */
export function keyName(code: string, layout: ReadonlyMap<string, string> = new Map()): string {
  const written = layout.get(code)?.trim();

  if (written) {
    const large = written.toUpperCase();

    // German's ß has no capital of its own.
    return large.length === written.length ? large : written;
  }

  return KEY_NAMES[code] ?? code.replace(/^(?:Key|Digit)/, "").replace(/^Numpad/, "Num ");
}

/**
 * Names a gamepad's button.
 *
 * @param button The button's number
 * @returns The name, such as `RB`
 */
export function buttonName(button: number): string {
  return PAD_NAMES[button] ?? String(button + 1);
}
