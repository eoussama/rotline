import type { TBindings } from "./bindings";
import type { TLanguageId } from "./words";

import { isObject } from "@eoussama/core";

import { DEFAULT_BINDINGS, readBindings } from "./bindings";
import { LANGUAGES, t } from "./words";



/**
 * How large text is.
 */
export type TTextSize = "normal" | "large" | "largest";

/**
 * How the player sees colors: all of them, or with red, green or blue hard to tell apart.
 */
export type TColorVision = "full" | "protan" | "deutan" | "tritan";

/**
 * How much larger than usual each size of text is.
 */
export const TEXT_SIZES: Readonly<Record<TTextSize, { readonly name: string; readonly scale: number }>> = {
  normal: { name: t("Normal"), scale: 1 },
  large: { name: t("Large"), scale: 1.15 },
  largest: { name: t("Largest"), scale: 1.3 },
};

/**
 * What each way of seeing colors is called.
 */
export const COLOR_VISIONS: Readonly<Record<TColorVision, string>> = {
  full: t("Standard"),
  protan: t("Red-blind (protanopia)"),
  deutan: t("Green-blind (deuteranopia)"),
  tritan: t("Blue-blind (tritanopia)"),
};

/**
 * What the player sets in the settings screen, saved in the browser between visits.
 */
export interface TPreferences {
  /** Music loudness, from 0 (silent) to 1 */
  readonly musicVolume: number;
  /** Sound effects loudness, from 0 (silent) to 1 */
  readonly effectsVolume: number;
  /** How hard touch aiming is pulled onto zombies, from 0 (off) to 1 */
  readonly aimAssist: number;
  readonly screenShake: boolean;
  readonly damageNumbers: boolean;
  /** Whether to draw the full load of particles, debris and corpses, rather than a lighter one */
  readonly highEffects: boolean;
  /** Whether the frame rate shows in a corner */
  readonly showFps: boolean;
  /** Whether a phone or controller shakes with hits and blasts */
  readonly vibration: boolean;
  /** Whether a tip shows as each thing first matters */
  readonly tips: boolean;
  readonly textSize: TTextSize;
  /** How the player sees colors, which the game shifts its own to suit */
  readonly colorVision: TColorVision;
  readonly language: TLanguageId;
  /** What each key and gamepad button does */
  readonly bindings: TBindings;
}

/**
 * The preferences that are a level from 0 to 1.
 */
export type TLevelPreference = "musicVolume" | "effectsVolume" | "aimAssist";

/**
 * The preferences that are on or off.
 */
export type TTogglePreference = "screenShake" | "damageNumbers" | "highEffects" | "showFps" | "vibration" | "tips";

/**
 * The preferences that are one of several.
 */
export type TOptionPreference = "textSize" | "colorVision" | "language";

/**
 * The steps a level has from 0 to 1: one press of left or right moves it one step.
 */
export const LEVEL_STEPS = 10;

/**
 * The preferences of a first visit.
 *
 * @param reducedMotion Whether the device asks for less motion, which turns screen shake off
 * @param touch Whether it is a phone or tablet, which starts with lighter effects
 * @param language The language the device asks for
 * @returns The preferences
 */
export function defaultPreferences(reducedMotion: boolean, touch = false, language: TLanguageId = "en"): TPreferences {
  return {
    musicVolume: 0.6,
    effectsVolume: 0.8,
    aimAssist: 0.5,
    screenShake: !reducedMotion,
    damageNumbers: true,
    highEffects: !touch,
    showFps: false,
    vibration: true,
    tips: true,
    textSize: "normal",
    colorVision: "full",
    language,
    bindings: DEFAULT_BINDINGS,
  };
}

/**
 * Keeps a level between 0 and 1, rounded to the step so repeated presses land on even values.
 *
 * @param value The level
 * @returns The level, from 0 to 1
 */
export function clampLevel(value: number): number {
  // Dividing whole steps keeps values exact, such as 0.6 rather than 0.6000000000000001.
  return Math.min(Math.max(Math.round(value * LEVEL_STEPS), 0), LEVEL_STEPS) / LEVEL_STEPS;
}

/**
 * Reads saved preferences, which may be missing, old or tampered with: anything unreadable falls
 * back to its default.
 *
 * @param saved The saved value, as parsed from storage
 * @param defaults The preferences to fall back to
 * @returns The preferences
 */
export function readPreferences(saved: unknown, defaults: TPreferences): TPreferences {
  if (!isObject(saved)) {
    return defaults;
  }

  const level = (key: TLevelPreference): number => {
    const value = saved[key];

    return typeof value === "number" && Number.isFinite(value) ? clampLevel(value) : defaults[key];
  };
  const flag = (key: TTogglePreference): boolean => {
    const value = saved[key];

    return typeof value === "boolean" ? value : defaults[key];
  };
  const option = <K extends TOptionPreference>(key: K, known: Readonly<Record<TPreferences[K], unknown>>): TPreferences[K] => {
    const value = saved[key];

    return typeof value === "string" && Object.hasOwn(known, value) ? value as TPreferences[K] : defaults[key];
  };

  return {
    musicVolume: level("musicVolume"),
    effectsVolume: level("effectsVolume"),
    aimAssist: level("aimAssist"),
    screenShake: flag("screenShake"),
    damageNumbers: flag("damageNumbers"),
    highEffects: flag("highEffects"),
    showFps: flag("showFps"),
    vibration: flag("vibration"),
    tips: flag("tips"),
    textSize: option("textSize", TEXT_SIZES),
    colorVision: option("colorVision", COLOR_VISIONS),
    language: option("language", LANGUAGES),
    bindings: readBindings(saved.bindings),
  };
}

/**
 * Moves a level preference up or down by steps.
 *
 * @param preferences The preferences
 * @param key The level
 * @param steps How many steps, negative to lower it
 * @returns The new preferences
 */
export function adjustLevel(preferences: TPreferences, key: TLevelPreference, steps: number): TPreferences {
  return { ...preferences, [key]: clampLevel(preferences[key] + steps / LEVEL_STEPS) };
}

/**
 * Flips a preference that is on or off.
 *
 * @param preferences The preferences
 * @param key The preference
 * @returns The new preferences
 */
export function toggle(preferences: TPreferences, key: TTogglePreference): TPreferences {
  return { ...preferences, [key]: !preferences[key] };
}
