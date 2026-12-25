import type { TNullable } from "@eoussama/core";
import type { TLookSheet } from "./look-sheet";

import { tryCatch } from "@eoussama/core";
import { ImageSource } from "excalibur";

import { shelf } from "../fx/shelf";
import { LookSheet } from "./look-sheet";



/**
 * What's drawn for a car pointing one way: the car, and the shadow it casts.
 */
export type TCarLook = "body" | "shade";

/**
 * Every make of car pointing every way it can be driven, `car-<make>`, with a frame for each heading, evenly round
 * over the ground from pointing right. Each loads only once someone is about to drive it, its layout too, so the game
 * starts no heavier for them.
 */
const images = import.meta.glob<string>("../../assets/baked/car-*.webp", { eager: true, query: "?url", import: "default" });
const layouts = import.meta.glob<TLookSheet<TCarLook>>("../../assets/baked/car-*.json", { import: "default" });

/**
 * The sheets asked for so far, by the model's name: `null` for one on its way, or one that won't load.
 */
const sheets = new Map<string, TNullable<{ readonly sheet: LookSheet<TCarLook>; readonly image: ImageSource }>>();

/**
 * How long to wait before asking again for one that didn't load, in milliseconds.
 */
const RETRY_MS = 4000;

/**
 * Loads a car's sheet.
 *
 * @param model The model's name
 * @returns When it's there, or won't be
 */
async function load(model: string): Promise<void> {
  const { [`../../assets/baked/${model}.webp`]: url } = images;
  const { [`../../assets/baked/${model}.json`]: layout } = layouts;

  if (url === undefined || !layout) {
    return;
  }

  const image = new ImageSource(url);
  const [, loaded] = await tryCatch(Promise.all([layout(), image.load()]));

  if (!loaded) {
    setTimeout(() => sheets.delete(model), RETRY_MS);

    return;
  }

  sheets.set(model, { sheet: new LookSheet<TCarLook>(image, loaded[0]), image });
}

/**
 * Gets a car's sheet, asking for it if it isn't there: any number of times, such as every frame until it is.
 *
 * @param model The model's name, such as `car-pickup`
 * @returns The sheet, or `null` until it can be drawn without a wait
 */
export function carSheet(model: string): TNullable<LookSheet<TCarLook>> {
  const found = sheets.get(model);

  if (found === undefined) {
    sheets.set(model, null);
    void load(model);
  }

  return found && shelf.want(found.image) ? found.sheet : null;
}
