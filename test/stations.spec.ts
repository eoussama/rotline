import type { TScore } from "../src/core/scoring";

import { describe, expect, it } from "vitest";

import { defensePrice, DEFENSES } from "../src/content/defenses";
import { EXPLOSIVES } from "../src/content/explosives";
import { GUNS, MELEE, upgradePrice } from "../src/content/weapons";
import { fire } from "../src/core/ammo";
import { stockOf } from "../src/core/armory";
import { isSolid, parseMap } from "../src/core/grid";
import { activeGun, createLoadout, levelOf, refillGun, takeGun, updateActiveGun, upgradeActiveGun } from "../src/core/loadout";
import { inSwing } from "../src/core/melee";
import { NO_PROGRESS } from "../src/core/progress";
import { createScore } from "../src/core/scoring";
import { bayOf, standSpot, stationOffer, useStation } from "../src/core/stations";
import { SETTINGS } from "../src/settings";
import { TEST_ROOM } from "./fixtures/test-room";



const RICH = 100_000;

/**
 * Builds a score with points earned this run and points left to spend.
 *
 * @param earned Every point earned, which opens stations
 * @param balance The points to spend
 * @returns The score
 */
function wallet(earned: number, balance: number): TScore {
  return { ...createScore(), earned, score: balance };
}

describe("stationOffer", () => {
  it("sells a gun not carried, once the score opens the station", () => {
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), wallet(RICH, RICH))).toMatchObject({ action: "buyGun", price: GUNS.smg.price, blocked: null });
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), wallet(0, RICH)).blocked).toBe("locked");
  });

  it("stays open after spending: it opens on points earned, not points left", () => {
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), wallet(RICH, GUNS.smg.price)).blocked).toBeNull();
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), wallet(GUNS.smg.scoreGate - 1, RICH)).blocked).toBe("locked");
  });

  it("asks for more points when the player can't afford it", () => {
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), wallet(RICH, 10)).blocked).toBe("points");
  });

  it("refills a carried gun, unless it is already full", () => {
    const full = refillGun(takeGun(createLoadout(), "smg"), "smg");

    expect(stationOffer({ kind: "gun", gun: "smg" }, full, wallet(RICH, RICH))).toMatchObject({ action: "refill", blocked: "full" });

    const spent = updateActiveGun(full, gun => ({ ...gun, ammo: fire(gun.ammo).ammo }));

    expect(stationOffer({ kind: "gun", gun: "smg" }, spent, wallet(RICH, RICH))).toMatchObject({ action: "refill", price: GUNS.smg.ammoPrice, blocked: null });
  });

  it("keeps what the player hasn't unlocked from them, though a teammate's unlock brought it to town", () => {
    const nothing = stockOf(NO_PROGRESS);

    for (const station of [{ kind: "gun", gun: "smg" }, { kind: "melee", melee: "bat" }, { kind: "explosive", explosive: "grenade" }, { kind: "defense", defense: "turret" }, { kind: "bench" }, { kind: "chest" }] as const) {
      expect(stationOffer(station, createLoadout(), wallet(RICH, RICH), nothing).blocked).toBe("armory");
      expect(useStation(station, createLoadout(), wallet(RICH, RICH), nothing)).toBeNull();
      expect(stationOffer(station, createLoadout(), wallet(RICH, RICH)).blocked).toBeNull();
    }

    // Their own is still theirs to refill.
    const spent = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: fire(gun.ammo).ammo }));

    expect(stationOffer({ kind: "gun", gun: "pistol" }, spent, wallet(RICH, RICH), nothing)).toMatchObject({ action: "refill", blocked: null });
  });

  it("sells a different melee weapon, but not the one carried", () => {
    expect(stationOffer({ kind: "melee", melee: "bat" }, createLoadout(), wallet(RICH, RICH))).toMatchObject({ action: "buyMelee", price: MELEE.bat.price, blocked: null });
    expect(stationOffer({ kind: "melee", melee: "knife" }, createLoadout(), wallet(RICH, RICH)).blocked).toBe("owned");
  });

  it("fills the player up on explosives, until they carry all they can", () => {
    expect(stationOffer({ kind: "explosive", explosive: "grenade" }, createLoadout(), wallet(RICH, RICH))).toMatchObject({ action: "buyExplosive", price: EXPLOSIVES.grenade.price, blocked: null });
    expect(stationOffer({ kind: "explosive", explosive: "grenade" }, createLoadout(), wallet(0, RICH)).blocked).toBe("locked");

    const full = { ...createLoadout(), explosives: { grenade: EXPLOSIVES.grenade.most, mine: 0 } };

    expect(stationOffer({ kind: "explosive", explosive: "grenade" }, full, wallet(RICH, RICH)).blocked).toBe("full");
  });

  it("prices the bench by the gun in hand's level, and never stops offering", () => {
    const once = upgradeActiveGun(createLoadout(), "damage");

    expect(stationOffer({ kind: "bench" }, once, wallet(0, RICH))).toMatchObject({ action: "upgrade", label: "Upgrade Pistol · Lv 2", price: upgradePrice(1), blocked: null });

    let high = createLoadout();

    for (let level = 0; level < 30; level++) {
      high = upgradeActiveGun(high, "damage");
    }

    expect(stationOffer({ kind: "bench" }, high, wallet(0, RICH ** 2))).toMatchObject({ action: "upgrade", price: upgradePrice(30), blocked: null });
  });
});

