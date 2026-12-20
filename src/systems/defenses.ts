import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { Zombie } from "../actors/characters/zombie";
import type { TDefenseLook } from "../art/defenses";
import type { TDefenseId } from "../content/defenses";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { Actor, Color, vec } from "excalibur";

import { defenseSprite } from "../art/defenses";
import { depthAt } from "../art/depth";
import { DEFENSE_RULES, DEFENSES } from "../content/defenses";
import { hitsWall } from "../core/collision";
import { pickTarget, spikesReach } from "../core/defenses";
import { traceShot } from "../core/shot";
import { distance, normalize, sub } from "../core/vec";



/**
 * What defenses tell the scene, for shots, sound and effects.
 */
export interface TDefenseListeners {
  /** A turret fired: from where, which way, and what its shot carries */
  readonly fire: (from: TVec, direction: TVec, shot: TShot) => void;
  /** A flame vent burst: where, and how far its flames reach */
  readonly vent: (at: TVec, radius: number) => void;
  /** A spike strip or blade trap bit into the zombies in reach */
  readonly bite: (at: TVec) => void;
  /** A defense wore out and fell apart */
  readonly worn: (at: TVec, id: TDefenseId) => void;
}

/**
 * A defense set down in the town.
 */
interface TDevice {
  readonly id: TDefenseId;
  readonly at: TVec;
  readonly base: Actor;
  /** What moves on top: a turret's gun, or a blade trap's blades */
  readonly top: TNullable<Actor>;
  /** Multiplies its damage, by the round it was set down in */
  readonly strength: number;
  /** How much use it has left */
  wear: number;
  /** Seconds before it acts again */
  cooldown: number;
  /** Seconds a vent burns on, lit */
  lit: number;
}

/**
 * How fast blades spin, in radians a second.
 */
const BLADE_SPIN = 16;

/**
 * Seconds a vent's grate glows after it bursts.
 */
const LIT_SECONDS = 0.6;

/**
 * How high a turret's gun sits over its legs, and its muzzle out along the barrel, in world units.
 */
const GUN = { lift: 9, muzzle: 10 } as const;

/**
 * How far apart a turret's sight is checked against walls, in world units.
 */
const SIGHT_STEP = 8;

/**
 * A turret's tracers: warm brass.
 */
const TRACER = Color.fromHex("#ffc75a");

/**
 * Defenses the player sets down: sentry turrets that shoot what they see, spike strips that shred
 * and slow, flame vents that burst when stepped on, and blade traps that shred all around. Each
 * works on its own until it wears out.
 */
export class Defenses {
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #on: TDefenseListeners;
  #devices: TDevice[] = [];

  /**
   * Readies the defenses.
   *
   * @param scene The scene they're drawn in
   * @param level The level, whose walls block a turret's sight
   * @param on What to call as they work
   */
  constructor(scene: Scene, level: Level, on: TDefenseListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#on = on;
  }

  /**
   * Sets a defense down.
   *
   * @param id Which
   * @param at Where it stands
   * @param strength Multiplies its damage, such as by the round's zombie health
   */
  deploy(id: TDefenseId, at: TVec, strength: number): void {
    const flat = id === "spikes" || id === "vent";
    const looks: Readonly<Record<TDefenseId, readonly [TDefenseLook, TNullable<TDefenseLook>]>> = {
      turret: ["turretBase", "turretGun"],
      spikes: ["spikes", null],
      vent: ["vent", null],
      blades: ["bladeBase", "blades"],
    };
    const [baseLook, topLook] = looks[id];
    // Flat ones lie on the ground under everyone; the rest stand among them.
    const base = new Actor({ pos: vec(at.x, at.y), z: flat ? -0.3 : depthAt(at.y) });
    const top = topLook ? new Actor({ pos: vec(at.x, at.y - GUN.lift), z: depthAt(at.y) + 0.001 }) : null;

    base.graphics.use(defenseSprite(baseLook));
    this.#scene.add(base);

    if (top && topLook) {
      top.graphics.use(defenseSprite(topLook));
      this.#scene.add(top);
    }

    this.#devices.push({ id, at: { x: at.x, y: at.y }, base, top, strength, wear: DEFENSES[id].wear, cooldown: 0, lit: 0 });
  }

  /**
   * Runs every defense for a frame, taking away those worn out.
   *
   * @param horde The horde they work on
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    this.#devices = this.#devices.filter((device) => {
      device.cooldown = Math.max(0, device.cooldown - seconds);
      this.#work(device, horde, seconds);

      if (device.wear > 0) {
        return true;
      }

      this.#remove(device);
      this.#on.worn(device.at, device.id);

      return false;
    });
  }

  /**
   * Takes every defense away, for a fresh run.
   */
  reset(): void {
    for (const device of this.#devices) {
      this.#remove(device);
    }

    this.#devices = [];
  }

