import type { Zombie } from "../src/actors/characters/zombie";
import type { TZombieKind } from "../src/content/zombies";
import type { TPowerState } from "../src/core/powers";

import { describe, expect, it, vi } from "vitest";

import { voiceOf } from "../src/content/attacks";
import { ZOMBIES } from "../src/content/zombies";
import { createPowers } from "../src/core/powers";
import { Attacks } from "../src/systems/attacks";



/**
 * Whatever's called on it is written down, and nothing comes of it.
 *
 * @param heard What's written down
 * @returns It
 */
function recorder<T>(heard: string[]): T {
  return new Proxy({}, { get: (_, name) => () => heard.push(String(name)) }) as T;
}

/**
 * Sets up the attacks with everything they show and play written down.
 *
 * @param near How loud everything is where the player stands
 * @returns Them, what was played, what was shown and what shook the screen
 */
function stage(near = 1): { attacks: Attacks; played: string[]; shown: string[]; shake: ReturnType<typeof vi.fn> } {
  const played: string[] = [];
  const shown: string[] = [];
  const shake = vi.fn();

  return {
    attacks: new Attacks({ fx: recorder(shown), synth: () => recorder(played), play: id => void played.push(id), heard: () => near, shake, random: () => 0 }),
    played,
    shown,
    shake,
  };
}

/**
 * Makes a zombie, as far as its attacks are concerned.
 *
 * @param kind Which
 * @param powers What it's up to
 * @param rushing Whether it's charging
 * @returns It
 */
function zombie(kind: TZombieKind, powers: TPowerState = createPowers(0), rushing = false): Zombie {
  return { kind, powers, rushing, pos: { x: 0, y: 0 }, bodyCenter: { x: 0, y: -10 }, facingTo: { x: 1, y: 0 } } as unknown as Zombie;
}

/**
 * Has a zombie ready a move.
 *
 * @param move Which
 * @returns What it's up to
 */
function readying(move: TPowerState["move"]): TPowerState {
  return { phase: "windup", move, timer: 0.5, cooldown: 0, direction: { x: 1, y: 0 } };
}

describe("the horde's special attacks", () => {
  it("warn by sound as they're readied, once each time", () => {
    const { attacks, played } = stage();
    const brute = zombie("brute", readying("charge"));

    attacks.update([brute], 0.1);
    attacks.update([brute], 0.1);
    expect(played).toEqual(["growl", "growl"]);

    brute.powers = createPowers(0);
    attacks.update([brute], 1);
    brute.powers = readying("charge");
    attacks.update([brute], 0.1);
    expect(played).toHaveLength(4);
  });

  it("sound like whoever makes them", () => {
    const heard = (kind: TZombieKind, move: TPowerState["move"]): string[] => {
      const { attacks, played } = stage();

      attacks.update([zombie(kind, readying(move))], 0.01);

      return played;
    };

    expect(heard("sawyer", "charge")).toEqual(["rev"]);
    expect(heard("matriarch", "volley")).toEqual(["gurgle"]);
    expect(heard("boss", "volley")).toEqual(["growl", "rumble"]);
    expect(heard("gravecaller", "summon")).toEqual(["dirge", "rumble"]);
    expect(heard("screamer", "scream")).toEqual(["dread"]);
  });

  it("don't drown the street when a crowd readies them at once, but a boss is always heard", () => {
    const { attacks, played } = stage();

    attacks.update(Array.from({ length: 5 }, () => zombie("spitter", readying("spit"))), 0.01);
    expect(played).toEqual(["gurgle"]);

    attacks.update([zombie("matriarch", readying("volley"))], 0.01);
    expect(played).toEqual(["gurgle", "gurgle"]);
  });

  it("neither show nor sound out of earshot", () => {
    const { attacks, played, shown, shake } = stage(0);

    attacks.update([zombie("boss", readying("slam")), zombie("brute", createPowers(0), true)], 0.5);
    expect([...played, ...shown]).toEqual([]);
    expect(shake).not.toHaveBeenCalled();
  });

  it("pound the ground on a charge, in step", () => {
    const { attacks, played, shake } = stage();
    const brute = zombie("brute", createPowers(0), true);

    for (let frame = 0; frame < 60; frame++) {
      attacks.update([brute], 1 / 60);
    }

    expect(played.filter(sound => sound === "thump")).toHaveLength(5);
    expect(shake).toHaveBeenCalledTimes(5);
  });

  it("are deeper the bigger whoever makes them", () => {
    const depths = (["leaper", "brute", "butcher", "boss"] as const).map(kind => voiceOf(kind).growl);

    expect(depths).toEqual([...depths].sort((one, other) => other - one));
  });

  it("give every zombie with a special attack a sound to warn with", () => {
    for (const kind of Object.keys(ZOMBIES) as TZombieKind[]) {
      for (const move of Object.keys(ZOMBIES[kind].moves) as TPowerState["move"][]) {
        const { attacks, played } = stage();

        attacks.update([zombie(kind, readying(move))], 0.01);
        expect(played.length, `${kind}'s ${move}`).toBeGreaterThan(0);
      }
    }
  });
});
