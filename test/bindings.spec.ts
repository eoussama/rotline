import { describe, expect, it } from "vitest";

import { bindButton, bindKey, buttonName, canBindButton, canBindKey, DEFAULT_BINDINGS, keyName, keysOf, readBindings } from "../src/core/bindings";
import { defaultPreferences, readPreferences } from "../src/core/preferences";



describe("bindings", () => {
  it("give a key to something, and what had it takes the one given up", () => {
    const { keyboard } = bindKey(DEFAULT_BINDINGS, "reload", "KeyE");

    expect(keyboard.reload).toBe("KeyE");
    expect(keyboard.interact).toBe("KeyR");
    expect(new Set(Object.values(keyboard)).size).toBe(Object.keys(keyboard).length);
  });

  it("do the same for a gamepad's buttons", () => {
    const { gamepad } = bindButton(DEFAULT_BINDINGS, "dash", 5);

    expect(gamepad.dash).toBe(5);
    expect(gamepad.melee).toBe(1);
  });

  it("leave alone the keys that pause, pick and move in menus", () => {
    for (const code of ["Escape", "Enter", "ArrowUp", "Tab", "F5", "ControlLeft", ""]) {
      expect(canBindKey(code), code).toBe(false);
      expect(bindKey(DEFAULT_BINDINGS, "dash", code)).toBe(DEFAULT_BINDINGS);
    }

    expect(canBindButton(9)).toBe(false);
    expect(bindButton(DEFAULT_BINDINGS, "dash", 9)).toBe(DEFAULT_BINDINGS);
  });

  it("take both shift keys as one", () => {
    expect(bindKey(DEFAULT_BINDINGS, "reload", "ShiftRight").keyboard).toMatchObject({ reload: "ShiftLeft", dash: "KeyR" });
    expect(keysOf("ShiftLeft")).toEqual(["ShiftLeft", "ShiftRight"]);
  });

  it("read what was saved, or come as they do when any of it makes no sense", () => {
    const changed = bindKey(bindButton(DEFAULT_BINDINGS, "swap", 14), "build", "KeyX");

    expect(readBindings(JSON.parse(JSON.stringify(changed)))).toEqual(changed);
    expect(readBindings({ keyboard: { ...DEFAULT_BINDINGS.keyboard, reload: "KeyE" } })).toEqual(DEFAULT_BINDINGS);
    expect(readBindings({ keyboard: { ...DEFAULT_BINDINGS.keyboard, reload: 4 }, gamepad: { shoot: "RT" } })).toEqual(DEFAULT_BINDINGS);
    expect(readBindings(null)).toEqual(DEFAULT_BINDINGS);
    expect(readPreferences({ bindings: changed }, defaultPreferences(false)).bindings).toEqual(changed);
  });

  it("keep what a player set as an action is added, which has its own key or one that's free", () => {
    const { call: _key, ...keyboard } = bindKey(DEFAULT_BINDINGS, "build", "KeyX").keyboard;
    const { call: _button, ...gamepad } = DEFAULT_BINDINGS.gamepad;

    expect(readBindings({ keyboard, gamepad })).toEqual(bindKey(DEFAULT_BINDINGS, "build", "KeyX"));
    expect(readBindings({ keyboard: { ...keyboard, build: "KeyT" }, gamepad }).keyboard).toEqual({ ...DEFAULT_BINDINGS.keyboard, build: "KeyT", call: "KeyB" });
  });

  it("name keys as they're written on the player's keyboard", () => {
    expect(keyName("KeyW")).toBe("W");
    expect(keyName("KeyW", new Map([["KeyW", "z"]]))).toBe("Z");
    expect(keyName("Digit4")).toBe("4");
    expect(keyName("Semicolon")).toBe(";");
    expect(keyName("Semicolon", new Map([["Semicolon", "m"]]))).toBe("M");
    expect(keyName("Minus", new Map([["Minus", "ß"]]))).toBe("ß");
    expect(keyName("Space")).toBe("Space");
    expect(keyName("Numpad3")).toBe("Num 3");
    expect(buttonName(5)).toBe("RB");
  });
});
