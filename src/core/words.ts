/**
 * The languages the game can be played in.
 */
export type TLanguageId = "en" | "es" | "fr" | "de" | "pt";

/**
 * A language: what it calls itself, and how it writes numbers and dates.
 */
export interface TLanguageSpec {
  readonly name: string;
  readonly locale: string;
}

/**
 * What a text says in another language, by what it says in English.
 */
export type TDictionary = Readonly<Record<string, string>>;

/**
 * What fills the gaps in a text, by the gap's name.
 */
export type TValues = Readonly<Record<string, string | number>>;

/**
 * Every language, in the order they're stepped through.
 */
export const LANGUAGES: Readonly<Record<TLanguageId, TLanguageSpec>> = {
  en: { name: "English", locale: "en-US" },
  es: { name: "Español", locale: "es-ES" },
  fr: { name: "Français", locale: "fr-FR" },
  de: { name: "Deutsch", locale: "de-DE" },
  pt: { name: "Português", locale: "pt-BR" },
};

/**
 * A gap in a text, such as `{count}`.
 */
export const GAP = /\{(\w+)\}/g;

/**
 * The language spoken, and what it says. The game writes everything in English, and looks each text up
 * as it's shown or as its content is read, so the language is set once, before anything else loads.
 */
const spoken: { language: TLanguageId; dictionary: TDictionary; numbers: Intl.NumberFormat } = {
  language: "en",
  dictionary: {},
  numbers: new Intl.NumberFormat(LANGUAGES.en.locale),
};

/**
 * Sets the language spoken.
 *
 * @param language The language
 * @param dictionary What it says, by what the game says in English; nothing for English itself
 */
export function speak(language: TLanguageId, dictionary: TDictionary = {}): void {
  spoken.language = language;
  spoken.dictionary = dictionary;
  spoken.numbers = new Intl.NumberFormat(LANGUAGES[language].locale);
}

/**
 * Gets the language spoken.
 *
 * @returns Which
 */
export function spokenLanguage(): TLanguageId {
  return spoken.language;
}

/**
 * Gets how the language spoken writes dates.
 *
 * @returns Its locale, such as `en-US`
 */
export function locale(): string {
  return LANGUAGES[spoken.language].locale;
}

/**
 * Writes a whole number the way the language spoken does.
 *
 * @param value The number
 * @returns It, with the thousands apart
 */
export function wholeNumber(value: number): string {
  return spoken.numbers.format(Math.floor(value));
}

/**
 * Says a text in the language spoken, or in English where that language doesn't have it.
 *
 * @param text The text in English, with a name in braces for each gap, such as `Round {round}`
 * @param values What fills the gaps
 * @returns The text, with its gaps filled
 */
export function t(text: string, values: TValues = {}): string {
  return (spoken.dictionary[text] ?? text).replace(GAP, (gap, name: string) => String(values[name] ?? gap));
}

/**
 * Finds the language a player most likely wants, from those their device asks for.
 *
 * @param wanted The languages asked for, best first, such as `fr-CA`
 * @returns The first the game speaks, or English
 */
export function closestLanguage(wanted: readonly string[]): TLanguageId {
  return wanted.map(tag => tag.slice(0, 2).toLowerCase()).find((tag): tag is TLanguageId => tag in LANGUAGES) ?? "en";
}
