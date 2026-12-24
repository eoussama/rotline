import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";



describe("what tells a player from anyone else in a room", () => {
  const kept = new Map<string, string>();

  /**
   * Loads the page anew: nothing's left of the last one but what the tab keeps.
   *
   * @returns What finds it
   */
  async function page() {
    vi.resetModules();

    return (await import("../src/systems/storage-keys")).whoFor;
  }

  beforeEach(() => {
    kept.clear();
    vi.stubGlobal("window", { sessionStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays the same to a host, over a page loaded again too", async () => {
    const who = (await page())("ABCDE", 1);
    const again = await page();

    expect(who).toMatch(/^[0-9a-f]{24}$/);
    expect([again("ABCDE", 1), again("ABCDE", 1)]).toEqual([who, who]);
  });

  it("is something else to every host, so none can pass for the player with another", async () => {
    const whoFor = await page();

    expect(new Set([whoFor("ABCDE", 1), whoFor("ABCDE", 2), whoFor("FGHJK", 1)]).size).toBe(3);
  });

  it("stays the same for as long as the page is open where the tab can't keep it", async () => {
    vi.unstubAllGlobals();

    const whoFor = await page();

    expect(whoFor("ABCDE", 1)).toBe(whoFor("ABCDE", 1));
  });

  it("is only kept for the hosts met last", async () => {
    const whoFor = await page();
    const first = whoFor("ABCDE", 0);
    const second = whoFor("ABCDE", 1);

    // The first was met again since.
    for (let host = 2; host < 40; host++) {
      whoFor("ABCDE", host);
      whoFor("ABCDE", 0);
    }

    expect(whoFor("ABCDE", 0)).toBe(first);
    expect(whoFor("ABCDE", 1)).not.toBe(second);
  });
});
