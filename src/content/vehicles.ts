import type { TCarBuild } from "../core/driving";
import type { TBlast } from "./weapons";

import { t } from "../core/words";



/**
 * The makes of cars there are about town.
 */
export type TVehicleId = "pickup" | "sports" | "truck";

/**
 * A spot on a car, in world units: over the ground from its middle, with its front along x, and how high up.
 */
export interface TCarSpot {
  readonly x: number;
  readonly y: number;
  readonly up: number;
}

/**
 * A part of a car's outside, in world units: how far along it goes, from its middle toward its front, how far to
 * either side, and how high it is, from its lowest to its highest.
 */
export interface TCarPanel {
  readonly from: number;
  readonly to: number;
  readonly aside: number;
  readonly low: number;
  readonly high: number;
}

/**
 * What a car's body is like: the flat panels on top of it and down its sides, which hide what's behind them, where its
 * engine is, which smokes and burns, where its exhaust comes out, and where whoever rides on it stands, with an animal
 * by them.
 */
export interface TCarBody {
  readonly tops: readonly TCarPanel[];
  readonly side: TCarPanel;
  readonly engine: TCarSpot;
  readonly exhaust: TCarSpot;
  readonly deck: readonly TCarSpot[];
  readonly pet: TCarSpot;
}

/**
 * A make of car: its name, what getting into it is offered as, at the wheel and to ride along, how much it takes, in
 * pistol hits, the blast it goes up in, how it drives, how high its engine sounds next to others, and its body.
 */
export interface TVehicle {
  readonly name: string;
  readonly drive: string;
  readonly ride: string;
  readonly health: number;
  readonly blast: TBlast;
  readonly build: TCarBuild;
  readonly note: number;
  readonly body: TCarBody;
}

/**
 * Every make. A bigger one takes more, and goes up in a bigger blast. The pickup drives the easiest, the sports car
 * goes the fastest and slides the most, and the truck is slow to get going and hard to stop, by anything in its way too.
 */
export const VEHICLES: Readonly<Record<TVehicleId, TVehicle>> = {
  pickup: {
    name: t("Pickup"),
    drive: t("Drive the pickup"),
    ride: t("Ride on the pickup"),
    health: 48,
    blast: { radius: 135, damage: 24, playerDamage: 50 },
    build: { size: { length: 124, width: 55 }, top: 390, reverse: 150, pull: 340, brake: 620, turn: 2.7, grip: 9, heft: 1 },
    note: 1,
    body: {
      tops: [{ from: 28, to: 54, aside: 20, low: 33, high: 33 }, { from: -2, to: 18, aside: 16, low: 44, high: 44 }],
      side: { from: -52, to: 52, aside: 27, low: 12, high: 28 },
      engine: { x: 32, y: 0, up: 26 },
      exhaust: { x: -62, y: 16, up: 6 },
      deck: [{ x: -26, y: -10, up: 17 }, { x: -40, y: 11, up: 17 }, { x: -48, y: -10, up: 17 }],
      pet: { x: -22, y: 12, up: 17 },
    },
  },
  sports: {
    name: t("Sports car"),
    drive: t("Drive the sports car"),
    ride: t("Ride on the sports car"),
    health: 36,
    blast: { radius: 125, damage: 20, playerDamage: 45 },
    build: { size: { length: 136, width: 64 }, top: 500, reverse: 170, pull: 460, brake: 720, turn: 3, grip: 7.5, heft: 0.8 },
    note: 1.24,
    body: {
      tops: [{ from: 28, to: 54, aside: 22, low: 29, high: 32 }, { from: -20, to: 4, aside: 16, low: 44, high: 44 }, { from: -56, to: -42, aside: 20, low: 31, high: 35 }],
      side: { from: -54, to: 54, aside: 31, low: 10, high: 26 },
      engine: { x: 36, y: 0, up: 25 },
      exhaust: { x: -66, y: 18, up: 5 },
      deck: [{ x: -14, y: 0, up: 44 }],
      pet: { x: -46, y: 0, up: 34 },
    },
  },
  truck: {
    name: t("Truck"),
    drive: t("Drive the truck"),
    ride: t("Ride on the truck"),
    health: 64,
    blast: { radius: 150, damage: 28, playerDamage: 55 },
    build: { size: { length: 126, width: 65 }, top: 320, reverse: 130, pull: 240, brake: 480, turn: 2.2, grip: 10, heft: 1.6 },
    note: 0.76,
    body: {
      tops: [{ from: 26, to: 42, aside: 22, low: 54, high: 54 }, { from: -54, to: 14, aside: 24, low: 64, high: 64 }],
      side: { from: -56, to: 48, aside: 32, low: 14, high: 52 },
      engine: { x: 48, y: 0, up: 34 },
      exhaust: { x: -63, y: 20, up: 6 },
      deck: [{ x: 4, y: -12, up: 64 }, { x: -18, y: 12, up: 64 }, { x: -40, y: -12, up: 64 }],
      pet: { x: 6, y: 13, up: 64 },
    },
  },
};

/**
 * Every make, by name. The town picks from them in this order, so a seed keeps its cars only while it stays.
 */
export const VEHICLE_IDS = Object.keys(VEHICLES) as readonly TVehicleId[];

/**
 * How many times more an armored car takes than a plain one of its make.
 */
export const ARMOR = 1.8;
