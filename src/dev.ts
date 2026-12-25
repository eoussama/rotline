import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "./content/defenses";
import type { TModifierId } from "./content/modifiers";
import type { TModId } from "./content/mods";
import type { TPerkId } from "./content/perks";
import type { TGunId, TMeleeId } from "./content/weapons";
import type { TWeatherId } from "./content/weather";
import type { TZombieKind } from "./content/zombies";

import { isObject, tryCatchSync } from "@eoussama/core";

import { DEFENSES } from "./content/defenses";
import { MODIFIERS } from "./content/modifiers";
import { MODS } from "./content/mods";
import { PERKS } from "./content/perks";
import { GUNS, MELEE } from "./content/weapons";
import { WEATHERS } from "./content/weather";
import { ZOMBIES } from "./content/zombies";
import { perkRanks } from "./core/perks";
import { MOST_SEATS } from "./core/turn";
import { SETTINGS } from "./settings";
import { readSaved } from "./systems/storage-keys";



/**
 * What dev mode can change about playing. Each is on at once and in every run after, until it's changed
 * back; played for real, all of them are as in {@link AS_USUAL}.
 */
export interface TDevOptions {
  /** Whether nothing hurts the player */
  readonly invincible: boolean;
  /** Whether the player walks through everything */
  readonly noclip: boolean;
  /** Multiplies how fast the player walks */
  readonly speed: number;
  /** Multiplies how fast the whole game goes */
  readonly time: number;
  /** Whether the points in hand never run out */
  readonly rich: boolean;
  /** Whether guns fire without using up ammo, and explosives never run out */
  readonly ammo: boolean;
  /** Whether the survivor's ability is always charged */
  readonly ability: boolean;
  /** A gun in hand, or `null` for the survivor's own */
  readonly gun: TNullable<TGunId>;
  /** The mods on that gun */
  readonly mods: readonly TModId[];
  /** A melee weapon, or `null` for the survivor's own */
  readonly melee: TNullable<TMeleeId>;
  /** The perks owned, each at its rank */
  readonly perks: Readonly<Partial<Record<TPerkId, number>>>;
  /** The defenses standing around the player */
  readonly defenses: readonly TDefenseId[];
  /** A defense in the player's hands, or `null` */
  readonly hold: TNullable<TDefenseId>;
  /** Whether every make of wall is open to build with, whatever the player unlocked */
  readonly build: boolean;
  /** Whether every make of car is open to drive, whatever the player unlocked */
  readonly drive: boolean;
  /** The round runs start at, such as 10 for the first boss */
  readonly round: number;
  /** Whether zombies are kept up for ever, with no rounds */
  readonly endless: boolean;
  /** How many of them */
  readonly zombies: number;
  /** How many play, the others by themselves */
  readonly players: number;
  /** The only kinds of zombie to come, or none for the usual */
  readonly kinds: readonly TZombieKind[];
  /** The modifier every regular round comes with, or `null` for the usual dice */
  readonly modifier: TNullable<TModifierId>;
  /** The weather over the town, or `null` for its seed's */
  readonly weather: TNullable<TWeatherId>;
  /** Whether every tip shows as if none were learned; otherwise none do */
  readonly tips: boolean;
}

/**
 * The options that are on or off.
 */
export type TDevFlag = { [K in keyof TDevOptions]: TDevOptions[K] extends boolean ? K : never }[keyof TDevOptions];

/**
 * The options that are a number.
 */
export type TDevNumber = { [K in keyof TDevOptions]: TDevOptions[K] extends number ? K : never }[keyof TDevOptions];

/**
 * How the game plays with nothing changed.
 */
export const AS_USUAL: TDevOptions = {
  invincible: false,
  noclip: false,
  speed: 1,
  time: 1,
  rich: false,
  ammo: false,
  ability: false,
  gun: null,
  mods: [],
  melee: null,
  perks: {},
  defenses: [],
  hold: null,
  build: false,
  drive: false,
  round: 1,
  endless: false,
  zombies: 100,
  players: 1,
  kinds: [],
  modifier: null,
  weather: null,
  tips: false,
};

