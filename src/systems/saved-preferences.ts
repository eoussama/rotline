import type { TPreferences } from "../core/preferences";

import { tryCatchSync } from "@eoussama/core";

import { defaultPreferences, readPreferences } from "../core/preferences";
import { closestLanguage } from "../core/words";
import { PREFERENCES_KEY } from "./storage-keys";



/**
 * Loads the player's preferences, or the defaults on a first visit. Storage can be unavailable
 * (private browsing, blocked cookies) or hold anything, so every failure falls back quietly.
 *
 * @returns The preferences
 */
export function loadPreferences(): TPreferences {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const [, saved] = tryCatchSync(() => JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? "null") as unknown);

  return readPreferences(saved, defaultPreferences(reducedMotion, touch, closestLanguage(navigator.languages)));
}

/**
 * Saves the player's preferences. When storage is unavailable they last until the page closes.
 *
 * @param preferences The preferences
 */
export function savePreferences(preferences: TPreferences): void {
  tryCatchSync(() => window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)));
}
