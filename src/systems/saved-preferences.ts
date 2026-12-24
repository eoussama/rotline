import type { TPreferences } from "../core/preferences";

import { tryCatchSync } from "@eoussama/core";

import { defaultPreferences, readPreferences } from "../core/preferences";
import { closestLanguage } from "../core/words";
import { touchScreen } from "../input/touch-screen";
import { PREFERENCES_KEY, readSaved } from "./storage-keys";



/**
 * Loads the player's preferences, or the defaults on a first visit or when what's saved can't be read.
 *
 * @returns The preferences
 */
export function loadPreferences(): TPreferences {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return readPreferences(readSaved(PREFERENCES_KEY), defaultPreferences(reducedMotion, touchScreen(), closestLanguage(navigator.languages)));
}

/**
 * Saves the player's preferences. When storage is unavailable they last until the page closes.
 *
 * @param preferences The preferences
 */
export function savePreferences(preferences: TPreferences): void {
  tryCatchSync(() => window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)));
}
