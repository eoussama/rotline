import type { TDictionary, TLanguageId } from "../src/core/words";

import { afterEach, describe, expect, it } from "vitest";

import { percent, points } from "../src/core/format";
import { closestLanguage, decimal, fixed, GAP, inSentence, LANGUAGES, speak, t } from "../src/core/words";



/**
 * The game's source, by its file, to find every text it says.
 */
const SOURCES = import.meta.glob<string>("../src/**/*.ts", { query: "?raw", import: "default", eager: true });

/**
 * What each language but English says, by its file.
 */
const DICTIONARIES = import.meta.glob<TDictionary>("../src/languages/*.json", { import: "default", eager: true });

/**
 * A call that says a text, and the text.
 */
const SAID = /(?<![\w.#])t\(\s*("(?:[^"\\]|\\.)*")/g;

/**
 * A call that says something other than a text written out, which no dictionary could be checked for.
 */
const UNCLEAR = /(?<!function )(?<![\w.#])t\((?!\s*")/g;

const texts = new Set(Object.values(SOURCES).flatMap(source => [...source.matchAll(SAID)].map(([, text]) => JSON.parse(text ?? "") as string)));

/**
 * Lists a text's gaps in order of name, as a language may put them in another order.
 *
 * @param text The text
 * @returns The gaps
 */
function gapsIn(text: string): readonly string[] {
  return [...text.matchAll(GAP)].map(([gap]) => gap).toSorted();
}

afterEach(() => speak("en"));

describe("words", () => {
  it("says a text in English, with its gaps filled", () => {
    expect(t("Round {round}", { round: 4 })).toBe("Round 4");
    expect(t("Buy {name}")).toBe("Buy {name}");
  });

  it("says it in the language spoken, and in English what that language lacks", () => {
    speak("es", { "Round {round}": "Ronda {round}" });

    expect(t("Round {round}", { round: 4 })).toBe("Ronda 4");
    expect(t("Settings")).toBe("Settings");
  });

  it("writes numbers the way the language does", () => {
    expect([points(12480.7), percent(0.349), decimal(4.5), fixed(1.8, 2)]).toEqual(["12,480", "35%", "4.5", "1.80"]);

    speak("de");

    expect([points(12480.7), percent(0.349), decimal(4.5), fixed(1.8, 2)]).toEqual(["12.480", "35\u00A0%", "4,5", "1,80"]);
  });

  it("keeps French thousands apart with a space the display font has", () => {
    speak("fr");

    expect([points(1000750), percent(0.35)]).toEqual(["1\u00A0000\u00A0750", "35\u00A0%"]);
  });

  it("keeps German nouns large in the middle of a sentence", () => {
    expect(inSentence("Grenades")).toBe("grenades");

    speak("de");

    expect(inSentence("Granaten")).toBe("Granaten");
  });

  it("picks the first language asked for that it speaks", () => {
    expect(closestLanguage(["it-IT", "fr-CA", "de"])).toBe("fr");
    expect(closestLanguage(["ja"])).toBe("en");
    expect(closestLanguage([])).toBe("en");
  });

  it("only says texts written out, so each can be looked up", () => {
    expect(Object.entries(SOURCES).filter(([, source]) => source.search(UNCLEAR) >= 0).map(([file]) => file)).toEqual([]);
  });

  it.each((Object.keys(LANGUAGES) as TLanguageId[]).filter(id => id !== "en"))("has every text in %s, with the same gaps, and none the game doesn't say", (id) => {
    const dictionary = DICTIONARIES[`../src/languages/${id}.json`] ?? {};

    expect([...texts].filter(text => !(text in dictionary))).toEqual([]);
    expect(Object.keys(dictionary).filter(text => !texts.has(text))).toEqual([]);
    expect(Object.entries(dictionary).filter(([text, said]) => said.trim() === "" || gapsIn(text).join() !== gapsIn(said).join())).toEqual([]);
  });
});
