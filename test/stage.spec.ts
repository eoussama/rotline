import type { Actor, Scene } from "excalibur";

import { describe, expect, it } from "vitest";

import { inScene, Stage } from "../src/art/stage";



/**
 * How wide and tall a chunk of town is in these tests, in world units.
 */
const CHUNK = 100;

/**
 * A scene that records what it holds, the way Excalibur marks an actor taken out of it.
 *
 * @returns The scene and the set it fills
 */
function fakeScene() {
  const held = new Set<Actor>();
  const scene = {
    add: (actor: Actor) => {
      Object.assign(actor, { scene, isActive: true });
      held.add(actor);
    },
    remove: (actor: Actor) => {
      Object.assign(actor, { scene: null, isActive: false });
      held.delete(actor);
    },
  };

  return { held, scene: scene as unknown as Scene };
}

/**
 * An actor standing at a point, never added to a scene yet, its image reaching right and up from
 * there, or showing nothing.
 *
 * @param x Where it stands, across
 * @param y Where it stands, down
 * @param width How far right its image reaches
 * @param height How far up its image reaches
 * @returns The actor
 */
function actorAt(x: number, y: number, width = 0, height = 0): Actor {
  const actor = { pos: { x, y }, isActive: true, scene: null, body: { sleep: () => {} }, actions: { fade: () => {} }, graphics: { opacity: 1, get bounds() {
    return { left: actor.pos.x, top: actor.pos.y - height, right: actor.pos.x + width, bottom: actor.pos.y };
  } } };

  return actor as unknown as Actor;
}

/**
 * A camera view around a point, the size of two chunks by one.
 *
 * @param x Its middle, across
 * @param y Its middle, down
 * @returns The view
 */
function viewAt(x: number, y: number) {
  return { left: x - CHUNK, top: y - CHUNK / 2, right: x + CHUNK, bottom: y + CHUNK / 2 };
}

describe("stage", () => {
  it("keeps only the town near the camera in the scene", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const near = stage.add(actorAt(50, 50));
    const far = stage.add(actorAt(5000, 50));

    stage.update(viewAt(50, 50));
    expect(held.has(near)).toBe(true);
    expect(held.has(far)).toBe(false);

    stage.update(viewAt(5000, 50));
    expect(held.has(near)).toBe(false);
    expect(held.has(far)).toBe(true);
    expect(inScene(far)).toBe(true);
    expect(inScene(near)).toBe(false);
  });

  it("puts what's added near the camera straight into the scene", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);

    stage.update(viewAt(50, 50));

    expect(held.has(stage.add(actorAt(80, 20)))).toBe(true);
    expect(held.has(stage.add(actorAt(4000, 20)))).toBe(false);
  });

  it("doesn't swap a stretch out the moment the camera steps past it and back", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const edge = stage.add(actorAt(-120, 50));

    stage.update(viewAt(50, 50));
    expect(held.has(edge)).toBe(true);

    stage.update(viewAt(200, 50));
    expect(held.has(edge)).toBe(true);
  });

  it("brings in an actor whose image reaches into view, wherever it stands", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const wide = stage.add(actorAt(-600, 50, 700, 40));
    const tall = stage.add(actorAt(50, 900, 20, 860));

    stage.update(viewAt(50, 50));

    expect(held.has(wide)).toBe(true);
    expect(held.has(tall)).toBe(true);
  });

  it("keeps pinned actors in the scene wherever the camera is", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const sign = stage.add(actorAt(0, 0), true);

    stage.update(viewAt(9000, 9000));

    expect(held.has(sign)).toBe(true);
  });

  it("files a moved actor again where it is when its old stretch leaves", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const carried = stage.add(actorAt(50, 50));

    stage.update(viewAt(50, 50));
    carried.pos.x = 5000;
    stage.update(viewAt(5000, 50));
    expect(held.has(carried)).toBe(true);

    stage.update(viewAt(50, 50));
    expect(held.has(carried)).toBe(false);
  });

  it("files a thing put down far away where it lands, even one that sat still while carried", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const shadow = stage.add(actorAt(50, 50));

    // Hidden where it was lifted while the player walks off with the prop...
    stage.update(viewAt(50, 50));
    stage.update(viewAt(5000, 50));
    expect(held.has(shadow)).toBe(false);

    // ...then laid under it where it's set down.
    shadow.pos.x = 5000;
    stage.moved(shadow);
    expect(held.has(shadow)).toBe(true);

    stage.update(viewAt(50, 50));
    expect(held.has(shadow)).toBe(false);
  });

  it("never brings back what was taken out for good", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);
    const door = stage.add(actorAt(50, 50));

    stage.update(viewAt(50, 50));
    stage.remove(door);
    stage.update(viewAt(5000, 50));
    stage.update(viewAt(50, 50));

    expect(held.has(door)).toBe(false);
  });

  it("takes the whole town out of the scene when cleared", () => {
    const { held, scene } = fakeScene();
    const stage = new Stage(scene, CHUNK);

    stage.add(actorAt(50, 50));
    stage.add(actorAt(60, 60), true);
    stage.update(viewAt(50, 50));
    stage.clear();

    expect(held.size).toBe(0);
  });
});
