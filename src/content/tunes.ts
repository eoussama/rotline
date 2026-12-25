import { t } from "../core/words";



/**
 * What a repair station can build into a car, a rank at a time.
 */
export type TTuneId = "engine" | "tires" | "plating" | "tank" | "ram" | "shock";

/**
 * Something a repair station builds into a car: its name, what it does, and what its card says it changes.
 */
export interface TTune {
  readonly name: string;
  readonly description: string;
  readonly changes: string;
}

/**
 * What else a repair station does for a car: its name, and what it does.
 */
export const SERVICES: Readonly<Record<"fix" | "fill", Pick<TTune, "description" | "name">>> = {
  fix: { name: t("Repair"), description: t("Good as new, down to the last bullet hole") },
  fill: { name: t("Fill the tank"), description: t("Gas up to the brim") },
};

/**
 * How many ranks each has.
 */
export const TUNE_RANKS = 3;

/**
 * Everything a repair station builds into cars.
 */
export const TUNES: Readonly<Record<TTuneId, TTune>> = {
  engine: { name: t("Tuned engine"), description: t("Goes faster, and gets there sooner"), changes: t("Top speed") },
  tires: { name: t("Gripping tires"), description: t("Holds the road, turns tighter and stops sooner"), changes: t("Grip") },
  plating: { name: t("Reinforced frame"), description: t("Takes more before it smokes, burns and blows up"), changes: t("Toughness") },
  tank: { name: t("Bigger tank"), description: t("Goes farther before it runs dry"), changes: t("Range") },
  ram: { name: t("Ram bar"), description: t("Hits zombies harder, and wears less as it does"), changes: t("Ramming") },
  shock: { name: t("Shock hull"), description: t("Shocks zombies that beat on it as you drive, and throws them back"), changes: t("Charges in") },
};

/**
 * Every one of them, by name.
 */
export const TUNE_IDS = Object.keys(TUNES) as readonly TTuneId[];

/**
 * How much each rank changes: a faster, harder pulling engine, tires that grip, turn and brake better, how much more
 * the car takes, how much farther a tank goes, and how much harder it rams.
 */
export const TUNE_EFFECTS = {
  engine: { top: 0.07, pull: 0.12 },
  tires: { grip: 0.15, turn: 0.05, brake: 0.1 },
  plating: 0.25,
  tank: 0.35,
  ram: 0.25,
} as const;

/**
 * How a car's shock hull hits by its rank: seconds it takes to charge again, how far it reaches past the car's middle,
 * how hard it hits, in pistol hits, and how hard it throws.
 */
export const SHOCK_HULL: readonly { readonly every: number; readonly radius: number; readonly damage: number; readonly push: number }[] = [
  { every: 8, radius: 120, damage: 2, push: 700 },
  { every: 6, radius: 130, damage: 3, push: 800 },
  { every: 4, radius: 140, damage: 4, push: 900 },
];
