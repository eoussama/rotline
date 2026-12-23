import type { TLookName } from "../../src/content/gun-looks";
import type { TGunId } from "../../src/content/weapons";
import type { THeldArt } from "./kit";

import { ULTIMATE_GUNS } from "./kit";



/**
 * The art of a gun's looks (`src/content/gun-looks.ts`), by the look's name: the model it turns
 * into and the parts fitted to it.
 */
type TLookArt = Readonly<Partial<Record<TLookName, THeldArt>>>;

/**
 * Names a gun of the Ultimate Gun Pack.
 *
 * @param name Its file name, without its extension
 * @returns Its model
 */
function pack(name: string): string {
  return `${ULTIMATE_GUNS}/${name}.glb`;
}

/**
 * Every look a gun takes on past the one it's bought with. Guns grow a little with each, and parts
 * keep to where they'd really go: a flashlight under the barrel, a scope over the receiver.
 */
export const LOOK_ART: Readonly<Partial<Record<TGunId, TLookArt>>> = {
  pistol: {
    bronze: { model: pack("Pistol_1"), like: "Pistol", length: 0.8, parts: [{ part: "Flashlight", side: "bottom", at: 1.05, flip: true, size: 1.15 }] },
    silver: { model: pack("Pistol_2"), like: "Pistol", length: 0.82, parts: [{ part: "Flashlight", side: "bottom", at: 1.05, flip: true, size: 1.15 }] },
    gold: { model: pack("Pistol_5"), like: "Pistol", length: 0.84, parts: [{ part: "Flashlight", side: "bottom", at: 0.95, flip: true, size: 1.15 }, { part: "Silencer_Short", side: "muzzle" }] },
    rot: { model: pack("Pistol_3"), like: "Pistol", length: 0.86, parts: [{ part: "Flashlight", side: "bottom", at: 1.0, flip: true, size: 1.15 }, { part: "Silencer_Short", side: "muzzle" }] },
    blood: { model: pack("Pistol_4"), like: "Pistol", length: 0.92, parts: [{ part: "Flashlight", side: "bottom", at: 1.05, flip: true, size: 1.15 }, { part: "Silencer_Short", side: "muzzle" }] },
    evolved: { model: pack("Pistol_6"), like: "Pistol", length: 1.08, parts: [{ part: "Flashlight", side: "bottom", at: 1.3, flip: true, size: 1.15 }, { part: "Silencer_1", side: "muzzle", size: 0.7 }, { part: "Scope_2", side: "top", at: 0.75, size: 0.6 }] },
  },
  revolver: {
    bronze: { model: pack("Revolver_4"), like: "Pistol", length: 0.88 },
    silver: { model: pack("Revolver_1"), like: "Pistol", length: 0.98, parts: [{ part: "Scope_2", side: "top", at: 0.75, size: 0.65 }] },
    gold: { model: pack("Revolver_5"), like: "Pistol", length: 1.02, parts: [{ part: "Scope_2", side: "top", at: 0.7, size: 0.65 }] },
    evolved: { model: pack("Revolver_3"), like: "Pistol", length: 1.12, parts: [{ part: "Scope_2", side: "top", at: 0.75, size: 0.7 }, { part: "Bayonet_2", side: "bottom", at: 1.3, off: 0.08 }] },
  },
  sawedOff: {
    silver: { model: pack("Shotgun_SawedOff"), like: "Shotgun", length: 1.08, parts: [{ part: "Flashlight", side: "bottom", at: 2.95, flip: true, size: 1.3 }] },
    evolved: { model: pack("Shotgun_ShortStock"), like: "Shotgun", length: 1.28, parts: [{ part: "Flashlight", side: "top", at: 3.3, size: 1.3 }, { part: "Bayonet_2", side: "bottom", at: 3.75, off: 0.08, size: 1.2 }] },
  },
  shotgun: {
    bronze: { model: pack("Shotgun_4"), like: "Shotgun", length: 1.5, parts: [{ part: "Flashlight", side: "bottom", at: 3.0, flip: true, size: 1.5 }] },
    silver: { model: pack("Shotgun_3"), like: "Shotgun", length: 1.55, parts: [{ part: "Flashlight", side: "bottom", at: 3.4, flip: true, size: 1.5 }] },
    gold: { model: pack("Shotgun_2"), like: "Shotgun", length: 1.6, parts: [{ part: "Flashlight", side: "top", at: 3.4, size: 1.5 }, { part: "Bayonet_2", side: "bottom", at: 4.0, off: 0.08, size: 1.3 }] },
    evolved: { model: pack("Shotgun_1"), like: "Shotgun", length: 1.65, parts: [{ part: "Flashlight", side: "top", at: 3.1, size: 1.5 }, { part: "Bayonet_2", side: "bottom", at: 3.6, off: 0.08, size: 1.4 }, { part: "Scope_3", side: "top", at: 0.6 }] },
  },
  smg: {
    bronze: { model: pack("SubmachineGun_4"), like: "SMG", length: 0.9, parts: [{ part: "Stock", side: "rear", up: 0.6 }] },
    silver: { model: pack("SubmachineGun_2"), like: "SMG", length: 1.3, parts: [{ part: "Silencer_3", side: "muzzle", size: 0.8 }] },
    gold: { model: pack("SubmachineGun_3"), like: "SMG", length: 1.3, parts: [{ part: "Silencer_3", side: "muzzle", size: 0.8 }] },
    evolved: { model: pack("SubmachineGun_5"), like: "SMG", length: 1.5, parts: [{ part: "Silencer_3", side: "muzzle", size: 0.8 }, { part: "Grip", side: "bottom", at: 1.9, off: 0.34 }, { part: "Flashlight", side: "top", at: 2.5, size: 1.2 }] },
  },
  rifle: {
    bronze: { model: pack("AssaultRifle_1"), like: "Rifle", length: 0.95, parts: [{ part: "Stock", side: "rear", up: 0.55 }] },
    silver: { model: pack("AssaultRifle_3"), like: "Rifle", length: 1.05, parts: [{ part: "Stock", side: "rear", up: 0.6 }, { part: "Grip", side: "bottom", at: 1.75, off: 0.34 }] },
    gold: { model: pack("AssaultRifle_4"), like: "Rifle", length: 1.55, parts: [{ part: "Grip", side: "bottom", at: 1.75, off: 0.34 }, { part: "Bayonet", side: "bottom", at: 3.3, off: 0.08, size: 1.2 }] },
    rot: { model: pack("AssaultRifle_2"), like: "Rifle", length: 1.58, parts: [{ part: "Grip", side: "bottom", at: 1.75, off: 0.34 }, { part: "Bayonet", side: "bottom", at: 3.3, off: 0.08, size: 1.2 }] },
    evolved: { model: pack("AssaultRifle_5"), like: "Rifle", length: 1.62, parts: [{ part: "Grip", side: "bottom", at: 1.75, off: 0.34 }, { part: "Bayonet", side: "bottom", at: 3.3, off: 0.08, size: 1.3 }, { part: "Scope_3", side: "top", at: 0.4 }] },
  },
  burstRifle: {
    bronze: { model: pack("AssaultRifle2_4"), like: "Rifle", length: 1.2, parts: [{ part: "Scope_1", side: "top", at: 0.35, size: 0.75 }] },
    silver: { model: pack("AssaultRifle2_2"), like: "Rifle", length: 1.5, parts: [{ part: "Scope_1", side: "top", at: 0.7, size: 0.85 }, { part: "Grip", side: "bottom", at: 1.7, off: 0.34 }] },
    evolved: { model: pack("AssaultRifle2_1"), like: "Rifle", length: 1.6, parts: [{ part: "Scope_1", side: "top", at: 0.5, size: 0.9 }, { part: "Grip", side: "bottom", at: 1.8, off: 0.34 }, { part: "Silencer_2", side: "muzzle", size: 0.8 }] },
  },
  sniper: {
    bronze: { model: pack("SniperRifle_6"), like: "Rifle", length: 1.65, parts: [{ part: "Silencer_long", side: "muzzle", size: 0.75 }] },
    silver: { model: pack("SniperRifle_4"), like: "Rifle", length: 1.65, parts: [{ part: "Silencer_long", side: "muzzle", size: 0.8 }] },
    gold: { model: pack("SniperRifle_3"), like: "Rifle", length: 1.75, parts: [{ part: "Silencer_long", side: "muzzle", size: 0.8 }, { part: "Bipod", side: "bottom", at: 1.9, turn: 82 }] },
    evolved: { model: pack("SniperRifle_5"), like: "Rifle", length: 1.75, parts: [{ part: "Silencer_long", side: "muzzle", size: 0.8 }] },
  },
  machineGun: {
    silver: { model: pack("Bullpup_2"), like: "Rifle", length: 1.5, parts: [{ part: "Tripod", side: "bottom", at: 0.95, turn: 88, size: 0.9 }] },
    evolved: { model: pack("Bullpup_1"), like: "Rifle", length: 1.85, parts: [{ part: "Tripod", side: "bottom", at: 0.95, turn: 88, size: 0.95 }, { part: "Scope_3", side: "top", at: 0.3, size: 0.9 }] },
  },
};

/**
 * Every look's art in one list, with the name it's baked under, such as `pistol-gold`.
 */
export const LOOKS: readonly { readonly name: string; readonly art: THeldArt }[] = Object.entries(LOOK_ART)
  .flatMap(([gun, looks]) => Object.entries(looks).map(([look, art]) => ({ name: `${gun}-${look}`, art })));
