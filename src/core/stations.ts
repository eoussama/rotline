import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "../content/defenses";
import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TStock } from "./armory";
import type { TGrid, TTile } from "./grid";
import type { TLoadout } from "./loadout";
import type { TScore } from "./scoring";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { defensePrice, DEFENSES } from "../content/defenses";
import { EXPLOSIVE_KINDS, EXPLOSIVES } from "../content/explosives";
import { GUNS, MELEE, upgradePrice } from "../content/weapons";
import { FULL_STOCK, inStock } from "./armory";
import { isSolid, tileCenter } from "./grid";
import { activeGun, countDefense, gunName, levelOf, owns, refillGun, statsOf, stockExplosive, takeGun } from "./loadout";
import { inSentence, t } from "./words";



/**
 * Something the player can use on a wall: a gun for sale, a melee weapon for sale, grenades or
 * sensor bombs for sale, the upgrade bench, a supply crate selling a defense, a supply chest that
 * opens once, for free, or a repair station, which works on a car pulled up in its bay.
 */
export type TStation
  = | { readonly kind: "gun"; readonly gun: TGunId }
    | { readonly kind: "melee"; readonly melee: TMeleeId }
    | { readonly kind: "explosive"; readonly explosive: TExplosive }
    | { readonly kind: "bench" }
    | { readonly kind: "chest" }
    | { readonly kind: "garage" }
    | { readonly kind: "defense"; readonly defense: TDefenseId };

/**
 * A station fixed to a wall tile of a map.
 */
export interface TPlacedStation {
  /** The wall tile it stands against */
  readonly tile: TTile;
  readonly station: TStation;
  /** Where the middle of its stand's base's back edge goes, in the world */
  readonly stand: TVec;
}

/**
 * What using a station, door or window would do.
 */
export type TOfferAction = "buyGun" | "refill" | "buyMelee" | "buyExplosive" | "upgrade" | "buyDefense" | "openChest" | "openDoor" | "rebuild" | "buyPerk" | "rollBox" | "takePrize" | "trap" | "pickUp" | "setDown" | "build" | "mend" | "getaway" | "helpUp" | "ride" | "fit" | "service";

/**
 * Why a station can't be used right now: `"armory"` for what the player hasn't unlocked, which is
 * only in town because a teammate has, `"locked"` for what opens later in the run, and `"parts"` for what takes
 * something they've yet to bring: a car that's missing some, or a repair station without a car in its bay. `"fallen"`
 * is for what would only do those some good who came along with them, and fell.
 */
export type TBlockReason = "armory" | "locked" | "points" | "owned" | "full" | "occupied" | "busy" | "cooling" | "noRoom" | "empty" | "whole" | "parts" | "fallen";

/**
 * What a station, door or window offers the player right now.
 */
export interface TOffer {
  readonly action: TOfferAction;
  /** What the prompt says, such as "Buy SMG" */
  readonly label: string;
  readonly price: number;
  /** The score this station needs, for a locked station's prompt */
  readonly scoreGate: number;
  /** Why it can't be used, or `null` when it can */
  readonly blocked: TNullable<TBlockReason>;
  /** What it takes that they've yet to bring, in words */
  readonly needs?: string;
  /** Whether it's used by holding the button, rather than pressing it once */
  readonly hold?: boolean;
  /** Whether firing throws it, which the prompt shows after the label */
  readonly throws?: boolean;
  /** Whether reloading turns it a quarter turn, which the prompt shows after the label */
  readonly turns?: boolean;
  /** What reloading turns to: while building, such as a gate, or at the wheel, a repair station's cards */
  readonly switches?: string;
  /** While building, what taking a piece down with the melee button gives back */
  readonly salvage?: number;
  /** What it says under the label, such as what a perk does */
  readonly detail?: string;
  /** The color it's shown in, such as a perk's, as CSS */
  readonly color?: string;
}


/**
 * Builds an offer of something that costs nothing.
 *
 * @param action What it does
 * @param label What the prompt says
 * @param blocked Why it can't be done, or `null`
 * @returns The offer
 */
export function freeOffer(action: TOfferAction, label: string, blocked: TNullable<TBlockReason> = null): TOffer {
  return { action, label, price: 0, scoreGate: 0, blocked };
}

