import type { Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TAcidPool } from "../core/hazards";
import type { TVec } from "../core/vec";

import { Actor, Circle, Color, Rectangle, vec } from "excalibur";

import { ZOMBIES } from "../content/zombies";
import { agePools, inAcid } from "../core/hazards";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Warnings and pools lie on the ground, under everyone; bursts flash above everyone.
 */
const GROUND_DEPTH = -0.4;
const BURST_DEPTH = 9;

/**
 * Seconds a burst takes to fade.
 */
const BURST_SECONDS = 0.35;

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
  fire: Color.fromHex("#ff9a3d"),
} as const;

/**
 * A short-lived flash, such as a bloater bursting or a boss slamming the ground.
 */
class Burst extends Actor {
  life = 0;
  readonly #circle = new Circle({ radius: 1, color: Color.Transparent, lineWidth: 6 });

  /**
   * Creates a burst.
   */
  constructor() {
    super({ z: BURST_DEPTH });
    this.graphics.use(this.#circle);
  }

  /**
   * Sets the burst off.
   *
   * @param position Where it happens
   * @param radius How far it reaches
   * @param color Its color
   * @param filled Whether it's a filled flash rather than a ring
   */
  start(position: TVec, radius: number, color: Color, filled: boolean): void {
    this.pos.setTo(position.x, position.y);
    this.#circle.radius = radius;
    this.#circle.color = filled ? color.clone() : Color.Transparent;
    this.#circle.strokeColor = color.clone();
    this.life = BURST_SECONDS;
    this.graphics.opacity = 1;
  }
}

/**
 * The warning a big zombie gives before a move: a lane along its charge, or a circle around its
 * slam. One per zombie warming up, reused.
 */
class Warning extends Actor {
  readonly #lane = new Rectangle({ width: 1, height: 1, color: COLORS.warning });
  readonly #ring = new Circle({ radius: 1, color: COLORS.warning });

  /**
   * Creates a warning.
   */
  constructor() {
    super({ z: GROUND_DEPTH });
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

    this.pos.setTo(zombie.pos.x, zombie.pos.y);
    // Brighter as the move gets closer.
    this.graphics.opacity = 0.2 + 0.35 * progress;

    if (move === "slam") {
      this.#ring.radius = SETTINGS.powers.slamRadius;
      this.rotation = 0;
      this.anchor = vec(0.5, 0.5);
      this.graphics.use(this.#ring);

      return;
    }

    // As long as the dash will run: speed times its duration.
    const reach = zombie.speed * SETTINGS.powers.chargeSpeed * (rules?.duration ?? 0);

    this.#lane.width = reach;
    this.#lane.height = ZOMBIES[zombie.kind].radius * 2;
    this.anchor = vec(0, 0.5);
    this.rotation = Math.atan2(direction.y, direction.x);
    this.graphics.use(this.#lane);
  }
}

/**
 * A pool of acid on the ground.
 */
class Pool extends Actor {
  readonly #circle = new Circle({ radius: 1, color: COLORS.acid });

  /**
   * Creates a pool.
   */
  constructor() {
    super({ z: GROUND_DEPTH });
    this.graphics.use(this.#circle);
  }

  /**
   * Shows a pool.
   *
   * @param pool The pool
   */
  show(pool: TAcidPool): void {
    this.pos.setTo(pool.position.x, pool.position.y);
    this.#circle.radius = pool.radius;
    this.graphics.opacity = 0.45 * Math.min(1, pool.life / POOL_FADE);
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
 * What happens on the ground besides the fighting: warnings before big zombies' moves, flashes
 * when bloaters burst and bosses slam, and the acid pools bloaters leave, which burn the player.
 */
export class Effects {
  readonly #bursts: ActorPool<Burst>;
  readonly #warnings: ActorPool<Warning>;
  readonly #poolViews: ActorPool<Pool>;
  #pools: TAcidPool[] = [];

  /**
   * Creates the effects.
   *
   * @param scene The scene they're drawn in
   */
  constructor(scene: Scene) {
    this.#bursts = new ActorPool<Burst>(scene, () => new Burst());
    this.#warnings = new ActorPool<Warning>(scene, () => new Warning());
    this.#poolViews = new ActorPool<Pool>(scene, () => new Pool());
  }

  /**
   * Flashes a burst.
   *
   * @param position Where
   * @param radius How far it reaches
   * @param kind A bloater's acid blast, a barrel's fiery one, or a boss's slam
   */
  burst(position: TVec, radius: number, kind: "blast" | "fire" | "slam"): void {
    const colors = { blast: COLORS.acid, fire: COLORS.fire, slam: COLORS.warning } as const;

    this.#bursts.acquire().start(position, radius, colors[kind], kind !== "slam");
  }

  /**
   * Spills a pool of acid.
   *
   * @param position Where
   */
  spill(position: TVec): void {
    this.#pools.push({ position, radius: SETTINGS.bloater.acidRadius, life: SETTINGS.bloater.acidLife });
  }

  /**
   * Clears everything, for a new run.
   */
  reset(): void {
    this.#bursts.reset();
    this.#warnings.reset();
    this.#poolViews.reset();
    this.#pools = [];
  }

  /**
   * Ages bursts and pools, shows the warnings of zombies warming up, and burns a player in acid.
   *
   * @param zombies The living zombies
   * @param player The player
   * @param seconds The frame time
   */
  update(zombies: readonly Zombie[], player: Player, seconds: number): void {
    this.#bursts.sweep((burst) => {
      burst.life -= seconds;
      burst.graphics.opacity = Math.max(0, burst.life / BURST_SECONDS);

      return burst.life > 0;
    });

    showAll(this.#warnings, zombies.filter(zombie => zombie.powers.phase === "windup"), (view, zombie) => view.showFor(zombie));
    this.#pools = agePools(this.#pools, seconds);
    showAll(this.#poolViews, this.#pools, (view, pool) => view.show(pool));

    if (inAcid(this.#pools, player.pos)) {
      player.hurt(SETTINGS.bloater.acidDamage * seconds);
    }
  }
}
