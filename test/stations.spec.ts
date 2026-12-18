import { describe, expect, it } from "vitest";

import { GUNS, MAX_TIER, MELEE, upgradePrice } from "../src/content/weapons";
import { fire } from "../src/core/ammo";
import { isSolid, parseMap, tileCenter } from "../src/core/grid";
import { activeGun, createLoadout, refillGun, takeGun, tierOf, updateActiveGun, upgradeActiveGun } from "../src/core/loadout";
import { inSwing } from "../src/core/melee";
import { nearestStation, stationOffer, useStation } from "../src/core/stations";
import { TEST_ROOM } from "../src/maps/test-room";
import { SETTINGS } from "../src/settings";



const RICH = 100_000;

describe("stationOffer", () => {
  it("sells a gun not carried, once the score opens the station", () => {
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), RICH, RICH)).toMatchObject({ action: "buyGun", price: GUNS.smg.price, blocked: null });
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), 0, RICH).blocked).toBe("locked");
  });

  it("asks for more coins when the player can't afford it", () => {
    expect(stationOffer({ kind: "gun", gun: "smg" }, createLoadout(), RICH, 10).blocked).toBe("coins");
  });

  it("refills a carried gun, unless it is already full", () => {
    const full = refillGun(takeGun(createLoadout(), "smg"), "smg");

    expect(stationOffer({ kind: "gun", gun: "smg" }, full, RICH, RICH)).toMatchObject({ action: "refill", blocked: "full" });

    const spent = updateActiveGun(full, gun => ({ ...gun, ammo: fire(gun.ammo).ammo }));

    expect(stationOffer({ kind: "gun", gun: "smg" }, spent, RICH, RICH)).toMatchObject({ action: "refill", price: GUNS.smg.ammoPrice, blocked: null });
  });

  it("sells a different melee weapon, but not the one carried", () => {
    expect(stationOffer({ kind: "melee", melee: "bat" }, createLoadout(), RICH, RICH)).toMatchObject({ action: "buyMelee", price: MELEE.bat.price, blocked: null });
    expect(stationOffer({ kind: "melee", melee: "knife" }, createLoadout(), RICH, RICH).blocked).toBe("owned");
  });

  it("prices the bench by the gun in hand's tier, and stops at the top tier", () => {
    const once = upgradeActiveGun(createLoadout(), "damage");

    expect(stationOffer({ kind: "bench" }, once, 0, RICH)).toMatchObject({ action: "upgrade", price: upgradePrice(1), blocked: null });

    let maxed = createLoadout();

    for (let tier = 0; tier < MAX_TIER; tier++) {
      maxed = upgradeActiveGun(maxed, "damage");
    }

    expect(stationOffer({ kind: "bench" }, maxed, 0, RICH).blocked).toBe("maxed");
  });
});

describe("stationOffer with both gun slots taken", () => {
  it("says which gun the new one replaces", () => {
    const full = takeGun(createLoadout(), "smg");

    expect(stationOffer({ kind: "gun", gun: "shotgun" }, full, RICH, RICH).label).toBe("Swap SMG for Shotgun");
  });
});

describe("useStation", () => {
  it("buys a gun into hand and takes its price", () => {
    const used = useStation({ kind: "gun", gun: "smg" }, createLoadout(), RICH, 1000);

    expect(used && activeGun(used.loadout).id).toBe("smg");
    expect(used).toMatchObject({ coins: 1000 - GUNS.smg.price, pick: false });
  });

  it("refills a carried gun", () => {
    const spent = updateActiveGun(createLoadout(), gun => ({ ...gun, ammo: { ...gun.ammo, reserve: 0 } }));
    const used = useStation({ kind: "gun", gun: "pistol" }, spent, RICH, RICH);

    expect(used && activeGun(used.loadout).ammo.reserve).toBe(GUNS.pistol.maxReserve);
  });

  it("swaps the melee weapon", () => {
    expect(useStation({ kind: "melee", melee: "axe" }, createLoadout(), RICH, RICH)?.loadout.melee).toBe("axe");
  });

  it("takes the bench's price up front and opens the picker, leaving the gun for the pick", () => {
    const used = useStation({ kind: "bench" }, createLoadout(), 0, 600);

    expect(used).toMatchObject({ coins: 600 - upgradePrice(0), pick: true });
    expect(used && tierOf(activeGun(used.loadout))).toBe(0);
  });

  it("does nothing when the offer is blocked", () => {
    expect(useStation({ kind: "gun", gun: "rifle" }, createLoadout(), 0, RICH)).toBeNull();
    expect(useStation({ kind: "bench" }, createLoadout(), 0, 10)).toBeNull();
  });
});

describe("nearestStation", () => {
  const room = parseMap(TEST_ROOM.rows, SETTINGS.tileSize);

  it("finds the closest station in range, and none out of range", () => {
    const [first] = TEST_ROOM.stations;
    const below = tileCenter(room.grid, { x: first!.tile.x, y: first!.tile.y + 1 });

    expect(nearestStation(TEST_ROOM.stations, room.grid, below, SETTINGS.stations.range)).toBe(first);
    expect(nearestStation(TEST_ROOM.stations, room.grid, tileCenter(room.grid, room.playerSpawn), SETTINGS.stations.range)).toBeNull();
  });

  it("hangs every test room station on a wall the player can walk up to", () => {
    for (const { tile } of TEST_ROOM.stations) {
      const besideFloor = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx = 0, dy = 0]) => !isSolid(room.grid, tile.x + dx, tile.y + dy));

      expect(isSolid(room.grid, tile.x, tile.y)).toBe(true);
      expect(besideFloor).toBe(true);
    }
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
