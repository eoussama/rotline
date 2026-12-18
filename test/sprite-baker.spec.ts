import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { BAKED_DIRECTORY, resolveBakedPath } from "../config/sprite-baker";



describe("resolveBakedPath", () => {
  const root = resolve("/project");

  it("resolves png, webp and json files inside the baked folder", () => {
    expect(resolveBakedPath(root, "zombie.png")).toBe(join(root, BAKED_DIRECTORY, "zombie.png"));
    expect(resolveBakedPath(root, "zombie.webp")).toBe(join(root, BAKED_DIRECTORY, "zombie.webp"));
    expect(resolveBakedPath(root, "characters/zombie-walker.json")).toBe(join(root, BAKED_DIRECTORY, "characters", "zombie-walker.json"));
  });

  it("refuses paths that leave the folder", () => {
    expect(resolveBakedPath(root, "../src/main.png")).toBeUndefined();
    expect(resolveBakedPath(root, "/etc/passwd.json")).toBeUndefined();
    expect(resolveBakedPath(root, "a/../../b.png")).toBeUndefined();
  });

  it("refuses other file types and odd names", () => {
    expect(resolveBakedPath(root, "script.js")).toBeUndefined();
    expect(resolveBakedPath(root, "space name.png")).toBeUndefined();
    expect(resolveBakedPath(root, "")).toBeUndefined();
  });
});
