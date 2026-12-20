import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "./content/defenses";
import type { TModifierId } from "./content/modifiers";
import type { TModId } from "./content/mods";
import type { TPerkId } from "./content/perks";
import type { TGunId } from "./content/weapons";

import { DEFENSES } from "./content/defenses";
import { MODIFIERS } from "./content/modifiers";
import { MODS } from "./content/mods";
import { PERKS } from "./content/perks";
import { GUNS } from "./content/weapons";
import { SETTINGS } from "./settings";



/**
 * Testing switches read from the page address, such as `?zombies=200&invincible&rich&round=10`,
 * the town's seed, such as `?seed=rot`, a gun to start with, such as `?gun=launcher`, mods on it,
 * such as `?mods=explosive,chain`, perks to start with, such as `?perks=kickback,secondWind`,
 * defenses set down around the start, such as `?defenses=turret,spikes`, and a defense in hand,
 * such as `?hold=spikes`.
 */
export interface TDebugSwitches {
  /**
   * Endless mode: keep this many zombies alive, with no rounds. `null` plays rounds.
   */
  readonly zombies: TNullable<number>;
  /** Whether the player ignores damage */
  readonly invincible: boolean;
  /** Whether runs start with plenty of points: enough to open every station and buy everything */
  readonly rich: boolean;
  /** The round the run starts at, such as 10 for the first boss */
  readonly round: number;
  /** The seed every run's town grows from, such as `?seed=rot`, or `null` for the title's own */
  readonly seed: TNullable<string>;
  /** A gun every run starts with in hand, such as `?gun=railGun`, or `null` for the pistol alone */
  readonly gun: TNullable<TGunId>;
  /** Mods on the gun every run starts with in hand, such as `?mods=explosive,chain` */
  readonly mods: readonly TModId[];
  /** Perks every run starts with, such as `?perks=kickback,secondWind` */
  readonly perks: readonly TPerkId[];
  /** Defenses set down around the player as every run starts, such as `?defenses=turret,spikes` */
  readonly defenses: readonly TDefenseId[];
  /** A defense in the player's hands as every run starts, such as `?hold=spikes`, or `null` */
  readonly hold: TNullable<TDefenseId>;
  /** A round modifier every regular round comes with, such as `?modifier=bloodMoon`, or `null` for the usual dice */
  readonly modifier: TNullable<TModifierId>;
  /** Whether any switch that changes how a run plays is on, so the run counts toward no record or milestone */
  readonly testing: boolean;
}

/**
 * Reads a list of ids from a switch, such as `kickback,secondWind`, leaving out any unknown.
 *
 * @param value The switch's value, if it's there
 * @param known Every id it can name
 * @returns The ids it names, in their own order
 */
function listed<T extends string>(value: TNullable<string>, known: readonly T[]): T[] {
  const named = value?.split(",") ?? [];

  return known.filter(id => named.includes(id));
}

/**
 * Reads the testing switches from a query string.
 *
 * @param search The query string, such as `?zombies=200&invincible`
 * @returns The switches
 */
export function readDebugSwitches(search: string): TDebugSwitches {
  const params = new URLSearchParams(search);
  const requested = Number.parseInt(params.get("zombies") ?? "", 10);
  // A seed alone changes nothing but the town, which anyone can replay.
  const testing = [...params.keys()].some(key => key !== "seed");

  return {
    testing,
    zombies: Number.isFinite(requested) ? Math.min(Math.max(requested, 0), SETTINGS.endless.max) : null,
    invincible: params.has("invincible"),
    rich: params.has("rich"),
    round: Math.max(1, Number.parseInt(params.get("round") ?? "", 10) || 1),
    seed: params.get("seed")?.trim() || null,
    gun: Object.keys(GUNS).find(id => id === params.get("gun")) as TGunId | undefined ?? null,
    mods: listed(params.get("mods"), Object.keys(MODS) as TModId[]),
    perks: listed(params.get("perks"), Object.keys(PERKS) as TPerkId[]),
    defenses: listed(params.get("defenses"), Object.keys(DEFENSES) as TDefenseId[]),
    hold: listed(params.get("hold"), Object.keys(DEFENSES) as TDefenseId[])[0] ?? null,
    modifier: listed(params.get("modifier"), Object.keys(MODIFIERS) as TModifierId[])[0] ?? null,
  };
}

/**
 * The testing switches for this page.
 */
export const DEBUG: TDebugSwitches = readDebugSwitches(typeof window === "undefined" ? "" : window.location.search);
