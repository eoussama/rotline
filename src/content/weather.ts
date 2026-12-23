/**
 * The weathers a town can have.
 */
export type TWeatherId = "clear" | "rain" | "storm" | "fog" | "night" | "ash";

/**
 * How a weather looks and sounds over the town, for the whole run. It changes nothing about the fight.
 */
export interface TWeatherSpec {
  readonly id: TWeatherId;
  /** How often a town has it, next to the others */
  readonly weight: number;
  /** How hard rain, drifting fog and falling ash show, from 0 to 1 */
  readonly rain: number;
  readonly fog: number;
  readonly ash: number;
  /** The color the air gives everything, and how much of it, from 0 to 1 */
  readonly air: string;
  readonly tint: number;
  /** How dark the town is past the player's own light, from 0 to 1 */
  readonly dark: number;
  /** Seconds between lightning, at random up to twice this, or `null` for none */
  readonly lightning: number | null;
  /** How loud each sound of it plays, from 0 to 1 */
  readonly sounds: Readonly<Record<TWeatherSound, number>>;
}

/**
 * The sounds weather is made of: rain, crickets at night, fire crackling and a low, hollow drone.
 */
export type TWeatherSound = "rain" | "crickets" | "crackle" | "drone";

/**
 * Describes a weather, over the usual clear one.
 *
 * @param spec What's different
 * @param sounds Its sounds
 * @returns The weather
 */
function weather(spec: Pick<TWeatherSpec, "id" | "weight"> & Partial<TWeatherSpec>, sounds: Partial<TWeatherSpec["sounds"]> = {}): TWeatherSpec {
  return { rain: 0, fog: 0, ash: 0, air: "#ffffff", tint: 0, dark: 0, lightning: null, ...spec, sounds: { rain: 0, crickets: 0, crackle: 0, drone: 0, ...sounds } };
}

/**
 * Every weather.
 */
export const WEATHERS: Readonly<Record<TWeatherId, TWeatherSpec>> = {
  clear: weather({ id: "clear", weight: 5 }),
  rain: weather({ id: "rain", weight: 3, rain: 0.7, air: "#9fb6cc", tint: 0.55, dark: 0.12 }, { rain: 0.7 }),
  storm: weather({ id: "storm", weight: 2, rain: 1, fog: 0.15, air: "#7f95b5", tint: 0.75, dark: 0.3, lightning: 9 }, { rain: 1, drone: 0.4 }),
  fog: weather({ id: "fog", weight: 2, fog: 0.8, air: "#b9c4bd", tint: 0.35 }, { drone: 0.9 }),
  night: weather({ id: "night", weight: 3, air: "#7387c9", tint: 0.7, dark: 0.36 }, { crickets: 0.8, drone: 0.2 }),
  ash: weather({ id: "ash", weight: 2, ash: 1, fog: 0.25, air: "#d9a884", tint: 0.6, dark: 0.1 }, { crackle: 0.9, drone: 0.5 }),
};
