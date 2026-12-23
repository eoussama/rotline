import type { TCall, TCalls, TCallScene } from "../src/core/callouts";

import { describe, expect, it } from "vitest";

import { addCall, callSeconds, hypeDue, NO_CALLS, stepCalls } from "../src/core/callouts";
import { SETTINGS } from "../src/settings";



const RULES = SETTINGS.calls;
const CALM: TCallScene = { taken: false, hot: false };

/**
 * A call, from what matters to a test.
 *
 * @param name What it says
 * @param kind What kind of news it is
 * @param more Anything else that matters
 * @returns The call
 */
function call(name: string, kind: TCall["kind"] = "word", more: Partial<TCall> = {}): TCall {
  return { kind, name, detail: null, tier: 0, color: null, counts: null, shown: null, ...more };
}

/**
 * Lets time pass in frames, listing each call as it comes up and the seconds it stayed.
 *
 * @param calls The calls waiting
 * @param seconds How long to let pass
 * @param scene What else is on screen
 * @returns The calls left, and those seen
 */
function play(calls: TCalls, seconds: number, scene: TCallScene = CALM): { calls: TCalls; seen: { name: string; seconds: number }[] } {
  const seen: { id: number; name: string; seconds: number }[] = [];
  let now = calls;

  for (let time = 0; time < seconds; time += 1 / 60) {
    now = stepCalls(now, 1 / 60, scene, RULES);

    if (now.up) {
      const last = seen.at(-1);

      if (last?.id === now.up.id) {
        last.seconds = now.up.seconds;
      }
      else {
        seen.push({ id: now.up.id, name: now.up.call.name, seconds: 0 });
      }
    }
  }

  return { calls: now, seen };
}

describe("calls", () => {
  it("take turns, each up long enough to read, with a rest between", () => {
    const first = call("Goal met", "word", { detail: "Kill 8 with the knife" });
    const second = call("New threat");
    const { seen } = play(addCall(addCall(NO_CALLS, first), second), 12);

    expect(seen.map(({ name }) => name)).toEqual(["Goal met", "New threat"]);
    expect(seen[0]?.seconds).toBeCloseTo(callSeconds(first, RULES), 1);

    const between = play(addCall(addCall(NO_CALLS, first), second), callSeconds(first, RULES) + RULES.rest / 2);

    expect(between.calls.up).toBeNull();
  });

  it("stay up longer the more there is to read, up to a limit", () => {
    expect(callSeconds(call("Lights Out", "word", { detail: "Darkness past arm's reach hides them" }), RULES)).toBeGreaterThan(callSeconds(call("Lights Out"), RULES));
    expect(callSeconds(call("x".repeat(500)), RULES)).toBe(RULES.most);
  });

  it("say what matters most first", () => {
    const calls = [call("Unlocked", "news"), call("Goal met"), call("Quick Hands", "reply")].reduce(addCall, NO_CALLS);

    expect(play(calls, 20).seen.map(({ name }) => name)).toEqual(["Quick Hands", "Goal met", "Unlocked"]);
  });

  it("still raise an alarm that came while a round's title was up", () => {
    const { calls, seen } = play(addCall(NO_CALLS, call("Ready to sail", "alarm")), 2.2, { taken: true, hot: true });

    expect(seen).toEqual([]);
    expect(play(calls, 3).seen.map(({ name }) => name)).toEqual(["Ready to sail"]);
  });

  it("raise two alarms that come together one after the other, whichever came first", () => {
    for (const [first, second] of [["Second wind", "Ready to sail"], ["Ready to sail", "Second wind"]] as const) {
      const { calls } = play(addCall(NO_CALLS, call(first, "alarm")), 0.2, { taken: false, hot: true });

      expect(play(addCall(calls, call(second, "alarm")), 8, { taken: false, hot: true }).seen.map(({ name }) => name)).toEqual([first, second]);
    }
  });

  it("wait while a round's title is up, and say again what it cut off unread", () => {
    const calls = play(addCall(NO_CALLS, call("Lights Out")), 0.3).calls;

    expect(calls.up?.call.name).toBe("Lights Out");

    const held = play(calls, 2, { taken: true, hot: false });

    expect(held.seen).toEqual([]);
    expect(play(held.calls, 1).seen.map(({ name }) => name)).toEqual(["Lights Out"]);
  });

  it("keep news for when the fight cools", () => {
    const hot = play(addCall(NO_CALLS, call("Unlocked", "news")), 10, { taken: false, hot: true });

    expect(hot.seen).toEqual([]);
    expect(play(hot.calls, 1).seen).toHaveLength(1);
  });

  it("drop hype that comes too late, and let what matters cut it short", () => {
    const busy = play(addCall(NO_CALLS, call("Goal met")), 0.2).calls;

    expect(play(addCall(busy, call("Rampage", "hype")), 10).seen.map(({ name }) => name)).toEqual(["Goal met"]);

    const hype = play(addCall(NO_CALLS, call("Rampage", "hype")), 0.2).calls;
    const { seen } = play(addCall(hype, call("Goal met")), 10);

    expect(seen.map(({ name }) => name)).toEqual(["Rampage", "Goal met"]);
    expect(seen[0]?.seconds).toBeLessThan(RULES.hype);
    expect(seen[0]?.seconds).toBeGreaterThan(RULES.glance / 2);
  });

  it("let an alarm cut in, and go back to what it cut off", () => {
    const calls = addCall(play(addCall(NO_CALLS, call("Goal met")), 0.3).calls, call("Second wind", "alarm"));
    const { seen } = play(calls, 10);

    expect(calls.up?.call.name).toBe("Goal met");
    expect(seen.map(({ name }) => name)).toEqual(["Second wind", "Goal met"]);
  });

  it("grow a burst in place", () => {
    const small = play(addCall(NO_CALLS, call("Elimination", "hype", { tier: 1, counts: "burst" })), 0.2).calls;
    const grown = addCall(small, call("Annihilation", "hype", { tier: 2, counts: "burst" }));

    expect(grown.up?.call.name).toBe("Annihilation");
    expect(grown.waiting).toEqual([]);
  });

  it("don't repeat hype that's no bigger within a while", () => {
    const calls = addCall(NO_CALLS, call("Elimination", "hype", { tier: 1 }));

    expect(hypeDue(calls, 1, RULES)).toBe(false);
    expect(hypeDue(calls, 2, RULES)).toBe(true);
    expect(hypeDue(play(calls, RULES.repeat + 0.1).calls, 1, RULES)).toBe(true);
  });

  it("sound as they come up, once", () => {
    let rung = 0;
    const ring = (): void => {
      rung += 1;
    };
    const calls = addCall(addCall(NO_CALLS, call("Goal met")), call("New threat", "word", { shown: ring }));

    expect(rung).toBe(0);
    play(calls, 10);
    expect(rung).toBe(1);
  });
});
