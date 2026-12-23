import type { TBlast } from "./weapons";
import { t } from "../core/words";



/**
 * The explosives the player carries: grenades thrown at the aim, and sensor bombs planted at
 * their feet that go off when a zombie steps near.
 */
export type TExplosive = "grenade" | "mine";

/**
 * An explosive: its name, one and many; its burst; how many the player starts with and carries at
 * most; and what a stand charges to fill the player up on them, and the score it opens at.
 */
export interface TExplosiveSpec {
  readonly name: string;
  readonly plural: string;
  readonly blast: TBlast;
  readonly start: number;
  readonly most: number;
  readonly price: number;
  readonly scoreGate: number;
}

/**
 * Every explosive the player carries.
 */
export const EXPLOSIVES: Readonly<Record<TExplosive, TExplosiveSpec>> = {
  grenade: { name: t("Grenade"), plural: t("Grenades"), blast: { radius: 85, damage: 14, playerDamage: 30 }, start: 2, most: 4, price: 350, scoreGate: 600 },
  mine: { name: t("Sensor bomb"), plural: t("Sensor bombs"), blast: { radius: 78, damage: 18, playerDamage: 30 }, start: 1, most: 3, price: 450, scoreGate: 900 },
};

/**
 * Every explosive, in the order they're shown.
 */
export const EXPLOSIVE_KINDS: readonly TExplosive[] = ["grenade", "mine"];

/**
 * How a grenade flies and lies: seconds on its fuse once it lands, how fast it crosses the ground,
 * how high it arcs, and the nearest and farthest it lands.
 */
export const GRENADE_THROW = { fuse: 1.1, speed: 320, peak: 34, range: { least: 40, most: 230 } } as const;

/**
 * How a sensor bomb waits: seconds before it arms, and how near a zombie's feet must come to set
 * it off.
 */
export const MINE_SENSOR = { arm: 1, trigger: 22 } as const;

/**
 * How high a launcher's shell arcs.
 */
export const SHELL_PEAK = 26;
