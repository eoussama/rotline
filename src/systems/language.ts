import type { TDictionary, TLanguageId } from "../core/words";

import { isObject, tryCatch, tryCatchSync } from "@eoussama/core";

import { closestLanguage, LANGUAGES, locale, readsRightToLeft, speak } from "../core/words";
import { PREFERENCES_KEY } from "./storage-keys";



/**
 * What each language but English says, each loaded only for those who read it.
 */
const dictionaries = import.meta.glob<TDictionary>("../languages/*.json", { import: "default" });

/**
 * Finds the language the player chose, or else the closest to those their device asks for. It's read on
 * its own, as everything else with something to say waits for it.
 *
 * @returns The language
 */
function chosenLanguage(): TLanguageId {
  const [, saved] = tryCatchSync(() => JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? "null") as unknown);
  const language = isObject(saved) ? saved.language : null;

  return typeof language === "string" && Object.hasOwn(LANGUAGES, language) ? language as TLanguageId : closestLanguage(navigator.languages);
}

/**
 * Has the game speak the player's language. One that won't load leaves it to English.
 *
 * @returns When it does
 */
export async function learnLanguage(): Promise<void> {
  const language = chosenLanguage();
  const load = dictionaries[`../languages/${language}.json`];

  if (!load) {
    return;
  }

  const [, dictionary] = await tryCatch(load());

  if (dictionary) {
    speak(language, dictionary);
    // The stylesheets pick fonts by it, and browsers how to write what Chinese and Japanese share.
    document.documentElement.lang = locale();
    document.documentElement.dir = readsRightToLeft() ? "rtl" : "ltr";
  }
}
