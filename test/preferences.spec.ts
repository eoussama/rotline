import { describe, expect, it } from "vitest";

import { adjustLevel, clampLevel, defaultPreferences, readPreferences, toggle } from "../src/core/preferences";



const DEFAULTS = defaultPreferences(false);

describe("preferences", () => {
  it("turns screen shake off by default when the device asks for less motion", () => {
    expect(defaultPreferences(true).screenShake).toBe(false);
    expect(DEFAULTS.screenShake).toBe(true);
  });

  it("hides the frame rate until it's asked for", () => {
    expect(DEFAULTS.showFps).toBe(false);
    expect(readPreferences({ showFps: true }, DEFAULTS).showFps).toBe(true);
  });

  it("starts phones and tablets on lighter effects", () => {
    expect(defaultPreferences(false, true).highEffects).toBe(false);
    expect(DEFAULTS.highEffects).toBe(true);
  });

  it("falls back to the defaults when nothing readable was saved", () => {
    expect(readPreferences(null, DEFAULTS)).toEqual(DEFAULTS);
    expect(readPreferences("loud", DEFAULTS)).toEqual(DEFAULTS);
    expect(readPreferences([1, 2], DEFAULTS)).toEqual(DEFAULTS);
  });

  it("keeps saved values and replaces only the unreadable ones", () => {
    const read = readPreferences({ musicVolume: 0.2, effectsVolume: "max", aimAssist: Number.NaN, screenShake: false, damageNumbers: 1 }, DEFAULTS);

    expect(read).toEqual({ ...DEFAULTS, musicVolume: 0.2, screenShake: false });
  });

  it("clamps levels between 0 and 1 and onto the step", () => {
    expect(clampLevel(7)).toBe(1);
    expect(clampLevel(-3)).toBe(0);
    expect(clampLevel(0.33)).toBe(0.3);
    expect(readPreferences({ musicVolume: 4 }, DEFAULTS).musicVolume).toBe(1);
  });

  it("steps levels up and down without leaving the range", () => {
    expect(adjustLevel(DEFAULTS, "aimAssist", 1).aimAssist).toBe(0.6);
    expect(adjustLevel(DEFAULTS, "aimAssist", -20).aimAssist).toBe(0);
    expect(adjustLevel(DEFAULTS, "musicVolume", 20).musicVolume).toBe(1);
  });

  it("flips toggles", () => {
    expect(toggle(DEFAULTS, "damageNumbers").damageNumbers).toBe(false);
  });
});
