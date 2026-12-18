import { describe, expect, it } from "vitest";

import { readDebugSwitches } from "../src/debug";
import { SETTINGS } from "../src/settings";



describe("readDebugSwitches", () => {
  it("uses the defaults without switches", () => {
    expect(readDebugSwitches("")).toEqual({ zombies: SETTINGS.horde.target, invincible: false });
  });

  it("reads the zombie count and invincibility", () => {
    expect(readDebugSwitches("?zombies=200&invincible")).toEqual({ zombies: 200, invincible: true });
  });

  it("keeps the zombie count within limits and ignores nonsense", () => {
    expect(readDebugSwitches("?zombies=99999").zombies).toBe(SETTINGS.horde.max);
    expect(readDebugSwitches("?zombies=-5").zombies).toBe(0);
    expect(readDebugSwitches("?zombies=lots").zombies).toBe(SETTINGS.horde.target);
  });
});
