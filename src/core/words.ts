/**
 * The languages the game can be played in.
 */
export type TLanguageId = "en" | "es" | "fr" | "de" | "pt" | "ar" | "ja" | "zh" | "ko";

/**
 * A language: what it calls itself, how it writes numbers and dates, and whether it's read from right to
 * left.
 */
export interface TLanguageSpec {
  readonly name: string;
  readonly locale: string;
  readonly rightToLeft?: boolean;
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
  // With the digits the display font has.
  ar: { name: "العربية", locale: "ar-u-nu-latn", rightToLeft: true },
  ja: { name: "日本語", locale: "ja-JP" },
  zh: { name: "简体中文", locale: "zh-CN" },
  ko: { name: "한국어", locale: "ko-KR" },
};

/**
 * A gap in a text, such as `{count}`.
 */
export const GAP = /\{(\w+)\}/g;

/**
 * The language spoken, and what it says. The game writes everything in English, and looks each text up
 * as it's shown or as its content is read, so the language is set once, before anything else loads.
 */
const spoken: { language: TLanguageId; dictionary: TDictionary; numbers: Intl.NumberFormat; shares: Intl.NumberFormat } = {
  language: "en",
  dictionary: {},
  numbers: new Intl.NumberFormat(LANGUAGES.en.locale),
  shares: new Intl.NumberFormat(LANGUAGES.en.locale, { style: "percent" }),
};

/**
 * How numbers with just so many digits after their point are written, by how many. Working one out takes
 * far longer than writing with it.
 */
const fractions = new Map<number, Intl.NumberFormat>();

/**
 * Each text said so far, split at its gaps, by what it says in English: every other part is a gap's name.
 */
const said = new Map<string, readonly string[]>();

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
  spoken.shares = new Intl.NumberFormat(LANGUAGES[language].locale, { style: "percent" });
  fractions.clear();
  said.clear();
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
 * Gets whether the language spoken is read from right to left, so what lies further on is to the left.
 *
 * @returns Whether it is
 */
export function readsRightToLeft(): boolean {
  return LANGUAGES[spoken.language].rightToLeft ?? false;
}

/**
 * Keeps a sign before its number, and a unit after: text read from right to left would swap them.
 *
 * @param amount The number with its sign or unit, such as `+20%`, `×3` or `1.80 s`
 * @returns It, in that order either way
 */
export function inOrder(amount: string): string {
  return readsRightToLeft() ? `\u200E${amount}\u200E` : amount;
}

/**
 * A space too narrow for the display font, which French puts between its thousands: the font has none,
 * so they'd run together.
 */
const NARROW_SPACE = /\u202F/g;

/**
 * Writes a whole number the way the language spoken does.
 *
 * @param value The number
 * @returns It, with the thousands apart
 */
export function wholeNumber(value: number): string {
  return spoken.numbers.format(Math.floor(value)).replace(NARROW_SPACE, "\u00A0");
}

/**
 * Writes a number with its fraction, such as how many times harder something hits.
 *
 * @param value The number
 * @returns It, such as `4.5`, or `4,5` where that's how it's written
 */
export function decimal(value: number): string {
  return spoken.numbers.format(value);
}

/**
 * Writes a number with just so many digits after its point, such as how long a gun takes to reload.
 *
 * @param value The number
 * @param digits How many
 * @returns It, such as `1.80`
 */
export function fixed(value: number, digits: number): string {
  let written = fractions.get(digits);

  if (!written) {
    written = new Intl.NumberFormat(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
    fractions.set(digits, written);
  }

  return written.format(value);
}

/**
 * Writes a share as a whole percentage.
 *
 * @param share The share, 1 for all of it
 * @returns It, such as `35%`, or `35 %` where that's how it's written
 */
export function percentage(share: number): string {
  return spoken.shares.format(Math.round(share * 100) / 100).replace(NARROW_SPACE, "\u00A0");
}

/**
 * Writes a name the way it goes in the middle of a sentence: small, but for German, which writes its
 * nouns large anywhere.
 *
 * @param name The name, such as "Grenades"
 * @returns It, such as "grenades"
 */
export function inSentence(name: string): string {
  return spoken.language === "de" ? name : name.toLowerCase();
}

/**
 * Says a text in the language spoken, or in English where that language doesn't have it.
 *
 * @param text The text in English, with a name in braces for each gap, such as `Round {round}`
 * @param values What fills the gaps
 * @returns The text, with its gaps filled
 */
export function t(text: string, values: TValues = {}): string {
  let parts = said.get(text);

  if (!parts) {
    parts = (spoken.dictionary[text] ?? text).split(GAP);
    said.set(text, parts);
  }

  return parts.length === 1 ? parts[0] ?? "" : parts.map((part, index) => (index % 2 === 0 ? part : values[part] ?? `{${part}}`)).join("");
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