/**
 * How low and how high each number goes, and what a step changes it by.
 */
export const DEV_RANGES: Readonly<Record<TDevNumber, { readonly least: number; readonly most: number; readonly step: number }>> = {
  speed: { least: 0.5, most: 6, step: 0.5 },
  // Any faster, and frames would run longer than the game simulates at once.
  time: { least: 0.1, most: 3, step: 0.1 },
  round: { least: 1, most: 99, step: 1 },
  zombies: { least: 0, most: SETTINGS.endless.max, step: 25 },
  players: { least: 1, most: MOST_SEATS, step: 1 },
};

/**
 * Where the options are kept while the tab is open, so reloading the page keeps them.
 */
const OPTIONS_KEY = "rotline.dev";

/**
 * Checks whether the page address asks for dev mode, as `?dev` does.
 *
 * @param search The address's query string
 * @returns Whether it does
 */
export function asksForDev(search: string): boolean {
  return new URLSearchParams(search).has("dev");
}

/**
 * Reads kept options, which may be missing or old: anything that isn't one is left as usual.
 *
 * @param kept The kept value, as parsed from storage
 * @returns The options
 */
export function readDevOptions(kept: unknown): TDevOptions {
  if (!isObject(kept)) {
    return AS_USUAL;
  }

  const flag = (key: TDevFlag): boolean => kept[key] === true;
  const number = (key: TDevNumber): number => {
    const value = kept[key];
    const { least, most } = DEV_RANGES[key];

    return typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(value, least), most) : AS_USUAL[key];
  };
  const some = <T extends string>(value: unknown, known: Readonly<Record<T, unknown>>): T[] => {
    const named: readonly unknown[] = Array.isArray(value) ? value : [value];

    return (Object.keys(known) as T[]).filter(id => named.includes(id));
  };
  const one = <T extends string>(value: unknown, known: Readonly<Record<T, unknown>>): TNullable<T> => some(value, known)[0] ?? null;
  const ranks = isObject(kept.perks) ? kept.perks : {};

  return {
    invincible: flag("invincible"),
    noclip: flag("noclip"),
    speed: number("speed"),
    time: number("time"),
    rich: flag("rich"),
    ammo: flag("ammo"),
    ability: flag("ability"),
    gun: one(kept.gun, GUNS),
    mods: some(kept.mods, MODS),
    melee: one(kept.melee, MELEE),
    perks: Object.fromEntries((Object.keys(PERKS) as TPerkId[]).flatMap((id) => {
      const rank = ranks[id];

      return typeof rank === "number" && rank >= 1 ? [[id, Math.min(Math.floor(rank), perkRanks(id))]] : [];
    })),
    defenses: some(kept.defenses, DEFENSES),
    hold: one(kept.hold, DEFENSES),
    build: flag("build"),
    drive: flag("drive"),
    round: Math.round(number("round")),
    endless: flag("endless"),
    zombies: Math.round(number("zombies")),
    players: Math.round(number("players")),
    kinds: some(kept.kinds, ZOMBIES),
    modifier: one(kept.modifier, MODIFIERS),
    weather: one(kept.weather, WEATHERS),
    tips: flag("tips"),
  };
}

/**
 * Reads the options this tab kept.
 *
 * @returns The options
 */
function keptOptions(): TDevOptions {
  return readDevOptions(readSaved(OPTIONS_KEY, "sessionStorage"));
}

/**
 * Whether the page is in dev mode, where nothing the player reaches, earns or buys is saved.
 */
const on = typeof window !== "undefined" && asksForDev(window.location.search);

/**
 * Dev mode: whether it's on, and what it has changed.
 */
export const DEV: { readonly on: boolean; options: TDevOptions } = { on, options: on ? keptOptions() : AS_USUAL };

/**
 * Changes some of dev mode's options, and keeps them for as long as the tab is open.
 *
 * @param change What changes
 */
export function changeDev(change: Partial<TDevOptions>): void {
  DEV.options = { ...DEV.options, ...change };
  tryCatchSync(() => window.sessionStorage.setItem(OPTIONS_KEY, JSON.stringify(DEV.options)));
}
