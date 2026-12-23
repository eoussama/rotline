import { t } from "../core/words";



/**
 * Every power-up a kill can drop.
 */
export type TPowerUpId = "doublePoints" | "instakill" | "maxAmmo" | "nuke";

/**
 * A power-up and how long it lasts.
 */
export interface TPowerUpSpec {
  readonly id: TPowerUpId;
  readonly name: string;
  /** Seconds it lasts, or 0 for one that works at once */
  readonly seconds: number;
  /** Its pickup and timer color */
  readonly color: string;
}

/**
 * Every power-up.
 */
export const POWER_UPS: Readonly<Record<TPowerUpId, TPowerUpSpec>> = {
  doublePoints: { id: "doublePoints", name: t("Double points"), seconds: 30, color: "#ffd84a" },
  instakill: { id: "instakill", name: t("Instakill"), seconds: 30, color: "#e0443a" },
  maxAmmo: { id: "maxAmmo", name: t("Max ammo"), seconds: 0, color: "#4fb3ff" },
  nuke: { id: "nuke", name: t("Nuke"), seconds: 0, color: "#ff7a3d" },
};

/**
 * Every power-up's id, in a fixed order.
 */
export const POWER_UP_IDS = Object.keys(POWER_UPS) as readonly TPowerUpId[];
