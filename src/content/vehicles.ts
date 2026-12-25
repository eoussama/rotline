import type { TCarBuild } from "../core/driving";
import type { TBlast } from "./weapons";



/**
 * The makes of cars there are about town.
 */
export type TVehicleId = "pickup" | "sports" | "truck";

/**
 * A make of car: how much it takes, in pistol hits, the blast it goes up in, and how it drives.
 */
export interface TVehicle {
  readonly health: number;
  readonly blast: TBlast;
  readonly build: TCarBuild;
}

/**
 * Every make. A bigger one takes more, and goes up in a bigger blast. The pickup drives the easiest, the sports car
 * goes the fastest and slides the most, and the truck is slow to get going and hard to stop.
 */
export const VEHICLES: Readonly<Record<TVehicleId, TVehicle>> = {
  pickup: { health: 48, blast: { radius: 135, damage: 24, playerDamage: 50 }, build: { size: { length: 124, width: 55 }, top: 390, reverse: 150, pull: 340, brake: 620, turn: 2.7, grip: 9 } },
  sports: { health: 36, blast: { radius: 125, damage: 20, playerDamage: 45 }, build: { size: { length: 136, width: 64 }, top: 500, reverse: 170, pull: 460, brake: 720, turn: 3, grip: 7.5 } },
  truck: { health: 64, blast: { radius: 150, damage: 28, playerDamage: 55 }, build: { size: { length: 126, width: 65 }, top: 320, reverse: 130, pull: 240, brake: 480, turn: 2.2, grip: 10 } },
};

/**
 * Every make, by name. The town picks from them in this order, so a seed keeps its cars only while it stays.
 */
export const VEHICLE_IDS = Object.keys(VEHICLES) as readonly TVehicleId[];

/**
 * How many times more an armored car takes than a plain one of its make.
 */
export const ARMOR = 1.8;
