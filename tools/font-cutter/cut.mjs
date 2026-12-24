/**
 * Cuts the display fonts of the languages that Black Ops One has no letters for down to the characters the
 * game says in them, and lists those in `assets/fonts/letters.json`, which the tests check every text by.
 * Run it whenever such a language says something new:
 *
 *   node tools/font-cutter/cut.mjs
 *
 * The full fonts go in `art-sources/fonts/`; see `assets/CREDITS.md`.
 */

import { readFile, writeFile } from "node:fs/promises";
import { URL } from "node:url";
import subsetFont from "subset-font";



/**
 * The fonts: which language each is for, the full one, the cut one, and how heavy to cut it.
 */
const FONTS = [
  { language: "ar", from: "Changa[wght].ttf", to: "Changa-ar.woff2", weight: 800 },
  { language: "ja", from: "NotoSansJP[wght].ttf", to: "NotoSansJP-ja.woff2", weight: 900 },
  { language: "zh", from: "NotoSansSC[wght].ttf", to: "NotoSansSC-zh.woff2", weight: 900 },
  { language: "ko", from: "NotoSansKR[wght].ttf", to: "NotoSansKR-ko.woff2", weight: 900 },
];

/**
 * The last of the characters Black Ops One writes itself: the letters, digits and signs of European
 * languages.
 */
const LAST_OWN = "\u024F";

/**
 * Finds a file of the project.
 *
 * @param {string} path Its path from the project's root
 * @returns {URL} Where it is
 */
function at(path) {
  return new URL(`../../${path}`, import.meta.url);
}

/**
 * Cuts every font, and lists what each has.
 *
 * @returns {Promise<void>} When they're written
 */
async function cutFonts() {
  const letters = {};

  for (const { language, from, to, weight } of FONTS) {
    const said = Object.values(JSON.parse(await readFile(at(`src/languages/${language}.json`), "utf8"))).join("");
    const text = [...new Set(said)].filter(character => character > LAST_OWN).toSorted().join("");
    const cut = await subsetFont(await readFile(at(`art-sources/fonts/${encodeURIComponent(from)}`)), text, {
      targetFormat: "woff2",
      noHinting: true,
      variationAxes: { wght: weight },
    });

    await writeFile(at(`assets/fonts/${to}`), cut);
    letters[language] = text;
    console.warn(`${to}: ${text.length} characters, ${Math.round(cut.length / 1024)} KB`);
  }

  await writeFile(at("assets/fonts/letters.json"), `${JSON.stringify(letters, null, 2)}\n`);
}

void cutFonts();
