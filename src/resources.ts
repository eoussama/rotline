import { ImageSource, Loader } from "excalibur";

import heroSheetUrl from "../assets/gui/actors/hero/base.png";



/**
 * Every resource the game loads before it starts.
 */
export const Resources = {
  hero: new ImageSource(heroSheetUrl),
} as const;

/**
 * Creates the loader for every resource, shown until the player presses play.
 *
 * @returns The loader
 */
export function createLoader(): Loader {
  return new Loader(Object.values(Resources));
}