describe("a repair station", () => {
  it("does nothing for anyone on foot, and says what it takes", () => {
    const garage = { kind: "garage" } as const;

    expect(stationOffer(garage, createLoadout(), wallet(RICH, RICH))).toMatchObject({ action: "service", price: 0, blocked: "parts", needs: "Pull up in its bay with a car" });
    expect(stationOffer(garage, createLoadout(), wallet(RICH, RICH), stockOf(NO_PROGRESS)).blocked).toBe("armory");
    expect(useStation(garage, createLoadout(), wallet(RICH, RICH))).toBeNull();
  });

  it("has its bay on the street, past the sidewalk it stands on", () => {
    expect(bayOf({ tile: { x: 4, y: 5 } }, 32)).toEqual({ x: 144, y: 256 });
  });
});

describe("stationOffer with both gun slots taken", () => {
  it("says which gun the new one replaces", () => {
    const full = takeGun(createLoadout(), "smg");

    expect(stationOffer({ kind: "gun", gun: "shotgun" }, full, wallet(RICH, RICH)).label).toBe("Swap SMG for Shotgun");
  });
});

describe("useStation", () => {
  it("buys a gun into hand and takes its price", () => {
    const used = useStation({ kind: "gun", gun: "smg" }, createLoadout(), wallet(RICH, 1000));

    expect(used && activeGun(used.loadout).id).toBe("smg");
    expect(used).toMatchObject({ price: GUNS.smg.price, pick: false });
  });

  it("refills a carried gun", () => {
    const spent = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, reserve: 0 } }));
    const used = useStation({ kind: "gun", gun: "pistol" }, spent, wallet(RICH, RICH));

    expect(used && activeGun(used.loadout).ammo.reserve).toBe(GUNS.pistol.maxReserve);
  });

  it("swaps the melee weapon", () => {
    expect(useStation({ kind: "melee", melee: "axe" }, createLoadout(), wallet(RICH, RICH))?.loadout.melee).toBe("axe");
  });

  it("fills up on explosives", () => {
    const used = useStation({ kind: "explosive", explosive: "mine" }, createLoadout(), wallet(RICH, RICH));

    expect(used?.loadout.explosives.mine).toBe(EXPLOSIVES.mine.most);
    expect(used).toMatchObject({ price: EXPLOSIVES.mine.price, pick: false });
  });

  it("takes the bench's price up front and opens the picker, leaving the gun for the pick", () => {
    const used = useStation({ kind: "bench" }, createLoadout(), wallet(0, 600));

    expect(used).toMatchObject({ price: upgradePrice(0), pick: true });
    expect(used && levelOf(activeGun(used.loadout))).toBe(0);
  });

  it("does nothing when the offer is blocked", () => {
    expect(useStation({ kind: "gun", gun: "rifle" }, createLoadout(), wallet(0, RICH))).toBeNull();
    expect(useStation({ kind: "bench" }, createLoadout(), wallet(0, 10))).toBeNull();
  });
});

