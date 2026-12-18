import type { TNonEmptyArray, TNullable } from "@eoussama/core";
import type { TCharacterSkin } from "./skin";

import { Resources, Sheets } from "../resources";
import { BakedSkin } from "./baked-skin";



/**
 * How large baked frames are drawn. Every sheet is baked at the same pixels per world unit, so
 * one scale fits all characters.
 */
const SCALE = 0.45;

/**
 * The survivor's skin.
 */
let survivor: TNullable<TCharacterSkin> = null;

/**
 * The zombie skins.
 */
let zombies: TNullable<TNonEmptyArray<TCharacterSkin>> = null;

/**
 * Gets the survivor's skin, shared by every player character.
 *
 * @returns The skin
 */
export function survivorSkin(): TCharacterSkin {
  survivor ??= new BakedSkin(Resources.survivor, Sheets.survivor, SCALE);

  return survivor;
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