  /**
   * Runs one defense for a frame.
   *
   * @param device The defense
   * @param horde The horde
   * @param seconds The frame time
   */
  #work(device: TDevice, horde: Horde, seconds: number): void {
    switch (device.id) {
      case "turret":
        this.#shoot(device, horde);
        break;

      case "vent":
        this.#vent(device, horde, seconds);
        break;

      case "spikes":
        this.#shred(device, horde, zombie => spikesReach(device.at, zombie.pos, DEFENSE_RULES.spikes), (zombie) => {
          horde.chill(zombie, DEFENSE_RULES.spikes.slow);
          horde.hit(zombie, DEFENSE_RULES.spikes.damage * device.strength * DEFENSE_RULES.tick, null, 0, true);
        });
        break;

      case "blades":
        if (device.top) {
          device.top.rotation += BLADE_SPIN * seconds;
        }

        this.#shred(device, horde, zombie => distance(zombie.pos, device.at) <= DEFENSE_RULES.blades.radius, (zombie) => {
          const away = sub(zombie.pos, device.at);

          horde.hit(zombie, DEFENSE_RULES.blades.damage * device.strength * DEFENSE_RULES.tick, normalize(away), DEFENSE_RULES.blades.push);
        });
        break;
    }
  }

  /**
   * Fires a turret at the nearest zombie it can see, turning its gun that way.
   *
   * @param device The turret
   * @param horde The horde
   */
  #shoot(device: TDevice, horde: Horde): void {
    const { range, interval, damage, speed, life, knockback } = DEFENSE_RULES.turret;

    if (device.cooldown > 0) {
      return;
    }

    const from = { x: device.at.x, y: device.at.y - GUN.lift };
    const grid = this.#level.grid("bullet");
    const sees = (zombie: Zombie): boolean => !traceShot(grid, from, normalize(sub(zombie.bodyCenter, from)), distance(from, zombie.bodyCenter), SIGHT_STEP, () => null).blocked;
    const target = pickTarget(from, horde.bodiesWithin(from, range), sees);

    if (!target) {
      return;
    }

    const direction = normalize(sub(target.bodyCenter, from));
    const muzzle = { x: from.x + direction.x * GUN.muzzle, y: from.y + direction.y * GUN.muzzle };

    if (device.top) {
      device.top.rotation = Math.atan2(direction.y, direction.x);
    }

    device.cooldown = interval;
    device.wear -= 1;
    this.#on.fire(muzzle, direction, {
      damage: damage * device.strength,
      speed,
      life,
      pierce: 0,
      knockback,
      color: TRACER,
      kind: "bullet",
      bounces: 0,
      burn: null,
      gun: "smg",
      blast: null,
      split: 0,
      chain: null,
      chill: null,
      refund: false,
      owner: null,
    });
  }

  /**
   * Bursts a flame vent when a zombie steps on it, setting alight everything around, then lets it
   * cool off.
   *
   * @param device The vent
   * @param horde The horde
   * @param seconds The frame time
   */
  #vent(device: TDevice, horde: Horde, seconds: number): void {
    const { trigger, radius, cooldown, burn } = DEFENSE_RULES.vent;

    if (device.lit > 0) {
      device.lit -= seconds;

      if (device.lit <= 0) {
        device.base.graphics.use(defenseSprite("vent"));
      }
    }

    if (device.cooldown > 0 || horde.bodiesWithin(device.at, trigger + 12).every(zombie => distance(zombie.pos, device.at) > trigger)) {
      return;
    }

    for (const zombie of horde.bodiesWithin(device.at, radius)) {
      horde.ignite(zombie, { seconds: burn.seconds, perSecond: burn.perSecond * device.strength });
    }

    device.cooldown = cooldown;
    device.lit = LIT_SECONDS;
    device.wear -= 1;
    device.base.graphics.use(defenseSprite("ventLit"));
    this.#on.vent(device.at, radius);
  }

  /**
   * Bites into every zombie a spike strip or blade trap reaches, a tick at a time, wearing it down
   * for every tick it has something to bite.
   *
   * @param device The defense
   * @param horde The horde
   * @param reaches Whether it reaches a zombie
   * @param bite What it does to each zombie it reaches
   */
  #shred(device: TDevice, horde: Horde, reaches: (zombie: Zombie) => boolean, bite: (zombie: Zombie) => void): void {
    if (device.cooldown > 0) {
      return;
    }

    const caught = horde.bodiesWithin(device.at, DEFENSE_RULES.spikes.width).filter(reaches);

    device.cooldown = DEFENSE_RULES.tick;

    if (caught.length === 0) {
      return;
    }

    for (const zombie of caught) {
      bite(zombie);
    }

    device.wear -= DEFENSE_RULES.tick;
    this.#on.bite(device.at);
  }

  /**
   * Takes a defense's actors away.
   *
   * @param device The defense
   */
  #remove(device: TDevice): void {
    device.base.kill();
    device.top?.kill();
  }

  /**
   * Whether a point is clear to set a defense down on: open ground, not a wall.
   *
   * @param at The point
   * @returns Whether it's clear
   */
  clear(at: TVec): boolean {
    return !hitsWall(this.#level.grid("player"), at);
  }
}
