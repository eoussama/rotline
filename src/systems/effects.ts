import type { TNullable } from "@eoussama/core";
import type { Material, Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TPool, TPoolKind, TSmoke } from "../core/hazards";
import type { TLedgerSection } from "../core/ledger";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Horde, TPet } from "./horde";

import { isDefined } from "@eoussama/core";
import { Actor, Circle, Color, Rectangle, vec } from "excalibur";

import { isBoss, ZOMBIES } from "../content/zombies";
import { agePools, blastDamage, breathe, poolAt, pressure } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { PerSeat } from "../core/turn";
import { distance } from "../core/vec";
import { ownWidth, POOL_ROOM } from "../fx/ground-shaders";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";
import { Fountain } from "./fountain";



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
  glue: Color.fromHex("#2f6c9c"),
  water: Color.fromHex("#5c7f8d"),
  frost: Color.fromHex("#bfe6fa"),
} as const;

/**
 * The sizes the warning and pool quads are drawn at, before scaling: shaders fill them.
 */
const LANE_LENGTH = 64;
const LANE_WIDTH = 16;
const ZONE_SIZE = 128;

/**
 * How many warnings are made before play, rather than when a crowd of big zombies warms up at once.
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
 * The seconds a pool takes to spread out.
 */
const POOL_SPREADS = 0.3;

/**
 * A pool on the ground: acid bubbling, a patch of fire, glue, ice or water.
 */
class Pool extends Actor {
  readonly #kind: TPoolKind;
  readonly #material: TNullable<Material>;
  /** Where the pool it shows lies */
  #shown: TNullable<TVec> = null;

  /**
   * Creates a pool.
   *
   * @param kind What's in it
   * @param material The shader every pool of its kind shares, or `null` without WebGL
   */
  constructor(kind: TPoolKind, material: TNullable<Material>) {
    super({ z: GROUND_DEPTH });
    this.#kind = kind;
    this.#material = material;
  }

