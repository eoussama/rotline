import type { TNullable } from "@eoussama/core";
import type { ImageSource } from "excalibur";

import { shelf } from "../fx/shelf";
import { loadCar } from "../resources";
import { LookSheet } from "./look-sheet";



/**
 * What's drawn for a car pointing one way: the car, and the shadow it casts.
 */
export type TCarLook = "body" | "shade";

/**
 * The sheets asked for so far, by the model's name: `null` for one on its way, or one that won't load. There's a frame
 * for each heading, evenly round over the ground from pointing right.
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
  const loaded = await loadCar(model);

  if (loaded) {
    sheets.set(model, { sheet: new LookSheet<TCarLook>(loaded.image, loaded.layout), image: loaded.image });
  }
  else {
    setTimeout(() => sheets.delete(model), RETRY_MS);
  }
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
