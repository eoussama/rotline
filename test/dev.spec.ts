import { describe, expect, it } from "vitest";

import { AS_USUAL, asksForDev, DEV, DEV_RANGES, readDevOptions } from "../src/dev";



describe("dev mode", () => {
  it("is on only when the page address asks for it", () => {
    expect(asksForDev("?dev")).toBe(true);
    expect(asksForDev("?seed=rot&dev")).toBe(true);
    expect(asksForDev("")).toBe(false);
    expect(asksForDev("?seed=dev&fbclid=dev")).toBe(false);
  });

  it("leaves the switches it replaced without a meaning", () => {
    expect(asksForDev("?rich&invincible&zombies=200&round=10&testing")).toBe(false);
  });

  it("changes nothing for anyone who didn't ask for it", () => {
    expect(DEV).toEqual({ on: false, options: AS_USUAL });
  });
});

describe("the options kept for the tab", () => {
  it("are as usual with none kept, or nothing that can be read", () => {
    for (const kept of [null, undefined, 7, "rich", [], {}]) {
      expect(readDevOptions(kept)).toEqual(AS_USUAL);
    }
  });

  it("come back as they were kept", () => {
    const kept = { ...AS_USUAL, invincible: true, noclip: true, speed: 2.5, time: 0.5, rich: true, ammo: true, ability: true, gun: "railGun", mods: ["explosive", "chain"], melee: "chainsaw", perks: { kickback: 1, toughSkin: 2 }, defenses: ["turret", "spikes"], hold: "tesla", build: true, drive: true, round: 10, endless: true, zombies: 200, kinds: ["leaper", "riot"], modifier: "bloodMoon", weather: "storm", tips: true };

    expect(readDevOptions(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });

  it("leave out what isn't in the game, or no longer is", () => {
    const { gun, melee, mods, kinds, perks, weather, modifier, hold } = readDevOptions({ gun: "bazooka", melee: 3, mods: ["chain", "laser"], kinds: ["unicorn", "riot"], perks: { flying: 1, kickback: 0, toughSkin: "2" }, weather: "confetti", modifier: "toString", hold: "moat" });

    expect({ gun, melee, mods, kinds, perks, weather, modifier, hold }).toEqual({ gun: null, melee: null, mods: ["chain"], kinds: ["riot"], perks: {}, weather: null, modifier: null, hold: null });
  });

  it("keep numbers within reach, and a perk within its ranks", () => {
    const { speed, time, round, zombies, perks } = readDevOptions({ speed: 900, time: -1, round: 0, zombies: 99_999, perks: { toughSkin: 50 } });

    expect({ speed, time, round, zombies }).toEqual({ speed: DEV_RANGES.speed.most, time: DEV_RANGES.time.least, round: DEV_RANGES.round.least, zombies: DEV_RANGES.zombies.most });
    expect(perks.toughSkin).toBeLessThan(50);
    expect(readDevOptions({ speed: Number.NaN, round: "9" })).toEqual(AS_USUAL);
  });
});
