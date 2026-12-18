import type { TNonEmptyArray, TNullable } from "@eoussama/core";
import type { TCharacterSkin } from "./skin";

import { perWeapon, Resources, Sheets } from "../resources";
import { BakedSkin } from "./baked-skin";
import { SheetFrames } from "./sheet-frames";
import { SurvivorSkin } from "./survivor-skin";



/**
 * How large baked frames are drawn. Every sheet is baked at the same pixels per world unit, so
 * one scale fits all characters.
 */
const SCALE = 0.45;

/**
 * The zombie skins, shared by every zombie.
 */
let zombies: TNullable<TNonEmptyArray<TCharacterSkin>> = null;

/**
 * Creates a survivor's skin. Each survivor needs its own, since the skin keeps their gear.
 *
 * @returns The skin
 */
export function createSurvivorSkin(): SurvivorSkin {
  return new SurvivorSkin(
    new SheetFrames(Resources.survivorBody, Sheets.survivorBody),
    perWeapon(id => new SheetFrames(Resources.weaponLayers[id], Sheets.weaponLayers[id])),
    SCALE,
  );
}

/**
 * Gets the zombie skins. Each zombie wears one of them, for variety.
 *
 * @returns The skins
 */
export function zombieSkins(): TNonEmptyArray<TCharacterSkin> {
  zombies ??= [
    new BakedSkin(Resources.zombieBasic, Sheets.zombieBasic, SCALE),
    new BakedSkin(Resources.zombieChubby, Sheets.zombieChubby, SCALE),
  ];

  return zombies;
}