  /**
   * Shows a pool.
   *
   * @param pool The pool
   */
  show(pool: TPool): void {
    if (this.#shown !== pool.position) {
      this.#shown = pool.position;
      this.pos.setTo(pool.position.x, pool.position.y);
      this.#draw(pool);
    }

    // It spreads out from where it started, fast and then slower.
    const left = 1 - Math.min(1, (pool.age ?? POOL_SPREADS) / POOL_SPREADS);
    const size = 1 - 0.7 * left * left;

    this.scale.setTo(size, size);
    this.graphics.opacity = (this.#material ? 1 : 0.45) * Math.min(1, pool.life / POOL_FADE);
  }

  /**
   * Fits its graphic to a pool.
   *
   * @param pool The pool
   * @param pool.radius How far it reaches
   * @param pool.position Where it lies
   */
  #draw({ radius, position }: TPool): void {
    if (!this.#material) {
      this.graphics.use(new Circle({ radius, color: COLORS[this.#kind] }));

      return;
    }

    const size = ownWidth(Math.round(radius * 2 * POOL_ROOM.round), position);
    const over = this.#kind === "fire" ? POOL_ROOM.over : 0;

    // The pool's middle stays put however tall its flames.
    this.anchor.setTo(0.5, (size / 2 + over) / (size + over));
    useShader(this, this.#material, size, size + over);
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
 * Whoever the ground can hurt or hold back this frame, and what burns around town.
 */
export interface TGrounded {
  readonly horde: Horde;
  /** The players, each with their seat */
  readonly seats: readonly { readonly id: number; readonly player: Player }[];
  /** The animals about, where the game is run */
  readonly pets: readonly TPet[];
  /** A walker's health this round, which what zombies take is measured against */
  readonly walkerHealth: number;
  /** The ground burning around the town, which never goes out */
  readonly burning: readonly TPool[];
  /** The smoke hanging around the town */
  readonly smoke: readonly TSmoke[];
}

/**
 * What happens on the ground besides the fighting: warnings before big zombies' moves, the pools of
 * acid and fire zombies leave behind, which burn the players, and what barrels spill, which gets
 * everyone; and the smoke of what burns around town, which chokes the players.
 */
export class Effects {
  readonly #turn: Turn;
  readonly #warnings: ActorPool<Warning>;
  readonly #poolViews: Readonly<Record<TPoolKind, ActorPool<Pool>>>;
  /** The water shooting out of burst hydrants */
  readonly #fountains: ActorPool<Fountain>;
  /** Whether it's raining, which keeps the ground from burning */
  wet = false;
  #pools: TPool[] = [];

  /**
   * How many pools were spilled so far.
   */
  #count = 0;
  /** Those of the frame, with what burns around town */
  #lying: readonly TPool[] = [];
  /** The zombies glue or water holds back this frame */
  #mired: Zombie[] = [];
  /** Seconds since acid last bit zombies */
  #sinceBite = 0;
  /** The seconds of breath each player has left, and since they last coughed */
  readonly #breaths: PerSeat<{ left: number; sinceCough: number }>;

  /**
   * Creates the effects.
   *
   * @param scene The scene they're drawn in
   * @param turn Whose turn it is
   */
  constructor(scene: Scene, turn: Turn) {
    const views = (kind: TPoolKind): ActorPool<Pool> => {
      const material = shaderMaterial(scene, kind);

      return new ActorPool<Pool>(scene, () => new Pool(kind, material));
    };

    this.#turn = turn;
    this.#breaths = new PerSeat(turn, () => ({ left: SETTINGS.fires.smoke.breath, sinceCough: 0 }));
    this.#warnings = new ActorPool<Warning>(scene, () => new Warning(scene)).stock(WARNINGS_STOCKED);
    this.#poolViews = { acid: views("acid"), fire: views("fire"), glue: views("glue"), frost: views("frost"), water: views("water") };
    this.#fountains = new ActorPool<Fountain>(scene, () => new Fountain(scene));
  }

  /**
   * Leaves a pool where a zombie fell or spat, which hurts only the players. The rain puts fire out
   * before it takes.
   *
   * @param position Where
   * @param kind What's in it
   * @returns Whether it took
   */
  spill(position: TVec, kind: "acid" | "fire" = "acid"): boolean {
    return this.#lay({ kind, position, radius: SETTINGS.pools[kind].radius, life: SETTINGS.pools[kind].life, wild: false });
  }

  /**
   * Spills what was in a barrel, which gets whoever stands in it, zombies too. The rain puts fire out
   * before it takes.
   *
   * @param position Where
   * @param spill What it was, how far it runs and how long it lasts
   * @returns Whether it took
   */
  pour(position: TVec, spill: Pick<TPool, "kind" | "radius" | "life">): boolean {
    return this.#lay({ ...spill, position, wild: true });
  }

  /**
   * Every pool that was spilled.
   */
  readonly ledger: TLedgerSection = ledgerSection<Omit<TPool, "id" | "life" | "age">, { readonly life: number; readonly age: number }>({
    list: () => this.#pools.map(({ id = 0, kind, position, radius, wild, owner, life, age = 0 }) => [id, { kind, position, radius, wild, owner }, { life, age }]),
    put: (key, pool, left) => {
      const id = Number(key);

      this.#count = Math.max(this.#count, id + 1);
      this.#pools = [...this.#pools.filter(other => other.id !== id), { ...pool, ...left, id }];

      return true;
    },
    drop: (key) => {
      this.#pools = this.#pools.filter(({ id }) => id !== key);
    },
  });

  /**
   * Lays a pool on the ground. Water puts out whatever burns under it.
   *
   * @param pool The pool
   * @returns Whether it took, as fire doesn't in the rain or in water
   */
  #lay(pool: TPool): boolean {
    // What spills where is for whoever runs the game to say.
    if (this.#turn.follows) {
      return false;
    }

    if (pool.kind === "fire" && (this.wet || isDefined(poolAt(this.#pools.filter(({ kind }) => kind === "water"), pool.position)))) {
      return false;
    }

    if (pool.kind === "water") {
      this.#pools = this.#pools.filter(({ kind, position }) => kind !== "fire" || distance(position, pool.position) > pool.radius);
    }

    this.#pools.push({ ...pool, position: { x: pool.position.x, y: pool.position.y }, owner: this.#turn.seat, id: this.#count++ });

    return true;
  }

  /**
   * Gets how well feet hold on the ground: the share of its pace whoever walks there keeps.
   *
   * @param at Where
   * @returns The share, 1 on dry ground
   */
  grip(at: TVec): number {
    return this.#lying.reduce((least, pool) => {
      const { grip } = SETTINGS.pools[pool.kind];

      return grip < least && distance(pool.position, at) <= pool.radius ? grip : least;
    }, 1);
  }

  /**
   * Checks whether what lies on the ground hurts whoever steps there.
   *
   * @param at Where
   * @returns Whether it does
   */
  hurts(at: TVec): boolean {
    return this.#lying.some(({ kind, position, radius }) => SETTINGS.pools[kind].damage > 0 && distance(position, at) <= radius);
  }

  /**
   * The water shooting out of burst hydrants now, for how it sounds.
   *
   * @returns Where each is, and how hard it shoots, from 0 to 1
   */
  get gushing(): readonly { readonly at: TVec; readonly power: number }[] {
    return this.#pools.filter(({ kind }) => kind === "water").map(pool => ({ at: pool.position, power: pressure(pool, SETTINGS.pools.water) }));
  }

  /**
   * How much of their breath smoke has taken from whoever plays on this device, for the screen to darken by.
   *
   * @returns From 0, breathing freely, to 1, choking
   */
  get choking(): number {
    return 1 - this.#breaths.of(this.#turn.here).left / SETTINGS.fires.smoke.breath;
  }

  /**
   * Clears everything, for a new run.
   */
  reset(): void {
    this.#warnings.reset();

    for (const views of Object.values(this.#poolViews)) {
      views.reset();
    }

    this.#fountains.reset();
    this.#pools = [];
    this.#lying = [];
    this.#mired = [];
    this.#breaths.reset();
    this.#sinceBite = 0;
  }

  /**
   * Ages pools, shows the warnings of zombies warming up, and lets the ground get whoever stands on
   * it.
   *
   * @param on Who's there, and what burns around them
   * @param seconds The frame time
   */
  update(on: TGrounded, seconds: number): void {
    const { horde, seats, burning } = on;

    showAll(this.#warnings, horde.zombies.filter(zombie => zombie.powers.phase === "windup"), (view, zombie) => view.showFor(zombie));
    this.#pools = agePools(this.#pools, seconds);
    this.#lying = [...this.#pools, ...burning];

    for (const [kind, views] of Object.entries(this.#poolViews) as [TPoolKind, ActorPool<Pool>][]) {
      const pools = this.#lying.filter(pool => pool.kind === kind);
      const { damage } = SETTINGS.pools[kind];

      showAll(views, pools, (view, pool) => view.show(pool));

      for (const { player } of damage > 0 ? seats : []) {
        // Acid eats at them in the middle of a fire too, and at the car they're in.
        if (player.footing && poolAt(pools, player.footing)) {
          player.hurt(damage * seconds, kind === "fire");
        }
      }

      for (const pet of damage > 0 ? on.pets : []) {
        if (poolAt(pools, pet.pos)) {
          pet.hurt(damage * seconds);
        }
      }
    }

    showAll(this.#fountains, this.#pools.filter(({ kind, life }) => kind === "water" && life > SETTINGS.pools.water.drains), (view, pool) => view.show(pool));

    for (const { player } of seats) {
      player.grip = this.grip(player.pos);
    }

    if (!this.#turn.follows) {
      this.#getZombies(on, seconds);
    }

    for (const { id, player } of seats) {
      this.#choke(id, player, on.smoke, seconds);
    }
  }

  /**
   * Lets what lies on the ground get the zombies standing in it: acid eats at them, fire catches,
   * glue holds them back, frost chills them, and water shooting out of the ground drives them off and
   * keeps them there, all but bosses, who wade through. Zombies in the air are over it.
   *
   * @param on Who's there
   * @param on.horde The horde
   * @param on.walkerHealth A walker's health this round
   * @param seconds The frame time
   */
  #getZombies({ horde, walkerHealth }: TGrounded, seconds: number): void {
    const { every } = SETTINGS.pools;

    this.#sinceBite += seconds;

    const bites = this.#sinceBite >= every;

    if (bites) {
      this.#sinceBite = 0;
    }

    for (const zombie of this.#mired) {
      zombie.grip = 1;
    }

    this.#mired = [];

    const touches: Readonly<Record<TPoolKind, (zombie: Zombie, pool: TPool) => void>> = {
      acid: zombie => bites && horde.hit(zombie, SETTINGS.pools.acid.bites * walkerHealth * every, null, 0, { steady: true }),
      fire: zombie => horde.ignite(zombie, { seconds: SETTINGS.pools.fire.burns.seconds, perSecond: SETTINGS.pools.fire.burns.perSecond * walkerHealth }),
      frost: zombie => horde.chill(zombie, SETTINGS.pools.frost.chill),
      glue: (zombie) => {
        zombie.grip = Math.min(zombie.grip, SETTINGS.pools.glue.grip);
        this.#mired.push(zombie);
      },
      water: (zombie, pool) => {
        const { drive, wade, holds } = SETTINGS.pools.water;
        const power = pressure(pool, SETTINGS.pools.water);

        if (power < holds) {
          return;
        }

        const boss = isBoss(zombie.kind);

        zombie.grip = boss ? Math.min(zombie.grip, wade) : 0;
        this.#mired.push(zombie);

        if (!boss) {
          horde.drive(zombie, pool.position, blastDamage(distance(zombie.pos, pool.position), pool.radius, drive * power) * seconds);
        }
      },
    };

    for (const pool of this.#lying.filter(lying => lying.wild)) {
      const standing: Zombie[] = [];

      horde.near(pool.position, pool.radius, (zombie) => {
        if (zombie.health > 0 && !zombie.leap && distance(zombie.pos, pool.position) <= pool.radius) {
          standing.push(zombie);
        }
      });
      // What burns around town is nobody's doing: whoever drew a zombie in gets it.
      standing.forEach(zombie => this.#turn.as(pool.owner ?? zombie.prey, () => touches[pool.kind](zombie, pool)));
    }
  }

  /**
   * Lets smoke take a player's breath while they stand in it, and choke them once it's gone.
   *
   * @param seat The player's seat
   * @param player The player
   * @param smoke The smoke near them
   * @param seconds The frame time
   */
  #choke(seat: number, player: Player, smoke: readonly TSmoke[], seconds: number): void {
    const { damage, every } = SETTINGS.fires.smoke;
    const breath = this.#breaths.of(seat);

    breath.left = breathe(breath.left, !player.dead && !player.riding && isDefined(poolAt(smoke, player.pos)), seconds, SETTINGS.fires.smoke);
    breath.sinceCough += seconds;

    if (breath.left <= 0 && breath.sinceCough >= every) {
      breath.sinceCough = 0;
      player.hurt(damage);
    }
  }
}
