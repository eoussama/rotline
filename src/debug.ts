import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "./content/defenses";
import type { TModifierId } from "./content/modifiers";
import type { TModId } from "./content/mods";
import type { TPerkId } from "./content/perks";
import type { TGunId, TMeleeId } from "./content/weapons";
import type { TWeatherId } from "./content/weather";
import type { TZombieKind } from "./content/zombies";

import { DEFENSES } from "./content/defenses";
import { MODIFIERS } from "./content/modifiers";
import { MODS } from "./content/mods";
import { PERKS } from "./content/perks";
import { GUNS, MELEE } from "./content/weapons";
import { WEATHERS } from "./content/weather";
import { ZOMBIES } from "./content/zombies";
import { SETTINGS } from "./settings";



/**
 * Testing switches read from the page address, such as `?zombies=200&invincible&rich&round=10`,
 * the town's seed, such as `?seed=rot`, a gun to start with, such as `?gun=launcher`, mods on it,
 * such as `?mods=explosive,chain`, perks to start with, such as `?perks=kickback,secondWind`,
 * defenses set down around the start, such as `?defenses=turret,spikes`, and a defense in hand,
 * such as `?hold=spikes`. `?build` opens every make of wall, `?tips` shows every tip afresh, and `?testing`
 * changes nothing by itself.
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
  /** The seed the first run's town grows from, such as `?seed=rot`, or `null` for one of its own */
  readonly seed: TNullable<string>;
  /** A gun every run starts with in hand, such as `?gun=railGun`, or `null` for the pistol alone */
  readonly gun: TNullable<TGunId>;
  /** A melee weapon every run starts with, such as `?melee=chainsaw`, or `null` for the survivor's own */
  readonly melee: TNullable<TMeleeId>;
  /** Whether every run starts with the survivor's ability charged */
  readonly ability: boolean;
  /** The only kinds of zombie rounds bring, such as `?kinds=leaper,ember`, or none for the usual */
  readonly kinds: readonly TZombieKind[];
  /** Mods on the gun every run starts with in hand, such as `?mods=explosive,chain` */
  readonly mods: readonly TModId[];
  /** Perks every run starts with, such as `?perks=kickback,secondWind` */
  readonly perks: readonly TPerkId[];
  /** Defenses set down around the player as every run starts, such as `?defenses=turret,spikes` */
  readonly defenses: readonly TDefenseId[];
  /** A defense in the player's hands as every run starts, such as `?hold=spikes`, or `null` */
  readonly hold: TNullable<TDefenseId>;
  /** Whether every make of wall is open to build with, whatever the player unlocked */
  readonly build: boolean;
  /** Whether every tip shows as if none were learned; under any other switch none do */
  readonly tips: boolean;
  /** A round modifier every regular round comes with, such as `?modifier=bloodMoon`, or `null` for the usual dice */
  readonly modifier: TNullable<TModifierId>;
  /** The weather over the town, whatever its seed says */
  readonly weather: TNullable<TWeatherId>;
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
  const switches: Omit<TDebugSwitches, "seed" | "testing"> = {
    zombies: Number.isFinite(requested) ? Math.min(Math.max(requested, 0), SETTINGS.endless.max) : null,
    invincible: params.has("invincible"),
    rich: params.has("rich"),
    round: Math.max(1, Number.parseInt(params.get("round") ?? "", 10) || 1),
    gun: listed(params.get("gun"), Object.keys(GUNS) as TGunId[])[0] ?? null,
    melee: listed(params.get("melee"), Object.keys(MELEE) as TMeleeId[])[0] ?? null,
    ability: params.has("ability"),
    kinds: listed(params.get("kinds"), Object.keys(ZOMBIES) as TZombieKind[]),
    mods: listed(params.get("mods"), Object.keys(MODS) as TModId[]),
    perks: listed(params.get("perks"), Object.keys(PERKS) as TPerkId[]),
    defenses: listed(params.get("defenses"), Object.keys(DEFENSES) as TDefenseId[]),
    hold: listed(params.get("hold"), Object.keys(DEFENSES) as TDefenseId[])[0] ?? null,
    build: params.has("build"),
    tips: params.has("tips"),
    weather: listed(params.get("weather"), Object.keys(WEATHERS) as TWeatherId[])[0] ?? null,
    modifier: listed(params.get("modifier"), Object.keys(MODIFIERS) as TModifierId[])[0] ?? null,
  };

  return {
    ...switches,
    // A seed alone changes nothing but the town, which anyone can replay; and sites add keys of their own to
    // the links shared on them.
    testing: params.has("testing") || [...params.keys()].some(key => Object.hasOwn(switches, key)),
    seed: params.get("seed")?.trim() || null,
  };
}

/**
 * The testing switches for this page.
 */
export const DEBUG: TDebugSwitches = readDebugSwitches(typeof window === "undefined" ? "" : window.location.search);
