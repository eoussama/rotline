import type { TNullable } from "@eoussama/core";
import type { Material } from "excalibur";
import type { Stage } from "../art/stage";
import type { TFire } from "../core/fragment";
import type { TPool, TSmoke } from "../core/hazards";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";

import { Actor, Circle, Color, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { circleTouchesBox, distance } from "../core/vec";
import { FLAME_FOOT, SMOKE_START } from "../fx/ground-shaders";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";



/**
 * What fires tell the scene, for light, embers and steam.
 */
export interface TFireListeners {
  /** A fire in view flickered: where its flames start, and the ground it burns on */
  readonly flicker: (at: TVec, ground: TVec) => void;
  /** A wreck the rain put out steamed */
  readonly steam: (at: TVec) => void;
}

/**
 * How large each fire's flames are drawn, in world units, and in how many sizes, a unit apart, which sets
 * each flickering its own way.
 */
const FLAMES = { width: 60, height: 74, sizes: 7 } as const;

/**
 * Smoke's reach over the ground where it chokes, in world units; how large its plume is drawn, in how many
 * sizes, and how far up the flames it starts; and how high it hangs, over everyone.
 */
const SMOKE = { reach: 40, width: 190, height: 150, sizes: 7, up: 14, depth: 8.2, color: Color.fromHex("#2a2724") } as const;

/**
 * How far out of view a fire still burns, so it's burning before it comes into view.
 */
const NEAR = 120;

/**
 * Seconds between a fire's flickers, and between the puffs of steam off a wreck in the rain.
 */
const FLICKER_EVERY = 0.13;
const STEAM_EVERY = 0.9;

/**
 * One fire: where it burns, and its patch of burning ground and cloud of smoke.
 */
interface TBurning {
  readonly at: TVec;
  /** Where its flames start, up off the ground */
  readonly flames: TVec;
  readonly pool: TPool;
  readonly smoke: TSmoke;
  /** What shows its flames and smoke, once it has burned */
  readonly views: Actor[];
}

/**
 * Flames lit on something that caught fire, such as a car, for whoever lit them to tend.
 */
export class Blaze {
  flames: TVec;
  ground: TVec;
  /** What shows them, or `null` where shaders don't run */
  readonly view: TNullable<Actor>;

  /**
   * Lights them.
   *
   * @param flames Where they start
   * @param ground The ground they burn over
   * @param view What shows them, if anything does
   */
  constructor(flames: TVec, ground: TVec, view: TNullable<Actor>) {
    this.flames = flames;
    this.ground = ground;
    this.view = view;
  }

  /**
   * Has them burn somewhere else, as what's on fire is driven along.
   *
   * @param flames Where they start
   * @param ground The ground they burn over
   * @param depth Their draw order
   */
  move(flames: TVec, ground: TVec, depth: number): void {
    this.flames = flames;
    this.ground = ground;

    if (this.view) {
      this.view.pos.setTo(flames.x, flames.y + FLAME_FOOT);
      this.view.z = depth;
    }
  }

  /**
   * Has them burn higher or lower.
   *
   * @param size How large they are, against a burning wreck's
   */
  resize(size: number): void {
    this.view?.scale.setTo(size, size);
  }
}

/**
 * What burns around the town: wrecks and heaps on fire, each with a patch of ground no one crosses
 * unhurt and a cloud of smoke beside it. In the rain nothing burns, and wrecks only steam.
 */
export class Fires {
  readonly #stage: Stage;
  readonly #on: TFireListeners;
  /** Whether it's raining, which puts them all out */
  #wet: boolean;
  /** What draws flames and smoke, readied with the town's first fire to burn and shared by them all */
  #looks: TNullable<{ readonly flame: TNullable<Material>; readonly smog: TNullable<Material> }> = null;
  readonly #burning: TBurning[] = [];
  /** What caught fire since */
  readonly #lit = new Set<Blaze>();
  /** Those near what the camera shows */
  #near: readonly TBurning[] = [];
  #since = 0;

  /**
   * Starts with nothing burning; the town adds fires as it's built.
   *
   * @param stage The town's stage
   * @param wet Whether it's raining
   * @param on What to call as they burn
   */
  constructor(stage: Stage, wet: boolean, on: TFireListeners) {
    this.#stage = stage;
    this.#wet = wet;
    this.#on = on;
  }

  /**
   * Whether it's raining, which puts every fire out.
   *
   * @returns Whether it is
   */
  get wet(): boolean {
    return this.#wet;
  }

  /**
   * Lets the rain put every fire out, or lights them again once it's dry, as the weather turns.
   *
   * @param wet Whether it's raining
   */
  set wet(wet: boolean) {
    this.#wet = wet;
    this.#burning.forEach((fire, own) => this.#show(fire, own));
  }

  /**
   * Lights new fires.
   *
   * @param fires Where they burn, in tiles
   */
  add(fires: readonly TFire[]): void {
    const { tileSize } = SETTINGS;
    const { reach } = SETTINGS.fires;

    for (const { x, y, up, smoke } of fires) {
      const at = { x: x * tileSize, y: y * tileSize };
      const flames = { x: at.x, y: at.y - up * tileSize };
      const cloud = { position: { x: at.x + smoke.x * tileSize, y: at.y + smoke.y * tileSize }, radius: SMOKE.reach };
      // Told from the last by its size, which has its flames flicker and its smoke billow their own way.
      const own = this.#burning.length;

      const fire: TBurning = { at, flames, pool: { kind: "fire", position: at, radius: reach, life: Infinity, wild: true }, smoke: cloud, views: [] };

      this.#burning.push(fire);
      this.#show(fire, own);
    }
  }

  /**
   * Shows a fire's flames and smoke while it's dry, and none in the rain.
   *
   * @param fire The fire
   * @param own Which it is
   */
  #show(fire: TBurning, own: number): void {
    const { at, flames, pool, smoke, views } = fire;

    if (!this.#wet && views.length === 0) {
      views.push(...[this.#kindle(flames, depthAt(at.y + pool.radius), own), this.#hang(smoke, flames, own)].filter(isDefined));
    }

    for (const view of views) {
      view.graphics.isVisible = !this.#wet;
    }
  }

  /**
   * The burning ground near the players.
   *
   * @returns The pools of fire
   */
  get pools(): readonly TPool[] {
    return this.#wet ? [] : this.#near.map(({ pool }) => pool);
  }

  /**
   * The smoke near the players.
   *
   * @returns The clouds
   */
  get smoke(): readonly TSmoke[] {
    return this.#wet ? [] : this.#near.map(({ smoke }) => smoke);
  }

  /**
   * Finds how close the nearest fire is, for how loud it crackles.
   *
   * @param at Where from
   * @returns How far off it is, or `Infinity` with none near
   */
  closest(at: TVec): number {
    return this.#wet ? Infinity : Math.min(Infinity, ...this.#near.map(fire => distance(fire.at, at)), ...Array.from(this.#lit, ({ ground }) => distance(ground, at)));
  }

  /**
   * Sets something about town on fire: it flickers and crackles as the town's own fires do, but neither the
   * ground by it nor its smoke harms anyone.
   *
   * @param flames Where its flames start
   * @param ground The ground they burn over
   * @param depth Their draw order
   * @param own Tells it from other fires, to flicker its own way
   * @returns Its flames
   */
  light(flames: TVec, ground: TVec, depth: number, own: number): Blaze {
    const blaze = new Blaze(flames, ground, this.#kindle(flames, depth, own));

    this.#lit.add(blaze);

    return blaze;
  }

  /**
   * Puts out what was set on fire.
   *
   * @param blaze Its flames
   */
  douse(blaze: Blaze): void {
    this.#lit.delete(blaze);

    if (blaze.view) {
      this.#stage.remove(blaze.view);
    }
  }

  /**
   * Lets the fires near the camera flicker, or steam in the rain, and finds those that burn near anyone.
   *
   * @param view What the camera shows, in world units
   * @param seconds The frame time
   * @param views What every player sees
   */
  update(view: TBox, seconds: number, views: readonly TBox[]): void {
    this.#near = this.#burning.filter(({ at }) => views.some(seen => circleTouchesBox(at, NEAR, seen)));
    this.#since += seconds;

    if (this.#since < (this.#wet ? STEAM_EVERY : FLICKER_EVERY)) {
      return;
    }

    this.#since = 0;

    for (const { at, flames } of this.#near.filter(fire => circleTouchesBox(fire.at, NEAR, view))) {
      if (this.#wet) {
        this.#on.steam(flames);
      }
      else {
        this.#on.flicker(flames, at);
      }
    }

    for (const { flames, ground } of this.#lit) {
      if (!this.#wet && circleTouchesBox(ground, NEAR, view)) {
        this.#on.flicker(flames, ground);
      }
    }
  }

  /**
   * What flames and smoke are drawn with.
   *
   * @returns The materials
   */
  get #drawn(): { readonly flame: TNullable<Material>; readonly smog: TNullable<Material> } {
    this.#looks ??= { flame: shaderMaterial(this.#stage.scene, "flame"), smog: shaderMaterial(this.#stage.scene, "smog") };

    return this.#looks;
  }

  /**
   * Stands flames up.
   *
   * @param at Where they start
   * @param depth Their draw order
   * @param own Which fire it is
   * @returns What shows them, or `null` where shaders don't run
   */
  #kindle(at: TVec, depth: number, own: number): TNullable<Actor> {
    const { flame } = this.#drawn;

    if (!flame) {
      return null;
    }

    const flames = new Actor({ pos: vec(at.x, at.y + FLAME_FOOT), anchor: vec(0.5, 1), z: depth });

    useShader(flames, flame, FLAMES.width + (own % FLAMES.sizes), FLAMES.height);

    return this.#stage.add(flames);
  }

  /**
   * Hangs a fire's smoke over the ground: a plume off its flames, drifting to the side it chokes.
   *
   * @param cloud Where it chokes
   * @param flames Where the flames start
   * @param own Which fire it is
   * @returns What shows it
   */
  #hang(cloud: TSmoke, flames: TVec, own: number): Actor {
    const plume = new Actor({ pos: vec(cloud.position.x, cloud.position.y), z: SMOKE.depth });
    const { smog } = this.#drawn;

    if (smog) {
      const width = SMOKE.width + (own % SMOKE.sizes);
      const left = cloud.position.x < flames.x;

      useShader(plume, smog, width, SMOKE.height);
      // It leaves the flames near its quad's lower corner.
      plume.pos.setTo(flames.x + (left ? SMOKE_START.left : -SMOKE_START.left), flames.y - SMOKE.up + SMOKE_START.bottom);
      plume.anchor.setTo(left ? 1 : 0, 1);
      plume.graphics.flipHorizontal = left;
    }
    else {
      plume.graphics.use(new Circle({ radius: cloud.radius, color: SMOKE.color }));
      plume.graphics.opacity = 0.4;
    }

    return this.#stage.add(plume);
  }
}
