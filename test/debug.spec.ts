import { describe, expect, it } from "vitest";

import { readDebugSwitches } from "../src/debug";
import { SETTINGS } from "../src/settings";



describe("readDebugSwitches", () => {
  it("plays rounds without switches", () => {
    expect(readDebugSwitches("")).toEqual({ testing: false, zombies: null, invincible: false, rich: false, round: 1, seed: null, gun: null, melee: null, ability: false, kinds: [], mods: [], perks: [], defenses: [], hold: null, build: false, tips: false, modifier: null, weather: null });
  });

  it("reads the endless zombie count, invincibility and riches", () => {
    expect(readDebugSwitches("?zombies=200&invincible&rich&round=10&seed=rot")).toEqual({ testing: true, zombies: 200, invincible: true, rich: true, round: 10, seed: "rot", gun: null, melee: null, ability: false, kinds: [], mods: [], perks: [], defenses: [], hold: null, build: false, tips: false, modifier: null, weather: null });
  });

  it("counts a seed alone as playing for real, and any other switch as testing", () => {
    expect(readDebugSwitches("?seed=rot").testing).toBe(false);
    expect(readDebugSwitches("?modifier=bloodMoon")).toMatchObject({ testing: true, modifier: "bloodMoon" });
    expect(readDebugSwitches("?testing").testing).toBe(true);
  });

  it("plays for real on a shared link, whatever the site it was shared on adds to it", () => {
    expect(readDebugSwitches("?seed=rot&fbclid=IwAR0&utm_source=chat&toString=1")).toMatchObject({ testing: false, seed: "rot" });
  });

  it("starts with a gun by its id, and ignores one that isn't a gun", () => {
    expect(readDebugSwitches("?gun=railGun").gun).toBe("railGun");
    expect(readDebugSwitches("?gun=bazooka").gun).toBeNull();
  });

  it("starts with perks by their ids, leaving out any that aren't perks", () => {
    expect(readDebugSwitches("?perks=kickback,flying,secondWind").perks).toEqual(["kickback", "secondWind"]);
  });

  it("fits mods by their ids, leaving out any that aren't mods", () => {
    expect(readDebugSwitches("?mods=chain,laser,explosive").mods).toEqual(["explosive", "chain"]);
  });

  it("starts with a defense in hand by its id, and ignores one that isn't a defense", () => {
    expect(readDebugSwitches("?hold=turret").hold).toBe("turret");
    expect(readDebugSwitches("?hold=moat").hold).toBeNull();
    expect(readDebugSwitches("?build").build).toBe(true);
  });

  it("picks melee, kinds of zombie and weather by their ids, leaving out what isn't one", () => {
    expect(readDebugSwitches("?melee=chainsaw&kinds=leaper,unicorn,riot&weather=storm&ability")).toMatchObject({ testing: true, melee: "chainsaw", kinds: ["leaper", "riot"], weather: "storm", ability: true });
    expect(readDebugSwitches("?melee=spoon&weather=confetti")).toMatchObject({ melee: null, weather: null });
  });

  it("keeps the zombie count within limits and ignores nonsense", () => {
    expect(readDebugSwitches("?zombies=99999").zombies).toBe(SETTINGS.endless.max);
    expect(readDebugSwitches("?zombies=-5").zombies).toBe(0);
    expect(readDebugSwitches("?zombies=lots").zombies).toBeNull();
  });
});