/**
 * Builds an offer, blocking it while the points earned this run are short of its gate, then while
 * the points to spend are short of its price, unless already blocked.
 *
 * @param offer The offer's action, label, price and score gate
 * @param score The run's score
 * @param blocked A reason it is already blocked, such as already owning it
 * @returns The offer
 */
function offer(offer: Omit<TOffer, "blocked">, score: TScore, blocked: TNullable<TBlockReason> = null): TOffer {
  if (score.earned < offer.scoreGate) {
    return { ...offer, blocked: "locked" };
  }

  return { ...offer, blocked: blocked ?? (score.score < offer.price ? "points" : null) };
}

/**
 * Checks whether a player has unlocked what a station sells. A gun in hand can be refilled anyway.
 *
 * @param station The station
 * @param loadout What the player carries
 * @param stock What the player can buy
 * @returns Whether they have
 */
function unlocked(station: TStation, loadout: TLoadout, stock: TStock): boolean {
  switch (station.kind) {
    case "gun":
      return owns(loadout, station.gun) || inStock(stock, "gun", station.gun);

    case "melee":
      return inStock(stock, "melee", station.melee);

    case "explosive":
      return inStock(stock, "explosive", station.explosive);

    case "defense":
      return inStock(stock, "defense", station.defense);

    case "bench":

    case "chest":

    case "garage":
      return inStock(stock, "station", station.kind);
  }
}

/**
 * Works out what a station offers a player who has unlocked what it sells.
 *
 * @param station The station
 * @param loadout What the player carries
 * @param score The run's score
 * @returns The offer
 */
function openOffer(station: TStation, loadout: TLoadout, score: TScore): TOffer {
  switch (station.kind) {
    case "gun": {
      const gun = GUNS[station.gun];

      if (!owns(loadout, station.gun)) {
        // With every slot taken, the new gun replaces the one in hand.
        const label = loadout.guns.length >= loadout.slots ? t("Swap {old} for {new}", { old: gunName(activeGun(loadout)), new: gun.name }) : t("Buy {name}", { name: gun.name });

        return offer({ action: "buyGun", label, price: gun.price, scoreGate: gun.scoreGate }, score);
      }

      const carried = loadout.guns.find(owned => owned.id === station.gun);
      const full = carried && carried.ammo.reserve >= statsOf(carried).maxReserve && carried.ammo.magazine === carried.ammo.magazineSize;

      return offer({ action: "refill", label: t("Refill {name} ammo", { name: gun.name }), price: gun.ammoPrice, scoreGate: gun.scoreGate }, score, full ? "full" : null);
    }

    case "melee": {
      const melee = MELEE[station.melee];

      return offer({ action: "buyMelee", label: t("Buy {name}", { name: melee.name }), price: melee.price, scoreGate: melee.scoreGate }, score, loadout.melee === station.melee ? "owned" : null);
    }

    case "explosive": {
      const { plural, price, scoreGate } = EXPLOSIVES[station.explosive];

      return offer({ action: "buyExplosive", label: t("Fill up on {names}", { names: inSentence(plural) }), price, scoreGate }, score, loadout.explosives[station.explosive] >= loadout.pouch[station.explosive] ? "full" : null);
    }

    case "bench": {
      const gun = activeGun(loadout);
      const level = levelOf(gun);

      return offer({ action: "upgrade", label: t("Upgrade {name} · Lv {level}", { name: gunName(gun), level: level + 1 }), price: upgradePrice(level), scoreGate: 0 }, score, null);
    }

    case "chest":
      return offer({ action: "openChest", label: t("Open the supply chest"), price: 0, scoreGate: 0 }, score);

    // There's nothing it does for anyone on foot.
    case "garage":
      return { ...freeOffer("service", t("Repair station"), "parts"), needs: t("Pull up in its bay with a car") };

    case "defense": {
      const { name, scoreGate } = DEFENSES[station.defense];
      const price = defensePrice(station.defense, loadout.defenses[station.defense], loadout.defenseDiscount);

      return offer({ action: "buyDefense", label: t("Set down a {name}", { name }), price, scoreGate }, score);
    }
  }
}

/**
 * Works out what a station offers: buying a gun not carried, refilling one that is, buying a
 * different melee weapon, filling up on grenades or sensor bombs, upgrading the gun in hand at the
 * bench, or opening a supply chest.
 *
 * @param station The station
 * @param loadout What the player carries
 * @param score The run's score: what was earned opens stations, and what's left pays for them
 * @param stock What the player can buy; everything by default
 * @returns The offer
 */
