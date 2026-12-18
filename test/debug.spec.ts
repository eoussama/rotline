import { describe, expect, it } from "vitest";

import { readDebugSwitches } from "../src/debug";
import { SETTINGS } from "../src/settings";



describe("readDebugSwitches", () => {
  it("plays rounds without switches", () => {
    expect(readDebugSwitches("")).toEqual({ zombies: null, invincible: false, rich: false, round: 1 });
  });

  it("reads the endless zombie count, invincibility and riches", () => {
    expect(readDebugSwitches("?zombies=200&invincible&rich&round=10")).toEqual({ zombies: 200, invincible: true, rich: true, round: 10 });
  });

  it("keeps the zombie count within limits and ignores nonsense", () => {
    expect(readDebugSwitches("?zombies=99999").zombies).toBe(SETTINGS.endless.max);
    expect(readDebugSwitches("?zombies=-5").zombies).toBe(0);
    expect(readDebugSwitches("?zombies=lots").zombies).toBeNull();
  });
});
