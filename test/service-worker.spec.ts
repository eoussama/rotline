import { Script } from "node:vm";

import { describe, expect, it } from "vitest";

import { createServiceWorker } from "../config/service-worker";



describe("createServiceWorker", () => {
  const source = createServiceWorker(["index.html", "assets/index-abc.js", "icon.svg"], "v1");

  it("precaches the page root and every file, relative to the worker", () => {
    expect(source).toContain(JSON.stringify(["./", "./index.html", "./assets/index-abc.js", "./icon.svg"]));
  });

  it("names the cache after the version, so a new build replaces the old cache", () => {
    expect(source).toContain(`const CACHE = "rotline-v1";`);
    expect(createServiceWorker([], "v2")).toContain(`const CACHE = "rotline-v2";`);
  });

  it("compiles as JavaScript", () => {
    expect(() => new Script(source)).not.toThrow();
  });
});
