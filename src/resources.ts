import type { TSheetData } from "./art/sheet";

import { ImageSource, Loader } from "excalibur";

import survivorSamSheet from "../assets/baked/survivor-sam.json";
import survivorSamUrl from "../assets/baked/survivor-sam.webp";
import zombieBasicSheet from "../assets/baked/zombie-basic.json";
import zombieBasicUrl from "../assets/baked/zombie-basic.webp";
import zombieChubbySheet from "../assets/baked/zombie-chubby.json";
import zombieChubbyUrl from "../assets/baked/zombie-chubby.webp";



/**
 * Every image the game loads before it starts: baked character sheets. Sheets baked for later
 * phases are added here when the game first uses them.
 */
export const Resources = {
  survivor: new ImageSource(survivorSamUrl),
  zombieBasic: new ImageSource(zombieBasicUrl),
  zombieChubby: new ImageSource(zombieChubbyUrl),
} as const;

/**
 * The layouts of the baked sprite sheets, saved by the sprite baker next to their images.
 */
export const Sheets: Readonly<Record<keyof typeof Resources, TSheetData>> = {
  survivor: survivorSamSheet,
  zombieBasic: zombieBasicSheet,
  zombieChubby: zombieChubbySheet,
};

/**
 * Creates the loader for every resource, shown until the player presses play.
 *
 * @returns The loader
 */
export function createLoader(): Loader {
  return new Loader(Object.values(Resources));
}
