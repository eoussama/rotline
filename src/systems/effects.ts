import type { TNullable } from "@eoussama/core";
import type { Material, Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TPool } from "../core/hazards";
import type { TVec } from "../core/vec";

import { Actor, Circle, Color, Rectangle, vec } from "excalibur";

import { ZOMBIES } from "../content/zombies";
import { agePools, poolAt } from "../core/hazards";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Warnings and pools lie on the ground, under everyone.
 */
const GROUND_DEPTH = -0.4;

/**
 * Pools fade out over their last this many seconds.
 */
const POOL_FADE = 1.5;

/**
 * The effects' colors.
 */
const COLORS = {
  warning: Color.fromHex("#e0443a"),
  acid: Color.fromHex("#8dff6a"),
  fire: Color.fromHex("#ff7a2a"),
} as const;

/**
 * The sizes the warning and pool quads are drawn at, before scaling: shaders fill them.
 */
const LANE_LENGTH = 64;
const LANE_WIDTH = 16;
const ZONE_SIZE = 128;

/**
 * How many warnings are made before play, each compiling its shader then, rather than when a
 * crowd of big zombies warms up at once.
 */
const WARNINGS_STOCKED = 8;

/**
 * The warning a big zombie gives before a move: a striped lane along its charge, or a striped
 * ring around its slam, filling as the move comes. One per zombie warming up, reused.
 */
class Warning extends Actor {
  readonly #lane = new Rectangle({ width: LANE_LENGTH, height: LANE_WIDTH, color: COLORS.warning });
  readonly #ring = new Rectangle({ width: ZONE_SIZE, height: ZONE_SIZE, color: COLORS.warning });
  /** Its own shader, since each warning fills at its own pace; `null` without WebGL */
  readonly #material: TNullable<Material>;

  /**
   * Creates a warning.
   *
   * @param scene The scene, whose engine draws its shader
   */
  constructor(scene: Scene) {
    super({ z: GROUND_DEPTH });
    this.#material = shaderMaterial(scene, "hazard", { u_progress: 0, u_ring: 0, u_area: vec(LANE_LENGTH, LANE_WIDTH), u_tone: COLORS.warning });
    this.graphics.material = this.#material;
  }

  /**
   * Shows the warning for a zombie warming up a move.
   *
   * @param zombie The zombie
   */
  showFor(zombie: Zombie): void {
    const { move, direction, timer } = zombie.powers;
    const rules = ZOMBIES[zombie.kind].moves[move];
    const progress = rules ? 1 - timer / rules.windup : 1;
    const ring = move === "slam";

    this.pos.setTo(zombie.pos.x, zombie.pos.y);
    // Brighter as the move gets closer.
    this.graphics.opacity = this.#material ? 0.6 + 0.4 * progress : 0.2 + 0.35 * progress;

    if (this.#material) {
      this.#material.uniforms.u_progress = progress;
      this.#material.uniforms.u_ring = ring ? 1 : 0;
    }

    if (ring) {
      const diameter = SETTINGS.powers.slamRadius * 2;
      const size = diameter / ZONE_SIZE;

      this.#area(diameter, diameter);
      this.scale.setTo(size, size);
      this.rotation = 0;
      this.anchor = vec(0.5, 0.5);
      this.graphics.use(this.#ring);

      return;
    }

    // As long as the dash will run (speed times its duration), and as wide as it hits: its body
    // and the player's side by side, and the little extra a charge reaches.
    const reach = zombie.speed * SETTINGS.powers.chargeSpeed * (rules?.duration ?? 0);
    const width = (ZOMBIES[zombie.kind].radius + SETTINGS.player.radius + SETTINGS.powers.chargeGrace) * 2;

    this.#area(reach, width);
    this.scale.setTo(reach / LANE_LENGTH, width / LANE_WIDTH);
    this.anchor = vec(0, 0.5);
    this.rotation = Math.atan2(direction.y, direction.x);
    this.graphics.use(this.#lane);
  }

  /**
   * Tells the shader how big the warning is in the world, so its marks keep their size.
   *
   * @param length Its length, or a ring's diameter
   * @param width Its width
   */
  #area(length: number, width: number): void {
    if (this.#material) {
      this.#material.uniforms.u_area = vec(length, width);
    }
  }
}

/**
 * A pool of acid bubbling on the ground, or a patch of it on fire.
 */
class Pool extends Actor {
  /**
   * Creates a pool.
   *
   * @param kind What's in it
   * @param material The shader every pool of its kind shares, or `null` without WebGL
   */
  constructor(kind: TPool["kind"], material: TNullable<Material>) {
    super({ z: GROUND_DEPTH });
    if (material) {
      useShader(this, material, ZONE_SIZE, ZONE_SIZE);
    }
    else {
      this.graphics.use(new Circle({ radius: ZONE_SIZE / 2, color: COLORS[kind] }));
    }
  }