export function stationOffer(station: TStation, loadout: TLoadout, score: TScore, stock: TStock = FULL_STOCK): TOffer {
  const offered = openOffer(station, loadout, score);

  return unlocked(station, loadout, stock) ? offered : { ...offered, blocked: "armory" };
}

/**
 * What rolling the bench's cards again costs: the first time for a pick, more for each level the
 * gun has, and how many times as much each time after.
 */
const REROLL = { first: 150, perLevel: 40, times: 1.8 } as const;

/**
 * Prices rolling the bench's cards again.
 *
 * @param level The gun's level
 * @param rolled How many times this pick was rolled again already
 * @returns The points it costs
 */
export function rerollPrice(level: number, rolled: number): number {
  return Math.round((REROLL.first + REROLL.perLevel * level) * REROLL.times ** rolled / 10) * 10;
}

/**
 * What using a station changed.
 */
export interface TStationUse {
  readonly loadout: TLoadout;
  /** The points it cost */
  readonly price: number;
  /** Whether the upgrade picker opens: the bench is paid for up front, then one upgrade is picked */
  readonly pick: boolean;
  /** The defense bought, which comes into the player's hands to set down, if one was */
  readonly deploy?: TDefenseId;
}

/**
 * Uses a station: applies its offer, and tells what it costs.
 *
 * @param station The station
 * @param loadout What the player carries
 * @param score The run's score
 * @param stock What the player can buy; everything by default
 * @returns What changed, or `null` when the offer is blocked
 */
export function useStation(station: TStation, loadout: TLoadout, score: TScore, stock: TStock = FULL_STOCK): TNullable<TStationUse> {
  const { price, blocked } = stationOffer(station, loadout, score, stock);

  if (isDefined(blocked)) {
    return null;
  }

  switch (station.kind) {
    case "gun":
      return { loadout: owns(loadout, station.gun) ? refillGun(loadout, station.gun) : takeGun(loadout, station.gun), price, pick: false };

    case "melee":
      return { loadout: { ...loadout, melee: station.melee }, price, pick: false };

    case "explosive":
      return { loadout: stockExplosive(loadout, station.explosive, loadout.pouch[station.explosive]), price, pick: false };

    case "bench":
      return { loadout, price, pick: true };

    case "chest":
      return { loadout: EXPLOSIVE_KINDS.reduce((held, kind) => stockExplosive(held, kind, 1), loadout), price, pick: false };

    case "defense":
      return { loadout: countDefense(loadout, station.defense), price, pick: false, deploy: station.defense };

    case "garage":
      return null;
  }
}

/**
 * How far below the wall a repair station stands against the middle of its bay is, in tiles: on the street, past the
 * sidewalk it stands on.
 */
const BAY = 3;

/**
 * Finds the middle of a repair station's bay, where a car pulls up along the curb.
 *
 * @param placed The station
 * @param tileSize The size of a tile, in world units
 * @returns The spot, in the world
 */
export function bayOf(placed: Pick<TPlacedStation, "tile">, tileSize: number): TVec {
  const { x, y } = placed.tile;

  return { x: (x + 0.5) * tileSize, y: (y + BAY) * tileSize };
}

/**
 * Finds where a station's stand goes: against the front of its wall when the tile below is open,
 * otherwise in the open tile beside it, so a wall to either side never hides it.
 *
 * @param grid The map grid
 * @param tile The station's wall tile
 * @param wallFront Where the front of that wall is, down the screen
 * @param middle Where across to stand when in front of the wall, such as centered on it; the
 * tile's middle by default
 * @returns Where the middle of the stand's base's back edge goes, in the world: the wall's front,
 * or the top of the open tile beside it
 */
export function standSpot(grid: TGrid, tile: TTile, wallFront: number, middle = tileCenter(grid, tile).x): TVec {
  const top = tile.y * grid.tileSize;

  if (!isSolid(grid, tile.x, tile.y + 1)) {
    return { x: middle, y: wallFront };
  }

  if (!isSolid(grid, tile.x + 1, tile.y)) {
    return { x: (tile.x + 1.5) * grid.tileSize, y: top };
  }

  if (!isSolid(grid, tile.x - 1, tile.y)) {
    return { x: (tile.x - 0.5) * grid.tileSize, y: top };
  }

  return { x: tileCenter(grid, tile).x, y: wallFront };
}
