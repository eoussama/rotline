import type { TCue } from "../src/systems/cues";
import type { Feedback } from "../src/systems/feedback";

import { describe, expect, it, vi } from "vitest";

import { PLAIN_SHOT } from "../src/actors/bullet";
import { MODIFIERS } from "../src/content/modifiers";
import { Turn } from "../src/core/turn";
import { CUES, isCue, isPlain, placeOf, playCue, relayCues } from "../src/systems/cues";



/**
 * Feedback that only writes down what it's told, and which of it is someone else's.
 *
 * @returns It, and what it was told
 */
function listener(): { feedback: Feedback; told: string[] } {
  const told: string[] = [];
  let across = false;
  const feedback = {
    across: (at: { x: number }, act: () => void) => {
      across = true;
      told.push(`from ${at.x}`);
      act();
      across = false;
    },
  } as Record<string, unknown>;

  for (const id of Object.keys(CUES)) {
    feedback[id] = () => told.push(across ? `${id}, theirs` : id);
  }

  return { feedback: feedback as unknown as Feedback, told };
}

describe("cues", () => {
  it("finds where one happens from what it tells of", () => {
    expect(placeOf(["pop", { x: 3, y: 4 }, 20])).toEqual({ x: 3, y: 4 });
    expect(placeOf([[{ x: 1, y: 2 }, { x: 9, y: 9 }]])).toEqual({ x: 1, y: 2 });
    expect(placeOf(["buy", null, 3])).toBeNull();
  });

  it("are only those there are", () => {
    expect(["reload", "constructor", "toString", "across"].map(isCue)).toEqual([true, false, false, false]);
  });

  it("show no words but the game's own", () => {
    const at = { x: 0, y: 0 };
    const plain = (id: keyof typeof CUES, ...about: unknown[]): boolean => isPlain({ id, seat: 1, about });
    const [twist] = Object.values(MODIFIERS);

    expect(["Sam", "Lis 2", "Sam 5", "Buy my things", undefined].map(name => plain("came", at, name))).toEqual([true, true, false, false, false]);
    expect(["Vex", "Vex!"].map(name => plain("downed", name))).toEqual([true, false]);
    expect([twist, null, undefined, { ...twist, name: "Buy my things" }].map(told => plain("roundStarted", false, told))).toEqual([true, true, true, false]);
    expect(plain("reload", "pistol")).toBe(true);
  });

  it("shows the player's own doings as they always are", () => {
    const { feedback, told } = listener();
    const stage = { feedback, turn: new Turn(), at: () => ({ x: 0, y: 0 }), sees: () => false };

    playCue(stage, { id: "reload", seat: 0, about: ["pistol"] });
    playCue(stage, { id: "dash", seat: 0, about: [{ x: 5, y: 5 }, 0] });

    expect(told).toEqual(["reload", "dash"]);
  });

  it("keeps what's only for someone else to themselves, and shows the rest from where they are", () => {
    const { feedback, told } = listener();
    const stage = { feedback, turn: new Turn(), at: (seat: number) => ({ x: seat * 100, y: 0 }), sees: () => false };

    playCue(stage, { id: "reload", seat: 1, about: ["pistol"] });
    playCue(stage, { id: "dash", seat: 1, about: [{ x: 5, y: 5 }, 0] });

    expect(told).toEqual(["from 100", "dash, theirs"]);
  });

  it("shows what's for everyone in full where it's seen, and from afar where it isn't", () => {
    const { feedback, told } = listener();
    const stage = { feedback, turn: new Turn(), at: () => ({ x: 0, y: 0 }), sees: ({ x }: { x: number }) => x < 100 };

    playCue(stage, { id: "explode", seat: 1, about: ["barrel", { x: 50, y: 0 }, 60] });
    playCue(stage, { id: "explode", seat: 1, about: ["barrel", { x: 500, y: 0 }, 60] });
    // A nuke is felt wherever it goes off, and so is what has no place, such as a round starting.
    playCue(stage, { id: "explode", seat: 1, about: ["nuke", { x: 500, y: 0 }, 60] });
    playCue(stage, { id: "roundStarted", seat: 0, about: [true, null] });

    expect(told).toEqual(["explode", "from 500", "explode, theirs", "explode", "roundStarted"]);
  });

  it("passes each on with whose turn it was, after showing it here", () => {
    const { feedback, told } = listener();
    const turn = new Turn();
    const pass = vi.fn();
    const cues = relayCues({ feedback, turn, at: () => ({ x: 7, y: 0 }), sees: () => true }, pass);

    cues.combo(1, 2);
    turn.as(2, () => cues.combo(3, 4));

    expect(told).toEqual(["combo"]);
    expect(pass.mock.calls.map(([cue]) => cue as unknown)).toEqual([{ id: "combo", seat: 0, about: [1, 2], foretold: false }, { id: "combo", seat: 2, about: [3, 4], foretold: false }]);
  });

  it("doesn't pass on what every device works out by itself", () => {
    const { feedback, told } = listener();
    const pass = vi.fn();
    const cues = relayCues({ feedback, turn: new Turn(), at: () => ({ x: 7, y: 0 }), sees: () => true }, pass);

    cues.ricochet({ x: 1, y: 1 }, { x: 1, y: 0 });

    expect(told).toEqual(["ricochet"]);
    expect(pass).not.toHaveBeenCalled();
  });

  it("marks what follows from a player's own order, but never that it killed", () => {
    const { feedback } = listener();
    const turn = new Turn();
    const pass = vi.fn();
    const cues = relayCues({ feedback, turn, at: () => ({ x: 7, y: 0 }), sees: () => true }, pass);

    turn.as(1, () => turn.foretell(() => {
      cues.reload("pistol");
      cues.confirm(false, PLAIN_SHOT);
      cues.confirm(true, PLAIN_SHOT);
      cues.combo(1, 2);
      turn.decide(() => cues.reload("smg"));
    }));

    expect(pass.mock.calls.map(([cue]) => (cue as TCue).foretold)).toEqual([true, true, false, false, false]);
  });

  it("tells whether a killing hit was a critical one, so whoever fired sees it marked as one", () => {
    const { feedback } = listener();
    const pass = vi.fn();
    const cues = relayCues({ feedback, turn: new Turn(), at: () => ({ x: 7, y: 0 }), sees: () => true }, pass);

    cues.confirm(true, PLAIN_SHOT, true);

    expect(pass.mock.calls.map(([cue]) => (cue as TCue).about)).toEqual([[true, PLAIN_SHOT, true]]);
  });

  it("shows on a device that follows only what it knows by itself, and passes nothing on", () => {
    const { feedback, told } = listener();
    const turn = new Turn();
    const pass = vi.fn();
    const cues = relayCues({ feedback, turn, at: () => ({ x: 7, y: 0 }), sees: () => true }, pass);

    turn.follows = true;
    turn.here = 1;
    turn.seat = 1;
    cues.reload("pistol");
    cues.ricochet({ x: 1, y: 1 }, { x: 1, y: 0 });
    turn.foretell(() => {
      cues.reload("pistol");
      cues.combo(1, 2);
      turn.as(0, () => cues.reload("pistol"));
    });

    expect(told).toEqual(["ricochet", "reload"]);
    expect(pass).not.toHaveBeenCalled();
  });
});
