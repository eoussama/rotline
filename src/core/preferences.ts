import { isObject } from "@eoussama/core";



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
}

/**
 * The preferences that are a level from 0 to 1.
 */
export type TLevelPreference = "musicVolume" | "effectsVolume" | "aimAssist";

/**
 * The preferences that are on or off.
 */
export type TTogglePreference = "screenShake" | "damageNumbers" | "highEffects" | "showFps";

/**
 * The steps a level has from 0 to 1: one press of left or right moves it one step.
 */
export const LEVEL_STEPS = 10;

/**
 * The preferences of a first visit.
 *
 * @param reducedMotion Whether the device asks for less motion, which turns screen shake off
 * @param touch Whether it is a phone or tablet, which starts with lighter effects
 * @returns The preferences
 */
export function defaultPreferences(reducedMotion: boolean, touch = false): TPreferences {
  return {
    musicVolume: 0.6,
    effectsVolume: 0.8,
    aimAssist: 0.5,
    screenShake: !reducedMotion,
    damageNumbers: true,
    highEffects: !touch,
    showFps: false,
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

  return {
    musicVolume: level("musicVolume"),
    effectsVolume: level("effectsVolume"),
    aimAssist: level("aimAssist"),
    screenShake: flag("screenShake"),
    damageNumbers: flag("damageNumbers"),
    highEffects: flag("highEffects"),
    showFps: flag("showFps"),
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
