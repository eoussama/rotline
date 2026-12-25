import type { TNullable } from "@eoussama/core";
import type { TPoolKind } from "../core/hazards";
import type { TBlast } from "./weapons";

import { t } from "../core/words";



/**
 * The barrels that do something when they burst, and the fire hydrants on the curbs, which take
 * a few hits first. A plain gray barrel holds nothing, and is a prop like any other.
 */
export type TBarrelId = "explosive" | "sticky" | "acid" | "fuel" | "frost" | "hydrant";

/**
 * A barrel: what it's called, the prop it's drawn with, the color of its broken bits, the blast it goes
 * up in, if it does, and what it spills over the ground when it bursts: how far, in world units, and for
 * how many seconds.
 */
export interface TBarrel {
  readonly name: string;
  /** Whether it's bolted to the ground, so no one carries it off, and made of iron, so it wears down before it bursts */
  readonly fixed?: boolean;
  readonly prop: string;
  readonly chips: string;
  readonly blast?: TBlast;
  readonly spill: TNullable<{ readonly kind: TPoolKind; readonly radius: number; readonly life: number }>;
}

/**
 * Every barrel. Each has a color of its own, so the player knows what they're shooting at. Fire doesn't take in
 * the rain, so fuel goes up in a blast besides, smaller than an explosive barrel's.
 */
export const BARRELS: Readonly<Record<TBarrelId, TBarrel>> = {
  explosive: { name: t("explosive barrel"), prop: "barrel-explosive", chips: "#a32a22", blast: { radius: 80, damage: 12, playerDamage: 30 }, spill: null },
  sticky: { name: t("glue barrel"), prop: "barrel", chips: "#3d5f86", spill: { kind: "glue", radius: 66, life: 16 } },
  acid: { name: t("acid barrel"), prop: "barrel-acid", chips: "#4c8a2a", spill: { kind: "acid", radius: 56, life: 9 } },
  fuel: { name: t("fuel barrel"), prop: "barrel-fuel", chips: "#d96a1a", blast: { radius: 66, damage: 5, playerDamage: 16 }, spill: { kind: "fire", radius: 60, life: 8 } },
  frost: { name: t("coolant barrel"), prop: "barrel-frost", chips: "#c9d8e2", spill: { kind: "frost", radius: 74, life: 6 } },
  hydrant: { name: t("fire hydrant"), fixed: true, prop: "hydrant", chips: "#8f2a2e", spill: { kind: "water", radius: 128, life: 10 } },
};
