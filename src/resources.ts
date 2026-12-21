import type { Loadable } from "excalibur";
import type { TGoreSheet } from "./art/gore";
import type { TSheetData } from "./art/sheet";

import type { TSurvivorId } from "./content/survivors";
import type { TGunId, TMeleeId } from "./content/weapons";
import type { LoadingScreen } from "./ui/loading";
import { invariant } from "@eoussama/core";

import { ImageSource } from "excalibur";

import goreSheet from "../assets/baked/gore.json";
import goreUrl from "../assets/baked/gore.png";
import survivorBodySheet from "../assets/baked/survivor-body.json";
import survivorBodyUrl from "../assets/baked/survivor-body.webp";
import { Atlas } from "./art/atlas";
import { DISPLAY_FAMILY } from "./art/plaque";
import { SURVIVORS } from "./content/survivors";
import { GUNS, MELEE } from "./content/weapons";
import { recordOf } from "./core/record";
import { ScreenLoader } from "./ui/loading";



/**
 * Every weapon, gun or melee.
 */
export type TWeaponId = TGunId | TMeleeId;

/**
 * Every weapon, in a fixed order.
 */
export const WEAPON_IDS = [...Object.keys(GUNS), ...Object.keys(MELEE)] as readonly TWeaponId[];

/**
 * The baked weapon files, found by name: `weapon-<id>` layers with their layouts, and
 * `icon-<id>` icons.
 */
const layerImages = import.meta.glob<string>("../assets/baked/weapon-*.webp", { eager: true, query: "?url", import: "default" });
const layerSheets = import.meta.glob<TSheetData>("../assets/baked/weapon-*.json", { eager: true, import: "default" });
const creatureImages = import.meta.glob<string>(["../assets/baked/zombie-*.webp", "../assets/baked/dog-*.webp"], { eager: true, query: "?url", import: "default" });
const creatureSheets = import.meta.glob<TSheetData>(["../assets/baked/zombie-*.json", "../assets/baked/dog-*.json"], { eager: true, import: "default" });
const survivorImages = import.meta.glob<string>("../assets/baked/survivor-body-*.webp", { eager: true, query: "?url", import: "default" });
const survivorSheets = import.meta.glob<TSheetData>("../assets/baked/survivor-body-*.json", { eager: true, import: "default" });
const portraitImages = import.meta.glob<string>("../assets/baked/portrait-*.png", { eager: true, query: "?url", import: "default" });
const iconImages = import.meta.glob<string>(["../assets/baked/icon-*.png", "!../assets/baked/icon-portrait.png"], { eager: true, query: "?url", import: "default" });
const fxFiles = import.meta.glob<string>("../assets/fx/*.png", { eager: true, query: "?url", import: "default" });

/**
 * Gets an effect image from Kenney's particle pack, scaled and colored for the game.
 *
 * @param name The file name, without its extension
 * @returns The image
 */
function fxImage(name: string): ImageSource {
  const url = fxFiles[`../assets/fx/${name}.png`];

  invariant(url !== undefined, `The effect image ${name} is missing from assets/fx`);

  return new ImageSource(url);
}

/**
 * Loads a numbered set of effect images, such as `muzzle-1` to `muzzle-5`.
 *
 * @param name The name before the number
 * @param count How many there are
 * @returns The images
 */
function fxSet(name: string, count: number): readonly ImageSource[] {
  return Array.from({ length: count }, (_, index) => fxImage(`${name}-${index + 1}`));
}

/**
 * Gets a baked file for a weapon.
 *
 * @param files The files found
 * @param name The file name, such as `weapon-smg.webp`
 * @returns The file's value
 */
function baked<T>(files: Readonly<Record<string, T>>, name: string): T {
  const file = files[`../assets/baked/${name}`];

  invariant(file !== undefined, `The baked file ${name} is missing; rebake with the sprite baker`);

  return file;
}

/**
 * Builds a record with one entry per weapon.
 *
 * @param build Builds a weapon's entry
 * @returns The record
 */
export function perWeapon<T>(build: (id: TWeaponId) => T): Readonly<Record<TWeaponId, T>> {
  return recordOf(WEAPON_IDS, build);
}

/**
 * The baked creature sheets: zombies of every kind, and the hound.
 */
export type TCreatureSheet = "zombie-basic" | "zombie-chubby" | "zombie-ribcage" | "zombie-brute" | "dog-shepherd";

/**
 * Every creature sheet, in a fixed order.
 */
const CREATURE_SHEETS: readonly TCreatureSheet[] = ["zombie-basic", "zombie-chubby", "zombie-ribcage", "zombie-brute", "dog-shepherd"];

/**
 * Builds a record with one entry per creature sheet.
 *
 * @param build Builds a sheet's entry
 * @returns The record
 */
