import type { TSheetData } from "./art/sheet";
import type { TGunId, TMeleeId } from "./content/weapons";

import { invariant } from "@eoussama/core";
import { TiledResource } from "@excaliburjs/plugin-tiled";
import { ImageSource, Loader } from "excalibur";

import survivorBodySheet from "../assets/baked/survivor-body.json";
import survivorBodyUrl from "../assets/baked/survivor-body.webp";
import { GUNS, MELEE } from "./content/weapons";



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
const iconImages = import.meta.glob<string>(["../assets/baked/icon-*.png", "!../assets/baked/icon-portrait.png"], { eager: true, query: "?url", import: "default" });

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
  return Object.fromEntries(WEAPON_IDS.map(id => [id, build(id)])) as Record<TWeaponId, T>;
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
  return Object.fromEntries(CREATURE_SHEETS.map(name => [name, build(name)])) as Record<TCreatureSheet, T>;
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
  /** Pools of blood, baked with the map's props, for the ground under fallen zombies */
  blood: [1, 2].map(index => new ImageSource(`${import.meta.env.BASE_URL}maps/art/props/blood-${index}.png`)),
} as const;

/**
 * The layouts of the baked sprite sheets, saved by the sprite baker next to their images.
 */
export const Sheets = {
  survivorBody: survivorBodySheet as TSheetData,
  creatures: perCreature(name => baked(creatureSheets, `${name}.json`)),
  weaponLayers: perWeapon(id => baked(layerSheets, `weapon-${id}.json`)),
} as const;

/**
 * The maps, made in Tiled and served as-is from `public/maps/`, since they refer to their
 * tilesets and images by relative path. The plugin only loads and draws them: the game reads
 * the map data itself, so the plugin's colliders and camera control stay off.
 */
export const Maps = {
  town: new TiledResource(`${import.meta.env.BASE_URL}maps/town.tmj`, { useExcaliburWiring: false, useTilemapCameraStrategy: false }),
} as const;

/**
 * Creates the loader for every image and map. It goes straight to the title screen when done:
 * the title's Play button is the gesture browsers want before sound starts.
 *
 * @returns The loader
 */
export function createLoader(): Loader {
  const loader = new Loader([
    Resources.survivorBody,
    ...Object.values(Resources.creatures),
    ...Object.values(Resources.weaponLayers),
    ...Object.values(Resources.icons),
    ...Resources.blood,
    ...Object.values(Maps),
  ]);

  loader.suppressPlayButton = true;

  return loader;
}
