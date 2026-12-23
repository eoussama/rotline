import type { TNullable } from "@eoussama/core";
import type { TGunBase, TGunId } from "./weapons";

import { t } from "../core/words";
import { tierAt } from "./tiers";



/**
 * A part fitted to a gun as it climbs the tiers.
 */
export type TGunPart = "light" | "silencer" | "scope" | "grip" | "stock" | "legs" | "bayonet";

/**
 * A part: what it's called, what it does, and how.
 */
export interface TGunPartSpec {
  readonly name: string;
  readonly description: string;
  /** How it changes the gun's stats, after its upgrades */
  readonly apply?: (stats: TGunBase) => Partial<TGunBase>;
  /** Multiplies the damage of melee hits while the gun is in hand */
  readonly melee?: number;
  /** Multiplies how far the player sees in a dark round while the gun is in hand */
  readonly sight?: number;
}

/**
 * The parts. Each does a little, on top of what its tier does already: enough to be glad of, not
 * enough to need.
 */
export const GUN_PARTS: Readonly<Record<TGunPart, TGunPartSpec>> = {
  light: {
    name: t("Flashlight"),
    description: t("see farther in dark rounds"),
    sight: 1.3,
  },
  silencer: {
    name: t("Silencer"),
    description: t("hits 5% harder"),
    apply: stats => ({ damage: stats.damage * 1.05 }),
  },
  scope: {
    name: t("Scope"),
    description: t("15% truer shots"),
    apply: stats => ({ spread: stats.spread * 0.85 }),
  },
  grip: {
    name: t("Foregrip"),
    description: t("20% less recoil"),
    apply: stats => ({ recoil: stats.recoil * 0.8 }),
  },
  stock: {
    name: t("Stock"),
    description: t("reloads 8% faster"),
    apply: stats => ({ reloadTime: stats.reloadTime * 0.92 }),
  },
  legs: {
    name: t("Bipod"),
    description: t("steadier under long fire"),
    apply: stats => ({ maxRecoil: stats.maxRecoil * 0.7 }),
  },
  bayonet: {
    name: t("Bayonet"),
    description: t("melee hits 20% harder"),
    melee: 1.2,
  },
};

/**
 * The tiers a gun can change its look at, by the tier's number: a leap past steel each.
 */
const LOOK_TIERS = { bronze: 1, silver: 2, gold: 3, rot: 4, blood: 5 } as const;

/**
 * A look's name: the tier it comes at, or the gun's evolved form.
 */
export type TLookName = keyof typeof LOOK_TIERS | "evolved";

/**
 * A look a gun has: its name, which its art is baked under, and the parts fitted to it.
 */
export interface TGunLook {
  readonly name: TLookName;
  readonly parts: readonly TGunPart[];
}

/**
 * The looks guns take on as they climb the tiers, each with the parts it has by then: a new model
 * at some tiers, and the most imposing one once evolved. A gun never loses a part. Between looks,
 * and for guns with none, only the tier's tint changes.
 */
export const GUN_LOOKS: Readonly<Partial<Record<TGunId, readonly TGunLook[]>>> = {
  pistol: [
    { name: "bronze", parts: ["light"] },
    { name: "silver", parts: ["light"] },
    { name: "gold", parts: ["light", "silencer"] },
    { name: "rot", parts: ["light", "silencer"] },
    { name: "blood", parts: ["light", "silencer"] },
    { name: "evolved", parts: ["light", "silencer", "scope"] },
  ],
  revolver: [
    { name: "bronze", parts: [] },
    { name: "silver", parts: ["scope"] },
    { name: "gold", parts: ["scope"] },
    { name: "evolved", parts: ["scope", "bayonet"] },
  ],
  sawedOff: [
    { name: "silver", parts: ["light"] },
    { name: "evolved", parts: ["light", "bayonet"] },
  ],
  shotgun: [
    { name: "bronze", parts: ["light"] },
    { name: "silver", parts: ["light"] },
    { name: "gold", parts: ["light", "bayonet"] },
    { name: "evolved", parts: ["light", "bayonet", "scope"] },
  ],
  smg: [
    { name: "bronze", parts: ["stock"] },
    { name: "silver", parts: ["stock", "silencer"] },
    { name: "gold", parts: ["stock", "silencer", "grip"] },
    { name: "evolved", parts: ["stock", "silencer", "grip", "light"] },
  ],
  rifle: [
    { name: "bronze", parts: ["stock"] },
    { name: "silver", parts: ["stock", "grip"] },
    { name: "gold", parts: ["stock", "grip", "bayonet"] },
    { name: "rot", parts: ["stock", "grip", "bayonet"] },
    { name: "evolved", parts: ["stock", "grip", "bayonet", "scope"] },
  ],
  burstRifle: [
    { name: "bronze", parts: ["scope"] },
    { name: "silver", parts: ["scope", "grip"] },
    { name: "evolved", parts: ["scope", "grip", "silencer"] },
  ],
  sniper: [
    { name: "bronze", parts: ["silencer"] },
    { name: "silver", parts: ["silencer"] },
    { name: "gold", parts: ["silencer", "legs"] },
    { name: "evolved", parts: ["silencer", "legs"] },
  ],
  machineGun: [
    { name: "silver", parts: ["legs"] },
    { name: "evolved", parts: ["legs", "scope"] },
  ],
};

/**
 * Finds the look a gun has at a level: its evolved one once evolved, else that of the last tier it
 * has reached that has one.
 *
 * @param id The gun
 * @param level Its level
 * @param evolved Whether it has evolved
 * @returns The look, or `null` for the gun as it's bought
 */
export function gunLook(id: TGunId, level: number, evolved: boolean): TNullable<TGunLook> {
  const tier = tierAt(level);

  return GUN_LOOKS[id]?.findLast(({ name }) => (name === "evolved" ? evolved : LOOK_TIERS[name] <= tier)) ?? null;
}

/**
 * Lists the parts fitted to a gun at a level.
 *
 * @param id The gun
 * @param level Its level
 * @param evolved Whether it has evolved
 * @returns The parts
 */
export function gunParts(id: TGunId, level: number, evolved: boolean): readonly TGunPart[] {
  return gunLook(id, level, evolved)?.parts ?? [];
}