function perCreature<T>(build: (name: TCreatureSheet) => T): Readonly<Record<TCreatureSheet, T>> {
  return recordOf(CREATURE_SHEETS, build);
}

/**
 * The weapon icons' addresses, for the HUD.
 */
export const IconUrls = perWeapon(id => baked(iconImages, `icon-${id}.png`));

/**
 * Every image the game loads before it starts.
 */
export const Resources = {
  survivorBody: new ImageSource(survivorBodyUrl),
  creatures: perCreature(name => new ImageSource(baked(creatureImages, `${name}.webp`))),
  weaponLayers: perWeapon(id => new ImageSource(baked(layerImages, `weapon-${id}.webp`))),
  icons: perWeapon(id => new ImageSource(IconUrls[id])),
  /** Heads, limbs, flesh and bone torn off zombies, cut from their models and baked */
  gore: new ImageSource(goreUrl),
  /** Pools of blood, baked with the map's props, for the ground under fallen zombies */
  blood: [1, 2].map(index => new ImageSource(`${import.meta.env.BASE_URL}maps/art/props/blood-${index}.png`)),
  /** Effects: melee swipes, muzzle flashes, smoke, blast marks and glints */
  fx: {
    slash: fxImage("slash"),
    thrust: fxImage("thrust"),
    flare: fxImage("flare"),
    muzzles: fxSet("muzzle", 5),
    smoke: fxImage("smoke"),
    cloud: fxImage("cloud"),
    scorches: fxSet("scorch", 3),
  },
} as const;

/**
 * Every survivor, in the order they're shown.
 */
const SURVIVOR_IDS = Object.keys(SURVIVORS) as readonly TSurvivorId[];

/**
 * Each survivor's body sheet. Sam's loads with everything else; the others only once picked, so
 * the game starts no heavier for them.
 */
export const SurvivorBodies: Readonly<Record<TSurvivorId, ImageSource>> = recordOf(SURVIVOR_IDS, id => (id === "sam" ? Resources.survivorBody : new ImageSource(baked(survivorImages, `survivor-body-${id}.webp`))));

/**
 * The layouts of each survivor's body sheet.
 */
export const SurvivorSheets: Readonly<Record<TSurvivorId, TSheetData>> = recordOf(SURVIVOR_IDS, id => (id === "sam" ? survivorBodySheet as TSheetData : baked(survivorSheets, `survivor-body-${id}.json`)));

/**
 * Each survivor's close-up, for the HUD and the screen they're picked on.
 */
export const PortraitUrls: Readonly<Record<TSurvivorId, string>> = recordOf(SURVIVOR_IDS, id => baked(portraitImages, id === "sam" ? "portrait-survivor.png" : `portrait-${id}.png`));

/**
 * Loads a survivor's body sheet, if it isn't already.
 *
 * @param id The survivor
 * @returns When it's ready
 */
export async function loadSurvivor(id: TSurvivorId): Promise<void> {
  const image = SurvivorBodies[id];

  if (!image.isLoaded) {
    await image.load();
  }
}

/**
 * The layouts of the baked sprite sheets, saved by the sprite baker next to their images.
 */
export const Sheets = {
  survivorBody: survivorBodySheet as TSheetData,
  gore: goreSheet as TGoreSheet,
  creatures: perCreature(name => baked(creatureSheets, `${name}.json`)),
  weaponLayers: perWeapon(id => baked(layerSheets, `weapon-${id}.json`)),
} as const;

/**
 * The map art: the props and street pieces the town is built from, baked by the sprite baker and
 * served from `public/maps/`.
 */
export const Art = new Atlas(`${import.meta.env.BASE_URL}maps/`);

/**
 * Waits for the display font the stylesheet declares, so signs painted once on canvases never
 * keep a fallback face. Missing the font only means falling back, so it never fails the load.
 */
class FontReady implements Loadable<boolean> {
  data = false;

  get isLoaded(): boolean {
    return this.data;
  }

  async load(): Promise<boolean> {
    await document.fonts.load(`16px "${DISPLAY_FAMILY}"`).catch(() => []);
    this.data = true;

    return true;
  }
}

/**
 * Creates the loader for every image, the map art and the display font, shown on the loading
 * screen. It goes straight to the title screen when done.
 *
 * @param screen The loading screen
 * @returns The loader
 */
export function createLoader(screen: LoadingScreen): ScreenLoader {
  return new ScreenLoader([
    Resources.survivorBody,
    ...Object.values(Resources.creatures),
    ...Object.values(Resources.weaponLayers),
    ...Object.values(Resources.icons),
    ...Resources.blood,
    Resources.gore,
    Resources.fx.slash,
    Resources.fx.thrust,
    Resources.fx.flare,
    ...Resources.fx.muzzles,
    Resources.fx.smoke,
    Resources.fx.cloud,
    ...Resources.fx.scorches,
    Art,
    new FontReady(),
  ], Art, screen);
}