describe("the test room's stations", () => {
  const room = parseMap(TEST_ROOM.rows, SETTINGS.tileSize);

  it("hangs every test room station on a wall the player can walk up to", () => {
    for (const { tile } of TEST_ROOM.stations) {
      const besideFloor = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => !isSolid(room.grid, tile.x + dx, tile.y + dy));

      expect(isSolid(room.grid, tile.x, tile.y)).toBe(true);
      expect(besideFloor).toBe(true);
    }
  });
});

describe("buying defenses", () => {
  const turret = { kind: "defense", defense: "turret" } as const;
  const spikes = { kind: "defense", defense: "spikes" } as const;

  it("puts one in the player's hands, and asks more for the next of its kind alone", () => {
    const first = useStation(turret, createLoadout(), wallet(RICH, RICH));

    expect(first).toMatchObject({ price: DEFENSES.turret.price, deploy: "turret" });
    expect(stationOffer(turret, first!.loadout, wallet(RICH, RICH)).price).toBe(defensePrice("turret", 1));
    expect(stationOffer(spikes, first!.loadout, wallet(RICH, RICH)).price).toBe(DEFENSES.spikes.price);

    const second = useStation(turret, first!.loadout, wallet(RICH, RICH));

    expect(second?.price).toBe(defensePrice("turret", 1));
    expect(stationOffer(turret, second!.loadout, wallet(RICH, RICH)).price).toBe(defensePrice("turret", 2));
  });

  it("goes by the dearer price, so what paid for the first may not pay for the next", () => {
    const { loadout } = useStation(turret, createLoadout(), wallet(RICH, RICH))!;

    expect(stationOffer(turret, loadout, wallet(RICH, DEFENSES.turret.price)).blocked).toBe("points");
    expect(useStation(turret, loadout, wallet(RICH, DEFENSES.turret.price))).toBeNull();
  });

  it("starts every run's prices over", () => {
    expect(stationOffer(turret, createLoadout(), wallet(RICH, RICH)).price).toBe(DEFENSES.turret.price);
  });
});

describe("inSwing", () => {
  const origin = { x: 0, y: 0 };
  const right = { x: 1, y: 0 };

  it("hits targets within reach inside the arc", () => {
    expect(inSwing(origin, right, { x: 20, y: 5 }, 30, Math.PI / 2)).toBe(true);
  });

  it("misses targets out of reach or outside the arc", () => {
    expect(inSwing(origin, right, { x: 40, y: 0 }, 30, Math.PI / 2)).toBe(false);
    expect(inSwing(origin, right, { x: 0, y: 20 }, 30, Math.PI / 2)).toBe(false);
    expect(inSwing(origin, right, { x: -20, y: 0 }, 30, Math.PI / 2)).toBe(false);
  });
});

describe("standSpot", () => {
  // Two walls: one with open floor below it, and a side wall with floor only to its right.
  const { grid } = parseMap([
    "#PS##",
    "#PS##",
    "#..#.",
    "#PS##",
  ], 32);

  it("stands a station against the front of its wall when the floor is below", () => {
    expect(standSpot(grid, { x: 1, y: 0 }, 32)).toEqual({ x: 48, y: 32 });
  });

  it("stands a station beside a side wall, in the open tile next to it", () => {
    expect(standSpot(grid, { x: 3, y: 2 }, 96)).toEqual({ x: 144, y: 64 });
    expect(standSpot(grid, { x: 0, y: 2 }, 96)).toEqual({ x: 48, y: 64 });
  });
});