  /**
   * Shows a pool.
   *
   * @param pool The pool
   */
  show(pool: TPool): void {
    const size = (pool.radius * 2) / ZONE_SIZE;

    this.pos.setTo(pool.position.x, pool.position.y);
    this.scale.setTo(size, size);
    this.graphics.opacity = (this.graphics.material ? 0.9 : 0.45) * Math.min(1, pool.life / POOL_FADE);
  }
}

/**
 * Shows one view per item, keeping the views already shown and only adding or removing the
 * difference, so nothing is added to the scene and taken out again every frame.
 *
 * @param views The pool of views
 * @param items The items to show
 * @param show Shows an item in a view
 */
function showAll<V, T>(views: ActorPool<V>, items: readonly T[], show: (view: V, item: T) => void): void {
  let index = 0;

  views.sweep(() => index++ < items.length);

  while (views.active.length < items.length) {
    views.acquire();
  }

  items.forEach((item, at) => {
    const view = views.active[at];

    if (view) {
      show(view, item);
    }
  });
}

/**
 * What happens on the ground besides the fighting: warnings before big zombies' moves, and the
 * pools of acid and fire zombies leave behind, which burn the player.
 */
export class Effects {
  readonly #warnings: ActorPool<Warning>;
  readonly #poolViews: Readonly<Record<TPool["kind"], ActorPool<Pool>>>;
  #pools: TPool[] = [];

  /**
   * Creates the effects.
   *
   * @param scene The scene they're drawn in
   */
  constructor(scene: Scene) {
    const views = (kind: TPool["kind"]): ActorPool<Pool> => {
      const material = shaderMaterial(scene, kind);

      return new ActorPool<Pool>(scene, () => new Pool(kind, material));
    };

    this.#warnings = new ActorPool<Warning>(scene, () => new Warning(scene)).stock(WARNINGS_STOCKED);
    this.#poolViews = { acid: views("acid"), fire: views("fire") };
  }

  /**
   * Leaves a pool on the ground.
   *
   * @param position Where
   * @param kind What's in it
   */
  spill(position: TVec, kind: TPool["kind"] = "acid"): void {
    const { radius, life } = SETTINGS.pools[kind];

    this.#pools.push({ kind, position: { x: position.x, y: position.y }, radius, life });
  }

  /**
   * Clears everything, for a new run.
   */
  reset(): void {
    this.#warnings.reset();
    this.#poolViews.acid.reset();
    this.#poolViews.fire.reset();
    this.#pools = [];
  }

  /**
   * Ages pools, shows the warnings of zombies warming up, and hurts a player standing in one.
   *
   * @param zombies The living zombies
   * @param player The player
   * @param seconds The frame time
   */
  update(zombies: readonly Zombie[], player: Player, seconds: number): void {
    showAll(this.#warnings, zombies.filter(zombie => zombie.powers.phase === "windup"), (view, zombie) => view.showFor(zombie));
    this.#pools = agePools(this.#pools, seconds);

    for (const kind of ["acid", "fire"] as const) {
      const pools = this.#pools.filter(pool => pool.kind === kind);

      showAll(this.#poolViews[kind], pools, (view, pool) => view.show(pool));

      // Acid eats at them in the middle of a fire too.
      if (poolAt(pools, player.pos)) {
        player.hurt(SETTINGS.pools[kind].damage * seconds, kind === "fire");
      }
    }
  }
}
