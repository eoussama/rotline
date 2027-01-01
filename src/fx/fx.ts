import type { TNullable } from "@eoussama/core";
import type { Engine, ExcaliburGraphicsContext, Scene } from "excalibur";
import type { Character } from "../actors/characters/character";
import type { Follower } from "../actors/characters/follower";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TGore } from "../art/gore";
import type { TBarrelId } from "../content/barrels";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TRandom } from "../core/random";
import type { TShade } from "../core/shade";
import type { TBox, TVec } from "../core/vec";
import type { THit } from "../systems/horde";
import type { TWound } from "../systems/rivals";
import type { TFlashHeat, TFlashShape } from "./flashes";
import type { TTracer } from "./gunfire";
import type { Lamps } from "./lamps";

import { Color } from "excalibur";

import { goreOf } from "../art/gore";

import { BARRELS } from "../content/barrels";
import { MELEE } from "../content/weapons";
import { isBoss, ZOMBIES } from "../content/zombies";
import { OUT } from "../core/digging";
import { pickOne } from "../core/random";
import { litAt } from "../core/shade";
import { length, offset, sub } from "../core/vec";
import { Resources } from "../resources";
import { SETTINGS } from "../settings";
import { Blasts } from "./blasts";
import { Corpses } from "./corpses";
import { DamageNumbers } from "./damage-numbers";
import { DebrisField } from "./debris-field";
import { Decals } from "./decals";
import { DrawLayer, stamp } from "./draw-layer";
import { Gunfire } from "./gunfire";
import { HealthBars } from "./health-bars";
import { Particles } from "./particles";
import { Pits } from "./pits";
import { Swipes } from "./swipes";
import { fxTextures } from "./textures";



/**
 * What blows up: a barrel, a bursting bloater, a nuke, or a boss slamming the ground.
 */
export type TExplosion = "barrel" | "bloater" | "car" | "nuke" | "slam" | "pop";

/**
 * The layers effects draw on: the ground, just under everyone; the air, over everyone; zombies'
 * name tags, over the air; and the numbers, over the tags.
 */
const GROUND_DEPTH = -0.46;
const AIR_DEPTH = 8.45;
const NUMBERS_DEPTH = 9.6;
const TAGS_DEPTH = 9.55;

/**
 * Colors effects are tinted with.
 */
const TINTS = {
  fire: Color.fromHex("#ffb347"),
  powder: Color.fromHex("#ffa65a"),
  acid: Color.fromHex("#9dff5a"),
  glue: Color.fromHex("#5a9cc8"),
  water: Color.fromHex("#b9cdd2"),
  white: Color.fromHex("#fff6e0"),
  dust: Color.fromHex("#cfc6b8"),
  barrel: Color.fromHex("#6e2219"),
  char: Color.fromHex("#2b2622"),
  steel: Color.fromHex("#6d7073"),
  glass: Color.fromHex("#c3d8de"),
  rubble: Color.fromHex("#8d877e"),
  earth: Color.fromHex("#5f4b38"),
  scream: Color.fromHex("#d9e6f2"),
  gore: Color.fromHex("#5a2a14"),
  bloodDark: Color.fromHex("#6a5850"),
  wood: Color.fromHex("#9a6b40"),
  hazard: Color.fromHex("#e8b923"),
  charge: Color.fromHex("#6fe8ff"),
  arc: Color.fromHex("#8fe3ff"),
  cold: Color.fromHex("#9fe0ff"),
  void: Color.fromHex("#b06bff"),
  critical: Color.fromHex("#ffd84a"),
  bass: Color.fromHex("#ff6bd0"),
  kill: Color.fromHex("#ff6a3a"),
} as const;

/**
 * What firing a gun looks like: how big its muzzle flash is, what shape it comes in, if not a short
 * star, and what it burns, if not powder, how much smoke it puffs and how many sparks it throws, what
 * its spent casing looks like, if it throws one, and how bright it lights up the town, if not by its
 * flash.
 */
interface TGunLook {
  readonly flash: number;
  readonly smoke: number;
  readonly sparks: number;
  readonly casing: TNullable<{ readonly scale: number; readonly tint: TNullable<Color> }>;
  readonly shape?: TFlashShape;
  readonly heat?: TFlashHeat;
  readonly glow?: number;
  /** The color it lights things, for one that isn't what it burns */
  readonly tint?: Color;
  /** How much cold vapor it leaves */
  readonly steam?: number;
  /** How much smoke it blows out of its back */
  readonly back?: number;
}

/**
 * Each gun's look as it fires. Revolvers keep their casings, and bows, nails, shells, streams,
 * blades and rails leave none.
 */
const GUN_LOOKS: Readonly<Record<TGunId, TGunLook>> = {
  pistol: { flash: 0.95, smoke: 3, sparks: 5, casing: { scale: 0.8, tint: null } },
  smg: { flash: 0.85, smoke: 2, sparks: 3, casing: { scale: 0.75, tint: null } },
  shotgun: { flash: 1.3, shape: "fan", smoke: 9, sparks: 16, casing: { scale: 1.1, tint: Color.fromHex("#9c2b22") } },
  rifle: { flash: 1.05, shape: "tongue", smoke: 3, sparks: 6, casing: { scale: 0.95, tint: null } },
  revolver: { flash: 1, shape: "brake", smoke: 6, sparks: 11, casing: null },
  sawedOff: { flash: 1.4, shape: "fan", smoke: 13, sparks: 24, casing: { scale: 1.1, tint: Color.fromHex("#9c2b22") } },
  nailGun: { flash: 0.3, smoke: 1, sparks: 1, casing: null },
  crossbow: { flash: 0, smoke: 0, sparks: 0, casing: null },
  machineGun: { flash: 1.05, shape: "tongue", smoke: 2, sparks: 5, casing: { scale: 0.9, tint: null } },
  launcher: { flash: 1.1, shape: "burst", smoke: 12, sparks: 8, casing: null },
  flamethrower: { flash: 0, smoke: 0, sparks: 0, casing: null, glow: 0.55 },
  railGun: { flash: 1.25, shape: "brake", heat: "charge", smoke: 6, sparks: 14, casing: null },
  burstRifle: { flash: 1, shape: "tongue", smoke: 2, sparks: 5, casing: { scale: 0.9, tint: null } },
  sweeper: { flash: 1.2, shape: "fan", smoke: 6, sparks: 11, casing: { scale: 1.05, tint: Color.fromHex("#2f6b3a") } },
  sniper: { flash: 1.15, shape: "brake", smoke: 10, sparks: 14, casing: { scale: 1.25, tint: null } },
  ripper: { flash: 0.35, smoke: 2, sparks: 8, casing: null },
  cryoGun: { flash: 0, smoke: 0, sparks: 0, casing: null, glow: 0.4, tint: TINTS.cold, steam: 1 },
  arcCaster: { flash: 0.55, heat: "arc", smoke: 0, sparks: 0, casing: null },
  vortex: { flash: 1.1, shape: "burst", heat: "void", smoke: 5, sparks: 0, casing: null },
  rocketLauncher: { flash: 1.05, shape: "burst", smoke: 10, sparks: 10, casing: null, back: 16 },
  minigun: { flash: 0.95, shape: "tongue", smoke: 1, sparks: 4, casing: { scale: 0.85, tint: null } },
};

/**
 * How a muzzle lights up the town: how far for a flash of size 1, how bright, the seconds it takes
 * to die away, and how much each flash strays, so held fire flickers.
 */
const MUZZLE_LAMP = { reach: 165, strength: 0.85, seconds: 0.1, flicker: 0.3 } as const;

/**
 * How long a tube open at both ends is, such as a rocket launcher, in world units.
 */
const TUBE = 44;

/**
 * A rocket's trail: how far behind it the smoke leaves it, and how its fire lights the town.
 */
const ROCKET_TRAIL = { behind: 16, reach: 110, strength: 0.6, seconds: 0.09 } as const;

/**
 * How far behind its muzzle a gun throws out its casings, in world units.
 */
const EJECT = 18;

/**
 * The shadows bodies throw from a lamp: how many are drawn, how long for how bright it is, how dark,
 * and the faintest worth drawing.
 */
const SHADOW = { most: 28, length: 34, opacity: 0.5, faintest: 0.06, width: 20 } as const;

/**
 * A barrel that has fired a while smokes once it rests: how hot each puff of smoke makes it, how hot
 * it gets and must be to smoke, how fast it cools, and the seconds it rests first.
 */
const BARREL = { perPuff: 0.035, most: 1, smokes: 0.12, cooling: 0.55, rest: 0.12, every: 0.05 } as const;

/**
 * How wide the mark a tire leaves is, and how far each stretch of it runs into the next, in world units.
 */
const TREAD = { width: 6.5, lap: 2 } as const;

/**
 * How a zombie climbs out of the ground: how big the clods it throws up are, for its own size, and how hard they fly
 * against a blast's, and how much of its shape springing out squashes.
 */
const CLIMB = { clods: 0.85, force: 0.42, squash: 0.14 } as const;

/**
 * What the effects ask of the world, and tell it, for sounds.
 */
export interface TFxListeners {
  /** Whether a point is in a wall, which stops a thrown body */
  readonly blocked: (point: TVec) => boolean;
  /** What light meets at a point */
  readonly shade: (point: TVec) => TShade;
  /** The base of the bigger prop standing at a point, such as a car, or `null` with none there */
  readonly baseAt: (point: TVec) => TNullable<TBox>;
  /** Where everyone who throws a shadow stands */
  readonly bodies: () => Iterable<{ readonly pos: TVec }>;
  /** A spent casing landed */
  readonly casing: (position: TVec) => void;
  /** A thrown body slammed into a wall, this fast */
  readonly slam: (at: TVec, speed: number) => void;
}

/**
 * Everything the fight leaves on screen besides the fighters: muzzle flashes and bullet trails,
 * sparks and dust where bullets strike, blood sprays, pools and drops, casings, corpses, damage
 * numbers, and explosions with their fire, smoke, shockwaves, debris and scorch marks.
 */
export class Fx {
  readonly #random: TRandom;
  /** Called where a spent casing lands, for its clink */
  readonly #onCasing: (position: TVec) => void;
  readonly #particles: Particles;
  readonly #debris = new DebrisField(SETTINGS.fx.debris, SETTINGS.fx.most.high.debris);
  readonly #decals = new Decals(SETTINGS.fx.most.high.decals);
  /** The marks of sliding tires, kept apart so no blood makes way for them */
  readonly #treads = new Decals(SETTINGS.fx.most.high.treads);
  readonly #pits = new Pits(() => fxTextures().pits);
  readonly #gunfire = new Gunfire();
  readonly #blasts: Blasts;
  readonly #bodies: () => Iterable<{ readonly pos: TVec }>;
  /** The base of the bigger prop standing at a point, which may be in the way of a light from within it */
  readonly #baseAt: (point: TVec) => TNullable<TBox>;
  /** How hot the barrel in hand is, from 0 to 1, the seconds since it fired and since it last smoked */
  readonly #barrel = { heat: 0, rested: 0, smoked: 0 };
  readonly #swipes = new Swipes();
  readonly #corpses: Corpses;
  /** Bodies a kill just burst, which leave no corpse as they fall */
  readonly #burstBodies = new Set<Zombie>();
  readonly #numbers = new DamageNumbers();
  readonly #tags = new HealthBars();

  /**
   * Creates the effects and their layers.
   *
   * @param engine The engine, for WebGL effects
   * @param scene The scene they're drawn in
   * @param random The random generator for looks
   * @param tracers The bullets in flight, for their streaks
   * @param on What to ask of the world and tell it, for sounds
   */
  constructor(engine: Engine, scene: Scene, random: TRandom, tracers: () => Iterable<TTracer>, on: TFxListeners) {
    this.#random = random;
    this.#onCasing = on.casing;
    this.#bodies = on.bodies;
    this.#baseAt = on.baseAt;
    this.#particles = new Particles(engine, scene);
    this.#blasts = new Blasts(scene, on.shade);
    this.#corpses = new Corpses(scene, SETTINGS.fx.most.high.corpses, {
      blocked: on.blocked,
      slam: (at, speed, way) => {
        this.#slam(at, speed, way);
        on.slam(at, speed);
      },
      smear: (at, way) => this.#smear(at, way),
      rest: (at, kind) => this.#pool(at, kind),
    });

    scene.add(new DrawLayer(GROUND_DEPTH, (context) => {
      const { viewport } = scene.camera;

      this.#treads.draw(context, viewport);
      this.#decals.draw(context, viewport);
      this.#pits.draw(context, viewport);
      this.#blasts.drawLights(context);
      this.#drawShadows(context, viewport);
      this.#debris.drawGround(context);
    }));
    scene.add(new DrawLayer(AIR_DEPTH, (context) => {
      this.#gunfire.draw(context, tracers());
      this.#swipes.draw(context);
      this.#debris.drawAir(context);
    }));
    scene.add(new DrawLayer(TAGS_DEPTH, context => this.#tags.draw(context)));
    scene.add(new DrawLayer(NUMBERS_DEPTH, context => this.#numbers.draw(context)));
  }

  /**
   * Sets how many effects to draw: the full load, or a lighter one for weaker devices.
   *
   * @param high Whether to draw the full load
   */
  useQuality(high: boolean): void {
    const most = high ? SETTINGS.fx.most.high : SETTINGS.fx.most.low;

    this.#particles.quality = high ? 1 : SETTINGS.fx.lowParticles;
    this.#debris.most = most.debris;
    this.#decals.most = most.decals;
    this.#treads.most = most.treads;
    this.#corpses.most = most.corpses;
  }

  /**
   * A gun fired: a flash at the muzzle, a puff of smoke, and a casing thrown out to the side.
   *
   * @param gun The gun
   * @param muzzle Where its barrel ends
   * @param angle The way it fired, in radians
   */
  muzzle(gun: TGunId, muzzle: TVec, angle: number): void {
    const look = GUN_LOOKS[gun];
    // Casings fly out of the right side of the gun, a little backward.
    const eject = angle + Math.PI / 2 + (this.#random() - 0.3) * 0.6;
    const heat = look.heat ?? "powder";
    const tint = look.tint ?? TINTS[heat];
    const bright = Math.max(look.flash, look.glow ?? 0);

    if (look.flash > 0) {
      // The gun has already kicked back by the time it shows, so the flash goes back with it.
      this.#gunfire.flash(offset(muzzle, angle, -SETTINGS.feel.guns[gun].back), angle, { size: look.flash, shape: look.shape ?? "star", heat }, this.#random());
    }

    if (bright > 0) {
      const { reach, strength, seconds, flicker } = MUZZLE_LAMP;

      // The flash is thrown ahead of the barrel, lighting the ground, walls and bodies there.
      this.#blasts.lamps.light({ at: offset(muzzle, angle, 6), reach: reach * (0.55 + 0.45 * bright), color: tint, strength: strength * bright * (1 - flicker * this.#random()), seconds: seconds * (0.7 + 0.3 * bright), way: angle });
    }

    this.#particles.burst("muzzleSmoke", muzzle, look.smoke, angle, 0.8);
    this.#particles.burst("muzzleSparks", muzzle, look.sparks, angle, 0.5);
    this.#particles.burst("steam", offset(muzzle, angle, 20), look.steam ?? 0, angle, 0.6);

    if (look.back) {
      const rear = offset(muzzle, angle, -TUBE);

      this.#particles.burst("muzzleSmoke", rear, look.back, angle + Math.PI, 0.7);
      this.#particles.burst("footDust", rear, look.back, angle + Math.PI, 1.4);
    }

    this.#barrel.heat = Math.min(BARREL.most, this.#barrel.heat + look.smoke * BARREL.perPuff);
    this.#barrel.rested = 0;

    if (look.casing) {
      const port = offset(muzzle, angle, -EJECT);

      this.#debris.throw(
        { x: port.x, y: port.y + 8, angle: eject, speed: 50 + this.#random() * 60, lift: 90 + this.#random() * 70, spin: (this.#random() - 0.5) * 40, height: 8 },
        { image: fxTextures().casing, scale: look.casing.scale, tint: look.casing.tint, linger: 1.6, landed: (x, y) => this.#onCasing({ x, y }) },
      );
    }
  }

  /**
   * A rocket flew on: smoke and embers stream out behind it, and its fire lights the town as it goes by.
   *
   * @param at Where it is
   * @param angle The way it flies, in radians
   */
  rocket(at: TVec, angle: number): void {
    const { behind, reach, strength, seconds } = ROCKET_TRAIL;
    const tail = offset(at, angle, -behind);

    this.#particles.burst("muzzleSmoke", tail, 2, angle + Math.PI, 0.5);
    this.#particles.burst("muzzleSparks", tail, 1, angle + Math.PI, 0.4);
    this.#blasts.lamps.light({ at: tail, reach, color: TINTS.powder, strength: strength * (0.8 + 0.2 * this.#random()), seconds, way: null });
  }

  /**
   * A melee weapon swung: a swipe sweeps over exactly what it reaches, or a thrust shoots out
   * for a stab.
   *
   * @param melee The melee weapon
   * @param origin Where the swing comes from
   * @param angle The way it swung, in radians
   */
  swing(melee: TMeleeId, origin: TVec, angle: number): void {
    const { reach, arc, swing } = MELEE[melee];

    this.#swipes.add(origin, angle, reach, arc, swing === "stab");
  }

  /**
   * The player dashed: dust bursts up behind them and trails along the way they went.
   *
   * @param feet Where they stood
   * @param angle The way they dashed, in radians
   */
  dash(feet: TVec, angle: number): void {
    this.#particles.burst("footDust", feet, 10, angle + Math.PI, 2.4);
    this.#particles.burst("dust", feet, 4, angle, 0.6);
  }

  /**
   * A foot came down: a small puff of dust kicks up behind it.
   *
   * @param feet Where the walker stands
   * @param angle The way they walk, in radians
   */
  footstep(feet: TVec, angle: number): void {
    this.#particles.burst("footDust", feet, 3, angle + Math.PI, 1.8);
  }

  /**
   * A bullet stopped: its smoke trail lingers.
   *
   * @param path Where it was fired, then each point it turned at
   * @param to Where it stopped
   */
  trail(path: readonly TVec[], to: TVec): void {
    this.#gunfire.trail(path, to);
  }

  /**
   * A bullet struck a wall: sparks and dust fly back.
   *
   * @param position Where
   * @param direction The way the bullet flew
   */
  ricochet(position: TVec, direction: TVec): void {
    const back = Math.atan2(-direction.y, -direction.x);

    this.#particles.burst("sparks", position, 6, back, 1.8);
    this.#particles.burst("dust", position, 3, back, 1.4);
    this.#gunfire.glint(position, 0.7, this.#random());
  }

  /**
   * A zombie was hit: blood sprays out the way the hit went, a few drops fall and stain the
   * ground, and the damage floats up.
   *
   * @param zombie The zombie
   * @param hit How the hit landed: a kill far harder than it needed bursts the body
   * @param hit.dealt The damage
   * @param hit.killed Whether the hit killed it
   * @param hit.travel The way the hit went, or `null`
   * @param hit.force How hard the hit was against the health left
   * @param hit.critical Whether it was critical, for its number
   * @param numbers Whether to show the damage
   */
  bleed(zombie: Zombie, { dealt, killed, travel, force, critical }: THit, numbers: boolean): void {
    const body = zombie.bodyCenter;
    const angle = travel ? Math.atan2(travel.y, travel.x) : this.#random() * Math.PI * 2;
    const radius = ZOMBIES[zombie.kind].radius;

    // A hit on a zombie the dark hides shows no number, so as not to give it away.
    if (numbers && dealt > 0 && zombie.lit > SETTINGS.feel.litNumbers) {
      this.#numbers.show(zombie, { x: body.x, y: body.y - radius }, dealt, killed, critical);
    }

    if (killed) {
      this.#tags.forget(zombie);
    }
    else {
      this.#tags.hurt(zombie);
    }

    this.#particles.burst("blood", body, killed ? 26 : 10, angle, 1.2);

    for (let drop = 0; drop < (killed ? 7 : 3); drop++) {
      this.#drip(body, zombie.pos.y, angle + (this.#random() - 0.5) * 1.2);
    }

    if (killed && force >= SETTINGS.gore.overkill) {
      this.#burst(zombie, angle);
    }
    else if (killed) {
      this.#gore(zombie, angle, dealt / Math.max(zombie.maxHealth, 1));
    }
  }

  /**
   * A player was hit by another: blood sprays out the way the hit went, a few drops fall and stain the ground,
   * and the health it took floats up, out of the hundred they have.
   *
   * @param player The player
   * @param wound How the hit landed
   * @param wound.dealt The health it took
   * @param wound.killed Whether it felled them
   * @param wound.travel The way the hit went, or `null` with nothing to spray blood along
   * @param wound.critical Whether it was critical, for its number
   * @param numbers Whether to show the health it took
   */
  wound(player: Player, { dealt, killed, travel, critical }: TWound, numbers: boolean): void {
    const body = player.bodyCenter;

    if (numbers) {
      this.#numbers.show(player, { x: body.x, y: body.y - SETTINGS.player.radius }, dealt / SETTINGS.feel.damageScale, killed, critical);
    }

    if (!travel) {
      return;
    }

    const angle = Math.atan2(travel.y, travel.x);

    this.#particles.burst("blood", body, killed ? 26 : 8, angle, 1.2);

    for (let drop = 0; drop < (killed ? 7 : 2); drop++) {
      this.#drip(body, player.pos.y, angle + (this.#random() - 0.5) * 1.2);
    }
  }

  /**
   * A kill so far past the zombie's health that its body bursts: a cloud of blood, twice the gore,
   * the head and a limb torn off, and no corpse left behind.
   *
   * @param zombie The zombie
   * @param angle The way the killing hit went, in radians
   */
  #burst(zombie: Zombie, angle: number): void {
    const body = zombie.bodyCenter;
    const gore = goreOf(zombie.kind);

    this.#burstBodies.add(zombie);
    this.#particles.burst("blood", body, 40);
    this.#gibs(gore, body, zombie.pos.y, SETTINGS.gore.gibs.most * 2, angle);
    this.#tear(gore.part("head", this.#random), gore.scale, { x: body.x, y: body.y - ZOMBIES[zombie.kind].radius }, zombie.pos.y, angle + (this.#random() - 0.5) * 1.4);
    this.#tear(gore.limb(this.#random), gore.scale, body, zombie.pos.y, angle + (this.#random() - 0.5) * 1.8);
  }

  /**
   * A zombie broke down from its wounds: its head and flesh burst off, or its legs give out, in a
   * spray of blood.
   *
   * @param zombie The zombie, as it was
   * @param crippled Whether it lost its legs, rather than its head and flesh
   */
  burst(zombie: Zombie, crippled: boolean): void {
    const body = zombie.bodyCenter;
    const gore = goreOf(zombie.kind);

    // What it broke down into comes in as a zombie of its own.
    this.#tags.forget(zombie);

    this.#particles.burst("blood", body, 30);

    for (let drop = 0; drop < 8; drop++) {
      this.#drip(body, zombie.pos.y, this.#random() * Math.PI * 2);
    }

    if (crippled) {
      for (const leg of ["leg-left", "leg-right"] as const) {
        this.#tear(gore.part(leg, this.#random), gore.scale, body, zombie.pos.y, this.#random() * Math.PI * 2);
      }
    }
    else {
      this.#tear(gore.part("head", this.#random), gore.scale, { x: body.x, y: body.y - ZOMBIES[zombie.kind].radius }, zombie.pos.y, this.#random() * Math.PI * 2);
      this.#gibs(gore, body, zombie.pos.y, 6);
    }
  }

  /**
   * A badly hurt zombie took a step: a drop of blood marks the ground, and a crawler drags a smear.
   *
   * @param zombie The zombie
   */
  bleedOnto(zombie: Zombie): void {
    const spatter = pickOne(fxTextures().spatters, this.#random);

    if (spatter) {
      const crawling = zombie.kind === "crawler";

      this.#decals.add(spatter, {
        x: zombie.pos.x + (this.#random() - 0.5) * 6,
        y: zombie.pos.y + (this.#random() - 0.5) * 4,
        rotation: crawling ? Math.atan2(zombie.facingTo.y, zombie.facingTo.x) : this.#random() * Math.PI * 2,
        scale: crawling ? 0.45 : 0.18 + this.#random() * 0.12,
        stretch: crawling ? 2.2 : 1,
        opacity: crawling ? 0.75 : 0.85,
        life: SETTINGS.feel.decalLife,
      });
    }
  }

  /**
   * A kill's gore: chunks thrown along the hit, more for heavier hits, and now and then the head or
   * a limb torn off.
   *
   * @param zombie The zombie
   * @param angle The way the killing hit went, in radians
   * @param share How much of its health the hit took, heavier hits taking more
   */
  #gore(zombie: Zombie, angle: number, share: number): void {
    const { gibs, headChance, limbChance } = SETTINGS.gore;
    const body = zombie.bodyCenter;
    const gore = goreOf(zombie.kind);
    const chance = this.#random();

    this.#gibs(gore, body, zombie.pos.y, Math.round(gibs.least + (gibs.most - gibs.least) * Math.min(1, share)), angle);

    if (chance < headChance) {
      this.#tear(gore.part("head", this.#random), gore.scale, { x: body.x, y: body.y - ZOMBIES[zombie.kind].radius }, zombie.pos.y, angle + (this.#random() - 0.5) * 1.4);
    }
    else if (chance < headChance + limbChance) {
      this.#tear(gore.limb(this.#random), gore.scale, body, zombie.pos.y, angle + (this.#random() - 0.5) * 1.8);
    }
  }

  /**
   * Throws bloody chunks of flesh and bone from a body, spattering where they land.
   *
   * @param gore What the zombie sheds
   * @param from Where they burst from
   * @param ground The ground under it
   * @param count How many
   * @param angle The way they're thrown, or `null` for every way
   */
  #gibs(gore: TGore, from: TVec, ground: number, count: number, angle: number | null = null): void {
    for (let gib = 0; gib < count; gib++) {
      const image = gore.loose(this.#random);
      const way = angle === null ? this.#random() * Math.PI * 2 : angle + (this.#random() - 0.5) * 1.6;

      if (image) {
        this.#torn(image, from, ground, way, gore.scale * (0.8 + this.#random() * 0.4));
      }
    }
  }

  /**
   * Tears a head or limb off, sending it tumbling, in a spurt of blood.
   *
   * @param image The piece, or `null` when the zombie has none such to lose
   * @param scale How big it's drawn
   * @param from Where it comes off
   * @param ground The ground under it
   * @param angle The way it flies, in radians
   */
  #tear(image: TNullable<HTMLCanvasElement>, scale: number, from: TVec, ground: number, angle: number): void {
    this.#particles.burst("blood", from, 12, angle, 0.8);

    if (image) {
      this.#torn(image, from, ground, angle, scale);
    }
  }

  /**
   * Throws a torn-off piece that bounces, spatters where it lands and lies a while.
   *
   * @param image The piece
   * @param from Where it comes off
   * @param ground The ground under it
   * @param angle The way it flies, in radians
   * @param scale How big it's drawn
   */
  #torn(image: HTMLCanvasElement, from: TVec, ground: number, angle: number, scale: number): void {
    this.#debris.throw(
      { x: from.x, y: ground, angle, speed: 70 + this.#random() * 150, lift: 120 + this.#random() * 140, spin: (this.#random() - 0.5) * 20, height: Math.max(0, ground - from.y) },
      {
        image,
        scale,
        linger: SETTINGS.gore.linger,
        landed: (x, y) => {
          const spatter = pickOne(fxTextures().spatters, this.#random);

          if (spatter) {
            this.#decals.add(spatter, { x, y, rotation: this.#random() * Math.PI * 2, scale: 0.35 + this.#random() * 0.25, opacity: 0.85, life: SETTINGS.feel.decalLife });
          }
        },
      },
    );
  }

  /**
   * A zombie fell: its corpse plays its death and a pool of blood spreads under it. A bloater
   * bursts instead, leaving nothing but gore.
   *
   * @param zombie The zombie, its state intact
   */
  fall(zombie: Zombie): void {
    // A bloater bursts, and so does a body hit far past its health: neither leaves a corpse. A
    // corpse pools its blood once the blow that killed it stops throwing it.
    const burst = zombie.kind === "bloater" || this.#burstBodies.delete(zombie);

    this.#tags.forget(zombie);

    if (burst || !this.#corpses.lay(zombie)) {
      this.#pool(zombie.pos, zombie.kind);
    }
  }

  /**
   * A pool of blood spreading where a zombie lies, darker under the big ones.
   *
   * @param at Where
   * @param kind What kind of zombie it was
   */
  #pool(at: TVec, kind: TZombieKind): void {
    const pool = pickOne(Resources.blood, this.#random);

    if (pool) {
      this.#decals.add(pool.image, {
        x: at.x,
        y: at.y,
        rotation: (this.#random() - 0.5) * 0.6,
        scale: 0.7 * (ZOMBIES[kind].radius / 9) * (0.8 + this.#random() * 0.4),
        opacity: 0.9,
        life: SETTINGS.feel.decalLife,
        tint: kind === "brute" || isBoss(kind) ? TINTS.bloodDark : null,
      });
    }
  }

  /**
   * A thrown body slammed into a wall: a puff of dust off it and blood splashed at its foot,
   * more the harder it struck.
   *
   * @param at Where the body lies, against the wall
   * @param speed How fast it struck
   * @param way The way it went
   */
  #slam(at: TVec, speed: number, way: TVec): void {
    const hard = Math.min(1, speed / SETTINGS.gore.fling.most);
    const wall = { x: at.x + way.x * SETTINGS.gore.fling.radius, y: at.y + way.y * SETTINGS.gore.fling.radius };
    const back = Math.atan2(-way.y, -way.x);
    const spatter = pickOne(fxTextures().spatters, this.#random);

    this.#particles.burst("dust", wall, 3 + Math.round(hard * 6), back, 1.6);
    this.#particles.burst("blood", wall, 6 + Math.round(hard * 14), back, 1.4);

    if (spatter) {
      this.#decals.add(spatter, { x: wall.x, y: wall.y, rotation: Math.atan2(way.y, way.x), scale: 0.35 + hard * 0.4, opacity: 0.85, life: SETTINGS.feel.decalLife });
    }
  }

  /**
   * A thrown body dragged along the ground, leaving a streak of blood behind.
   *
   * @param at Where
   * @param way The way it slides
   */
  #smear(at: TVec, way: TVec): void {
    const spatter = pickOne(fxTextures().spatters, this.#random);

    if (spatter) {
      this.#decals.add(spatter, { x: at.x, y: at.y, rotation: Math.atan2(way.y, way.x), scale: 0.22 + this.#random() * 0.1, opacity: 0.6, life: SETTINGS.feel.decalLife, stretch: 2.2 });
    }
  }

  /**
   * A prize revealed: a burst of light and sparks in its color.
   *
   * @param at Where it shows
   * @param color Its color
   */
  reveal(at: TVec, color: Color): void {
    this.#blasts.ring(at, 40, color, 0.4);
    this.#blasts.light(at, 80, color, 0.5);
    this.#particles.burst("sparks", at, 24);
  }

  /**
   * A kill lands: a flare of hot light on the ground under the body, bigger for the big ones.
   *
   * @param at The body
   * @param big Whether it was a big one, such as a brute
   */
  flare(at: TVec, big: boolean): void {
    this.#blasts.light(at, big ? 70 : 34, TINTS.kill, big ? 0.22 : 0.12);
  }

  /**
   * Sends green motes up around someone healed.
   *
   * @param at Where they stand
   * @param count How many
   */
  mend(at: TVec, count: number): void {
    this.#particles.burst("mend", at, count);
  }

  /**
   * Something was collected: a glint and a flash of its color where it was.
   *
   * @param at Where
   * @param tint Its color
   */
  collect(at: TVec, tint: Color): void {
    this.#gunfire.glint(at, 0.55, this.#random());
    this.#blasts.light(at, 22, tint, 0.18);
  }

  /**
   * A body burst under a killing blow: a quick ring of air and a spray of sparks.
   *
   * @param at The body
   */
  pop(at: TVec): void {
    this.#blasts.ring(at, 34, TINTS.white, 0.18);
    this.#particles.burst("sparks", at, 6);
  }

  /**
   * A shockwave: a ring racing out to its reach, light, and sparks.
   *
   * @param at Where it starts
   * @param radius How far it reaches
   * @param color Its color
   */
  pulse(at: TVec, radius: number, color: Color): void {
    this.#blasts.ring(at, radius, color, 0.35);
    this.#blasts.light(at, radius * 1.2, color, 0.3);
    this.#particles.burst("sparks", at, 14);
  }

  /**
   * Fire left behind on the ground, such as by a burning dash.
   *
   * @param at Where
   */
  fireTrail(at: TVec): void {
    this.#particles.burst("fire", at, 2);
    this.#particles.burst("embers", at, 1);
  }

  /**
   * Someone on fire flares up: flames and embers lick off their body.
   *
   * @param body Who burns
   */
  burn(body: Character): void {
    this.#particles.burst("fire", body.bodyCenter, 5);
    this.#particles.burst("embers", body.bodyCenter, 3);
  }

  /**
   * A beam burned through the air: a bright line, and light and sparks where it stopped.
   *
   * @param from Where it started
   * @param to Where it ended
   * @param color Its color
   */
  beam(from: TVec, to: TVec, color: Color): void {
    this.#gunfire.beam(from, to, color);
    this.#blasts.light(to, 34, color, 0.2);
    this.#particles.burst("sparks", to, 14);
  }

  /**
   * A gun gathers its charge: a cold light swelling at the muzzle.
   *
   * @param muzzle Where its barrel ends
   * @param share How far charged, from 0 to 1
   */
  charge(muzzle: TVec, share: number): void {
    this.#blasts.light(muzzle, 10 + 34 * share, TINTS.charge, 0.05);
  }

  /**
   * A flame vent burst: a ring of fire and embers, and its light.
   *
   * @param at Where
   * @param radius How far its flames reach
   */
  vent(at: TVec, radius: number): void {
    this.#particles.burst("fire", at, 14);
    this.#particles.burst("embers", at, 10);
    this.#blasts.ring(at, radius, TINTS.fire, 0.3);
    this.#blasts.light(at, radius * 1.4, TINTS.fire, 0.35);
  }

  /**
   * A running trap's nozzle blew: a tongue of flame, or a gout of freezing vapor.
   *
   * @param at Where
   * @param cold Whether it's vapor
   */
  jet(at: TVec, cold: boolean): void {
    // Both shoot straight up out of the ground, which is up the screen.
    this.#particles.burst(cold ? "steam" : "fire", at, cold ? 5 : 6, -Math.PI / 2, 0.7);
    this.#particles.burst(cold ? "frost" : "embers", at, 2, -Math.PI / 2, 0.9);
    this.#blasts.light(at, cold ? 30 : 44, cold ? TINTS.cold : TINTS.fire, 0.16);
  }

  /**
   * A barrel burst and spilled what was in it: glue and acid splash out, fuel goes up in flames and
   * coolant in vapor, and bits of the barrel fly. A hydrant's water throws it to pieces.
   *
   * @param kind What was in it
   * @param at Where
   * @param radius How far it runs
   */
  spilled(kind: TBarrelId, at: TVec, radius: number): void {
    this.#scatter(at, 6, Color.fromHex(BARRELS[kind].chips), 0.6);

    switch (kind) {
      case "sticky":
        this.#particles.burst("glue", at, 34);
        this.#blasts.splash(at, radius, TINTS.glue, 0.35);
        break;

      case "acid":
        this.#particles.burst("acid", at, 40);
        this.#blasts.splash(at, radius, TINTS.acid, 0.35);
        this.#blasts.light(at, radius * 1.2, TINTS.acid, 0.3);
        break;

      case "fuel":

      case "gas":
        this.#particles.burst("fire", at, 30);
        this.#particles.burst("embers", at, 22);
        this.#particles.burst("smoke", at, 6);
        this.#blasts.ring(at, radius, TINTS.fire, 0.35);
        this.#blasts.light(at, radius * 1.6, TINTS.fire, 0.4);
        this.#scorch(at, radius * 0.8);
        break;

      case "frost":
        this.#particles.burst("steam", at, 30);
        this.#particles.burst("frost", at, 40);
        this.#blasts.ring(at, radius, TINTS.cold, 0.4);
        this.#blasts.light(at, radius * 1.3, TINTS.cold, 0.35);
        break;

      case "hydrant":
        this.#particles.burst("water", at, 60);
        this.#particles.burst("dust", at, 8);
        this.#scatter(at, 8, Color.fromHex(BARRELS[kind].chips), 1);
        this.#blasts.ring(at, radius * 0.75, TINTS.water, 0.35);
        break;
    }
  }

  /**
   * A hydrant was struck, and held: water spits out of it, and flakes of its paint fly.
   *
   * @param at Where
   */
  leak(at: TVec): void {
    this.#particles.burst("water", at, 7, -Math.PI / 2, 2.2);
    this.#scatter(at, 2, Color.fromHex(BARRELS.hydrant.chips), 0.5);
  }

  /**
   * Something on fire around town flickered: its light jumps over what's near, and now and then an
   * ember rises off it.
   *
   * @param at Where its flames start
   * @param ground The ground they burn over, which may be under what stands in the light's way
   */
  flicker(at: TVec, ground: TVec): void {
    const within = this.#baseAt(ground);

    this.#blasts.lamps.light({ at: { x: at.x, y: at.y - 8 }, reach: 150, color: TINTS.fire, strength: 0.34 + 0.16 * this.#random(), seconds: 0.5, way: null, within });

    if (this.#random() < 0.3) {
      this.#particles.burst("embers", { x: at.x, y: at.y - 20 }, 1, -Math.PI / 2, 0.9);
    }
  }

  /**
   * Steam rose where the rain got to something hot.
   *
   * @param at Where
   * @param puffs How much of it
   */
  steamed(at: TVec, puffs: number): void {
    this.#particles.burst("barrelSmoke", at, puffs, -Math.PI / 2, 0.8);
  }

  /**
   * A battered car smokes from under its hood: thinly at first, then thick and black once it's on fire.
   *
   * @param at Where it comes out
   * @param thick Whether it's on fire
   */
  smolder(at: TVec, thick: boolean): void {
    this.#particles.burst(thick ? "soot" : "muzzleSmoke", { x: at.x, y: at.y - (thick ? 24 : 6) }, 1, -Math.PI / 2, 0.5);
  }

  /**
   * Something burst into flame.
   *
   * @param at Where its flames start
   * @param ground The ground they burn over
   */
  kindle(at: TVec, ground: TVec): void {
    this.#particles.burst("fire", at, 12, -Math.PI / 2, 1.4);
    this.#particles.burst("embers", at, 10, -Math.PI / 2, 1.2);
    this.#blasts.light(at, 60, TINTS.fire, 0.35, this.#baseAt(ground));
  }

  /**
   * A tire slid over the street, leaving its mark.
   *
   * @param from Where it was
   * @param to Where it got to
   * @param hard How hard it slid, from 0 to 1
   */
  tread(from: TVec, to: TVec, hard: number): void {
    const { tread } = fxTextures();
    const way = sub(to, from);
    const scale = TREAD.width / tread.height;

    // Each stretch runs a little into the next, so no gap shows as they turn.
    this.#treads.add(tread, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, rotation: Math.atan2(way.y, way.x), scale, stretch: (length(way) + TREAD.lap) / (tread.width * scale), opacity: 0.22 + 0.4 * hard, life: SETTINGS.feel.treadLife });
  }

  /**
   * A tire threw something up behind it: dust as it slid, or spray off a wet street.
   *
   * @param at Where it stands
   * @param angle The way it's thrown, in radians
   * @param wet Whether it's spray
   */
  kickedUp(at: TVec, angle: number, wet: boolean): void {
    if (wet) {
      this.#particles.burst("spray", at, 3, angle, 0.9);
    }
    else {
      this.#particles.burst("tireDust", at, 2, angle, 1.2);
    }
  }

  /**
   * A car's exhaust puffed.
   *
   * @param at Where it comes out
   * @param angle The way it's blown, in radians
   */
  exhaust(at: TVec, angle: number): void {
    this.#particles.burst("exhaust", at, 2, angle, 0.7);
  }

  /**
   * A car ran into something: sparks off its panels, bits of it knocked off, and dust.
   *
   * @param at Where they touched
   * @param hard How hard, from 0 to 1
   */
  crunched(at: TVec, hard: number): void {
    this.#particles.burst("sparks", at, Math.round(8 + 22 * hard));
    this.#particles.burst("dust", at, Math.round(4 + 10 * hard));
    this.#scatter(at, Math.round(2 + 6 * hard), TINTS.rubble, 0.5);
  }

  /**
   * A boat's engine puffs smoke, thicker the harder it works.
   *
   * @param at Where it comes out
   * @param puffs How much
   */
  chug(at: TVec, puffs: number): void {
    this.#particles.burst("muzzleSmoke", at, puffs, -Math.PI / 2, 0.7);
  }

  /**
   * A boat leaves churned water behind it.
   *
   * @param at Where
   */
  wash(at: TVec): void {
    this.#particles.burst("wash", at, 2);
  }

  /**
   * A vortex drags the air around it in, tighter and brighter the nearer it is to closing.
   *
   * @param at Where
   * @param radius How far it reaches
   * @param share How near it is to closing, from 0 to 1
   */
  swirl(at: TVec, radius: number, share: number): void {
    for (let index = 0; index < 3; index++) {
      const angle = this.#random() * Math.PI * 2;
      const reach = radius * (0.35 + 0.6 * this.#random());

      // Thrown across its pull rather than straight in, so it spirals.
      this.#particles.burst("void", offset(at, angle, reach), 2, angle + Math.PI * 0.8, 0.25);
    }

    this.#blasts.light(at, 26 + 40 * share, TINTS.void, 0.14);
  }

  /**
   * A wall of flame rolled out from a point, leaving scorched ground behind.
   *
   * @param at Where
   * @param radius How far it rolled
   */
  backdraft(at: TVec, radius: number): void {
    const tongues = 26;

    for (let index = 0; index < tongues; index++) {
      const angle = (index / tongues) * Math.PI * 2;
      const reach = radius * (0.25 + 0.55 * this.#random());

      this.#particles.burst("fire", offset(at, angle, reach), 5, angle, 0.5);
    }

    this.#particles.burst("embers", at, 40);
    this.#particles.burst("smoke", at, 12);
    this.#blasts.ring(at, radius, TINTS.fire, 0.5);
    this.#blasts.ring(at, radius * 0.7, TINTS.fire, 0.35);
    this.#blasts.light(at, radius * 0.85, TINTS.fire, 0.35);
    this.#scorch(at, radius * 0.5);
  }

  /**
   * A boombox thumped: a ring as wide as its cones throw.
   *
   * @param at Where
   */
  thump(at: TVec): void {
    this.#blasts.ring(at, 46, TINTS.bass, 0.32);
    this.#blasts.light(at, 34, TINTS.bass, 0.16);
  }

  /**
   * A turret's shot flashed at its muzzle.
   *
   * @param muzzle Where
   * @param angle The way it fired, in radians
   */
  sentry(muzzle: TVec, angle: number): void {
    this.#gunfire.flash(muzzle, angle, { size: 0.6, shape: "star", heat: "powder" }, this.#random());
    this.#blasts.lamps.light({ at: muzzle, reach: 110, color: TINTS.powder, strength: 0.5, seconds: 0.07, way: angle });
    this.#particles.burst("muzzleSmoke", muzzle, 1, angle, 0.8);
  }

  /**
   * A prop broke apart: chunks of it fly off in a puff of dust.
   *
   * @param position Its middle
   * @param tint The color of its bits
   */
  shatter(position: TVec, tint: Color): void {
    this.#particles.burst("dust", position, 10);
    this.#scatter(position, 7, tint, 0.55);
  }

  /**
   * A gun levels up in the player's hands: a ring of its tier's color and a spray of sparks.
   *
   * @param position The player's middle
   * @param tone The tier's color
   */
  upgrade(position: TVec, tone: Color): void {
    this.#particles.burst("sparks", position, 22);
    this.#blasts.ring(position, 46, tone, 0.5);
    this.#blasts.light(position, 70, tone, 0.4);
  }

  /**
   * Something blew up.
   *
   * @param kind What
   * @param position Its center
   * @param radius How far it reaches
   */
  explode(kind: TExplosion, position: TVec, radius: number): void {
    switch (kind) {
      case "barrel":
        this.#particles.burst("fire", position, 46);
        this.#particles.burst("smoke", position, 16);
        this.#particles.burst("embers", position, 30);
        this.#particles.burst("sparks", position, 24);
        this.#blasts.ring(position, radius * 1.15, TINTS.fire);
        this.#blasts.light(position, radius * 1.7, TINTS.fire, 0.45);
        this.#scatter(position, 7, TINTS.barrel, 0.75);
        this.#scatter(position, 6, TINTS.char, 0.6);
        this.#scorch(position, radius * 0.9);
        break;

      case "bloater":
        this.#particles.burst("acid", position, 40);
        this.#particles.burst("blood", position, 30);
        this.#blasts.splash(position, radius, TINTS.acid, 0.35);
        this.#blasts.light(position, radius * 1.3, TINTS.acid, 0.3);
        this.#scatter(position, 10, TINTS.gore, 0.65);

        for (let drop = 0; drop < 8; drop++) {
          this.#drip(position, position.y, this.#random() * Math.PI * 2);
        }
        break;

      // Bigger than a barrel's, and it throws panels and glass about.
      case "car":
        this.#particles.burst("fire", position, 74);
        this.#particles.burst("smoke", position, 26);
        this.#particles.burst("embers", position, 48);
        this.#particles.burst("sparks", position, 40);
        this.#blasts.ring(position, radius * 1.15, TINTS.fire, 0.55);
        this.#blasts.ring(position, radius * 0.75, TINTS.white, 0.3);
        this.#blasts.light(position, radius * 1.6, TINTS.fire, 0.6, this.#baseAt(position));
        this.#scatter(position, 9, TINTS.steel, 1.15);
        this.#scatter(position, 10, TINTS.char, 0.8);
        this.#scatter(position, 8, TINTS.glass, 0.4);
        this.#billow(position, radius * 0.5, Math.round(radius / 9));
        this.#scorch(position, radius * 0.95);
        break;

      case "nuke":
        this.#blasts.ring(position, radius, TINTS.white, 0.8);
        this.#blasts.light(position, radius, TINTS.white, 0.6);
        this.#particles.burst("embers", position, 60);
        break;

      case "slam":
        this.#particles.burst("dust", position, 40);
        this.#blasts.ring(position, radius * 1.1, TINTS.dust, 0.4);
        this.#scatter(position, 10, TINTS.rubble, 0.7);
        this.#crack(position, radius);
        this.#billow(position, radius * 0.55, Math.round(radius / 9));
        break;

      // A small burst, such as an explosive tip's: a puff of flame and a ring of sparks.
      case "pop":
        this.#particles.burst("fire", position, 5);
        this.#particles.burst("sparks", position, 10);
        this.#blasts.ring(position, radius, TINTS.fire, 0.25);
        this.#blasts.light(position, radius * 1.4, TINTS.fire, 0.18);
        break;
    }
  }

  /**
   * A hit arced on to another zombie: a crackling line of light, and sparks where it lands.
   *
   * @param from Where it left
   * @param to Where it landed
   */
  arc(from: TVec, to: TVec): void {
    this.#gunfire.bolt(from, to, TINTS.arc, this.#random);
    this.#particles.burst("arc", to, 8);
    this.#blasts.light(to, 34, TINTS.arc, 0.12);
  }

  /**
   * Smokes from the barrel in hand once it rests, hot from firing, until it has cooled.
   *
   * @param muzzle Where its barrel ends
   * @param seconds The frame time
   */
  #smoke(muzzle: TVec, seconds: number): void {
    const barrel = this.#barrel;

    barrel.rested += seconds;
    barrel.smoked += seconds;
    barrel.heat = Math.max(0, barrel.heat - BARREL.cooling * seconds);

    if (barrel.rested < BARREL.rest || barrel.heat < BARREL.smokes || barrel.smoked < BARREL.every) {
      return;
    }

    barrel.smoked = 0;
    // Hot smoke rises, which is up the screen.
    this.#particles.burst("barrelSmoke", muzzle, 1, -Math.PI / 2, 0.7);
  }

  /**
   * Draws the shadows bodies throw across the ground from the brightest lamp that reaches them, away
   * from the light and longer the nearer it is.
   *
   * @param context The graphics context
   * @param view What the camera sees, in world units
   */
  #drawShadows(context: ExcaliburGraphicsContext, view: TBox): void {
    const [brightest] = this.#blasts.lamps.brightest(view);

    if (!brightest || brightest.flare < SHADOW.faintest) {
      return;
    }

    const { lamp, flare, walls } = brightest;
    const image = fxTextures().glow;
    let drawn = 0;

    for (const { pos } of this.#bodies()) {
      const away = { x: pos.x - lamp.at.x, y: pos.y - lamp.at.y };
      const span = Math.hypot(away.x, away.y);
      const share = 1 - span / lamp.reach;

      if (share <= 0 || span < 1 || !litAt(walls, away)) {
        continue;
      }

      const reach = SHADOW.length * (0.6 + share);
      const angle = Math.atan2(away.y, away.x);

      stamp(context, image, {
        ...offset(pos, angle, reach * 0.5),
        rotation: angle,
        scale: SHADOW.width / image.width,
        stretch: (reach * 1.5) / SHADOW.width,
        opacity: Math.min(1, flare) * share * SHADOW.opacity,
        tint: Color.Black,
      });
      drawn += 1;

      if (drawn >= SHADOW.most) {
        break;
      }
    }
  }

  /**
   * The lights flaring up around the town, for the screen's shader to light it by.
   *
   * @returns The lamps
   */
  get lamps(): Lamps {
    return this.#blasts.lamps;
  }

  /**
   * A critical hit: a bright glint where it landed and a flick of sparks.
   *
   * @param at Where
   */
  critical(at: TVec): void {
    this.#gunfire.glint(at, 1.1, this.#random());
    this.#particles.burst("sparks", at, 7);
    this.#blasts.light(at, 26, TINTS.critical, 0.12);
  }

  /**
   * A hit rang off armor: sparks flying back the way it came.
   *
   * @param at Where
   * @param travel The way the hit went
   */
  deflect(at: TVec, travel: TVec): void {
    this.#particles.burst("sparks", at, 8, Math.atan2(-travel.y, -travel.x), 1.4);
    this.#gunfire.glint(at, 0.6, this.#random());
  }

  /**
   * A frozen body burst: shards and vapor thrown all round.
   *
   * @param at Where
   * @param radius How far its shards fly
   */
  shards(at: TVec, radius: number): void {
    this.#particles.burst("frost", at, 34);
    this.#particles.burst("steam", at, 8);
    this.#blasts.ring(at, radius, TINTS.cold, 0.28);
    this.#blasts.light(at, radius, TINTS.cold, 0.2);
    this.#scatter(at, 8, TINTS.cold, 0.5);
  }

  /**
   * Kicks dust up off the ground.
   *
   * @param at Where
   * @param count How much
   */
  dust(at: TVec, count: number): void {
    this.#particles.burst("dust", at, count);
  }

  /**
   * A hammer came down: dust thrown up in a ring, and the ground broken.
   *
   * @param at Where
   * @param radius How far it shook the ground
   */
  quake(at: TVec, radius: number): void {
    this.#particles.burst("dust", at, 18);
    this.#blasts.ring(at, radius, TINTS.dust, 0.3);
    this.#scatter(at, 5, TINTS.rubble, 0.5);
  }

  /**
   * A chainsaw's teeth cut: blood thrown back over it when they bite, and a whiff of its exhaust.
   *
   * @param tip Where its teeth are
   * @param angle The way it points, in radians
   * @param bit Whether they bit
   */
  saw(tip: TVec, angle: number, bit: boolean): void {
    if (bit) {
      this.#particles.burst("blood", tip, 9, angle + Math.PI + (this.#random() - 0.5), 1.5);
      this.#particles.burst("sparks", tip, 2, angle + Math.PI, 1.2);
    }
    else if (this.#random() < 0.35) {
      this.#particles.burst("barrelSmoke", tip, 1, angle + Math.PI, 0.8);
    }
  }

  /**
   * A glob of acid splashed down: a green splash and droplets.
   *
   * @param at Where
   * @param radius How far it splashes
   */
  splash(at: TVec, radius: number): void {
    this.#particles.burst("acid", at, 18);
    this.#particles.burst("venom", at, 9, -Math.PI / 2, 2.2);
    this.#blasts.light(at, radius * 1.1, TINTS.acid, 0.2);
    this.#blasts.splash(at, radius, TINTS.acid, 0.3);
  }

  /**
   * Cold took hold of a zombie: ice flakes off its body.
   *
   * @param at Its body
   */
  frost(at: TVec): void {
    this.#particles.burst("frost", at, 6);
  }

  /**
   * A board was torn off a window: it flies off the way the zombie pulled, in a spray of
   * splinters and dust.
   *
   * @param position The window's middle
   * @param angle The way the board is pulled, in radians
   */
  tearBoard(position: TVec, angle: number): void {
    this.#particles.burst("splinters", position, 14, angle, 1.8);
    this.#particles.burst("dust", position, 6, angle, 2.4);
    this.#plank(position, angle + (this.#random() - 0.5) * 0.8, TINTS.wood);
  }

  /**
   * A board was nailed back onto a window: a puff of dust and a few splinters.
   *
   * @param position The window's middle
   */
  nailBoard(position: TVec): void {
    this.#particles.burst("dust", position, 4);
    this.#particles.burst("splinters", position, 4);
  }

  /**
   * A door was bought open: its barriers burst apart in dust and broken pieces.
   *
   * @param tiles The middle of each of its tiles
   */
  openDoor(tiles: readonly TVec[]): void {
    for (const tile of tiles) {
      this.#particles.burst("dust", tile, 14);
      this.#particles.burst("splinters", tile, 8);

      this.#plank(tile, this.#random() * Math.PI * 2, TINTS.hazard);
      this.#plank(tile, this.#random() * Math.PI * 2, TINTS.wood);
    }
  }

  /**
   * Ages everything.
   *
   * @param seconds The game time passed
   * @param muzzle Where the gun in hand's barrel ends, while one is out, for the smoke off it
   */
  update(seconds: number, muzzle: TNullable<TVec>): void {
    if (muzzle) {
      this.#smoke(muzzle, seconds);
    }

    this.#debris.update(seconds);
    this.#decals.update(seconds);
    this.#treads.update(seconds);
    this.#pits.update(seconds);
    this.#gunfire.update(seconds);
    this.#blasts.update(seconds);
    this.#swipes.update(seconds);
    this.#corpses.update(seconds);
    this.#numbers.update(seconds);
    this.#tags.update(seconds);
  }

  /**
   * Shows the name and health of the zombie under the mouse.
   *
   * @param zombie The zombie, or `null` with none under it
   */
  hover(zombie: TNullable<Zombie>): void {
    this.#tags.hover(zombie);
  }

  /**
   * Shows how much an animal that came along has left, as something hurts it.
   *
   * @param pet It
   */
  petHurt(pet: Follower): void {
    this.#tags.hurt(pet);
  }

  /**
   * Clears everything, for a fresh run.
   */
  reset(): void {
    this.#particles.reset();
    this.#debris.reset();
    this.#decals.reset();
    this.#treads.reset();
    this.#pits.reset();
    this.#gunfire.reset();
    this.#blasts.reset();
    this.#swipes.reset();
    this.#corpses.reset();
    this.#numbers.reset();
    this.#tags.reset();
    this.#barrel.heat = 0;
  }

  /**
   * Throws a drop of blood that leaves a small stain where it lands.
   *
   * @param from Where it starts, in the air
   * @param ground Where the ground is under it, down the screen
   * @param angle The way it flies
   */
  #drip(from: TVec, ground: number, angle: number): void {
    const height = Math.max(0, ground - from.y);

    this.#debris.throw(
      { x: from.x, y: ground, angle, speed: 40 + this.#random() * 110, lift: 40 + this.#random() * 80, spin: 0, height },
      {
        image: fxTextures().droplet,
        scale: 0.7,
        linger: 0,
        landed: (x, y) => {
          const spatter = pickOne(fxTextures().spatters, this.#random);

          if (spatter) {
            this.#decals.add(spatter, { x, y, rotation: this.#random() * Math.PI * 2, scale: 0.3 + this.#random() * 0.25, opacity: 0.85, life: SETTINGS.feel.decalLife });
          }
        },
      },
    );
  }

  /**
   * Throws chunks of debris out from a point.
   *
   * @param position Where
   * @param count How many
   * @param tint Their color
   * @param size How big they are
   * @param force How hard they're thrown, against a blast
   */
  #scatter(position: TVec, count: number, tint: Color, size: number, force = 1): void {
    for (let chunk = 0; chunk < count; chunk++) {
      this.#debris.throw(
        { x: position.x, y: position.y, angle: this.#random() * Math.PI * 2, speed: (80 + this.#random() * 200) * force, lift: (160 + this.#random() * 220) * force, spin: (this.#random() - 0.5) * 30, height: 6 },
        { image: fxTextures().chunk, scale: size * (0.5 + this.#random() * 0.6), tint, linger: 4 },
      );
    }
  }

  /**
   * Throws a broken plank.
   *
   * @param from Where it starts
   * @param angle The way it flies
   * @param tint Its color
   */
  #plank(from: TVec, angle: number, tint: Color): void {
    this.#debris.throw(
      { x: from.x, y: from.y, angle, speed: 60 + this.#random() * 90, lift: 150 + this.#random() * 90, spin: (this.#random() - 0.5) * 16, height: 12 },
      { image: fxTextures().chunk, scale: 0.7, stretch: 2.6, tint, linger: 2 },
    );
  }

  /**
   * Breaks the ground where something heavy came down.
   *
   * @param position Where
   * @param radius How far it shook the ground
   */
  #crack(position: TVec, radius: number): void {
    const crack = pickOne(fxTextures().cracks, this.#random);

    if (crack) {
      this.#decals.add(crack, { x: position.x, y: position.y, rotation: this.#random() * Math.PI * 2, scale: (radius * 1.9) / crack.width, opacity: 0.85, life: SETTINGS.feel.decalLife });
    }
  }

  /**
   * Rolls dust out along the ground in a ring.
   *
   * @param at Its middle
   * @param radius How far out it starts
   * @param puffs In how many puffs
   */
  #billow(at: TVec, radius: number, puffs: number): void {
    for (let puff = 0; puff < puffs; puff++) {
      const angle = ((puff + this.#random() * 0.7) / puffs) * Math.PI * 2;

      this.#particles.burst("dust", offset(at, angle, radius), 3, angle, 0.7);
    }
  }

  /**
   * Kicks dust up off the ground, one way.
   *
   * @param at Where
   * @param angle The way it goes, in radians
   * @param count How much
   */
  kickUp(at: TVec, angle: number, count: number): void {
    this.#particles.burst("footDust", at, count, angle, 1.1);
    this.#particles.burst("dust", at, Math.ceil(count / 2), angle, 0.9);
  }

  /**
   * Shakes a small stone loose: it hops off the ground and settles.
   *
   * @param at Where
   */
  pebble(at: TVec): void {
    this.#debris.throw(
      { x: at.x, y: at.y, angle: this.#random() * Math.PI * 2, speed: 8 + this.#random() * 26, lift: 60 + this.#random() * 70, spin: (this.#random() - 0.5) * 20, height: 1 },
      { image: fxTextures().chunk, scale: 0.22 + this.#random() * 0.22, tint: TINTS.rubble, linger: 0.5 },
    );
  }

  /**
   * A saw's teeth grind over the ground, throwing sparks and a whiff of exhaust.
   *
   * @param at Where they touch
   * @param angle The way the sparks fly, in radians
   */
  grind(at: TVec, angle: number): void {
    this.#particles.burst("sparks", at, 4, angle, 0.9);
    this.#blasts.light(at, 18, TINTS.powder, 0.08);

    if (this.#random() < 0.4) {
      this.#particles.burst("barrelSmoke", at, 1, -Math.PI / 2, 0.8);
    }
  }

  /**
   * Acid drips from a mouth.
   *
   * @param at The mouth
   * @param count How many drops
   */
  drool(at: TVec, count: number): void {
    this.#particles.burst("venom", at, count, Math.PI / 2, 1.6);
  }

  /**
   * Acid glows where it wells up.
   *
   * @param at Where
   * @param size How far
   */
  simmer(at: TVec, size: number): void {
    this.#blasts.light(at, size, TINTS.acid, 0.14);
  }

  /**
   * Acid bursts out of a mouth.
   *
   * @param at The mouth
   * @param angle The way it goes, in radians
   * @param big Whether it's a boss's
   */
  spew(at: TVec, angle: number, big: boolean): void {
    this.#particles.burst("venom", at, big ? 34 : 14, angle, big ? 1.3 : 0.7);
    this.#particles.burst("acid", at, big ? 8 : 3, angle, 1);
    this.#blasts.light(at, big ? 60 : 30, TINTS.acid, 0.22);
  }

  /**
   * What flies through the air sheds some of itself: drops of acid, or grit off a rock.
   *
   * @param acid Whether it's acid
   * @param at Where it is
   */
  shed(acid: boolean, at: TVec): void {
    this.#particles.burst(acid ? "venom" : "dust", at, 1);
  }

  /**
   * Rubble is torn out of the ground to be thrown.
   *
   * @param at Where whoever throws it stands
   * @param angle The way it's thrown, in radians
   * @param radius How wide they are
   */
  uproot(at: TVec, angle: number, radius: number): void {
    const spot = offset(at, angle, radius);

    this.#particles.burst("dust", spot, 18, angle, 1.6);
    this.#scatter(spot, 6, TINTS.rubble, 0.5);
    this.#crack(spot, radius * 1.6);
  }

  /**
   * Something big sets off, throwing dust out behind it.
   *
   * @param at Its feet
   * @param angle The way it goes, in radians
   * @param big Whether it's a boss
   */
  setOff(at: TVec, angle: number, big: boolean): void {
    this.#particles.burst("dust", at, big ? 20 : 9, angle + Math.PI, 1.2);
    this.#particles.burst("footDust", at, big ? 14 : 8, angle + Math.PI, 1.8);

    if (big) {
      this.#blasts.ring(at, 54, TINTS.dust, 0.3);
      this.#scatter(at, 4, TINTS.rubble, 0.4);
    }
  }

  /**
   * Something came down on its feet: a ring of dust.
   *
   * @param at Where
   */
  touchDown(at: TVec): void {
    this.#particles.burst("dust", at, 9);
    this.#blasts.ring(at, 30, TINTS.dust, 0.24);
  }

  /**
   * Something big ran into something that didn't give: dust, broken stone and cracked ground.
   *
   * @param at Where
   * @param radius How wide it is
   */
  crash(at: TVec, radius: number): void {
    this.#particles.burst("dust", at, 22);
    this.#blasts.ring(at, radius * 3, TINTS.dust, 0.3);
    this.#scatter(at, 6, TINTS.rubble, 0.5);
    this.#crack(at, radius * 1.8);
  }

  /**
   * A screamer shivers as its scream builds up.
   *
   * @param at Its body
   * @param radius How far
   */
  shiver(at: TVec, radius: number): void {
    this.#blasts.ring(at, radius, TINTS.scream, 0.22);
  }

  /**
   * A scream races out: one ring after another, each slower than the last.
   *
   * @param at Whose body it comes from
   * @param radius How far it carries
   */
  wail(at: TVec, radius: number): void {
    for (const [share, seconds] of [[1, 0.35], [0.86, 0.5], [0.7, 0.68]] as const) {
      this.#blasts.ring(at, radius * share, TINTS.scream, seconds);
    }

    this.#blasts.light(at, 34, TINTS.scream, 0.3);
  }

  /**
   * The earth stirs around whoever calls the dead: pale motes drawn in along the ground.
   *
   * @param at Where they stand
   * @param radius How far around it stirs
   * @param share How close the call is, from 0 to 1
   */
  stir(at: TVec, radius: number, share: number): void {
    const angle = this.#random() * Math.PI * 2;

    // Drawn across its pull rather than straight in, so it spirals.
    this.#particles.burst("void", offset(at, angle, radius * (0.6 + 0.4 * this.#random())), 2, angle + Math.PI * 0.8, 0.3);
    this.#blasts.light(at, 18 + 30 * share, TINTS.void, 0.14);
  }

  /**
   * A zombie heaves itself up out of the ground, which breaks open round it at first: earth flies, and its near edge
   * hides what's still down there.
   *
   * @param zombie The zombie
   * @param heave Which heave it is, from 0, and {@link OUT} as it's out
   */
  heave(zombie: Zombie, heave: number): void {
    const { pos, hole, scale: size, graphics, tag } = zombie;
    const at = { x: pos.x, y: pos.y };

    if (heave === OUT) {
      graphics.onPostDraw = null;
      zombie.squash(CLIMB.squash);
      this.#particles.burst("dust", at, 5);

      return;
    }

    if (!graphics.onPostDraw) {
      const edge = this.#pits.open(at, hole, tag);

      graphics.onPostDraw = context => edge(context, zombie.scale);
    }

    this.#particles.burst("dust", at, heave === 0 ? 8 : 4);
    this.#scatter(at, heave === 0 ? 5 : 3, TINTS.earth, CLIMB.clods * size.y, CLIMB.force);
  }

  /**
   * Something calls a zombie up, which digs itself out: what called it wells up with it.
   *
   * @param at Where
   * @param acid Whether that's acid
   */
  unearth(at: TVec, acid: boolean): void {
    if (acid) {
      this.#particles.burst("venom", at, 16, -Math.PI / 2, 1.8);
      this.#blasts.splash(at, 34, TINTS.acid, 0.35);
      this.#blasts.light(at, 40, TINTS.acid, 0.3);

      return;
    }

    this.#particles.burst("void", at, 8, -Math.PI / 2, 1.6);
    this.#blasts.light(at, 36, TINTS.void, 0.3);
  }

  /**
   * Blackens the ground where something blew up.
   *
   * @param position Where
   * @param radius How wide
   */
  #scorch(position: TVec, radius: number): void {
    const scorch = pickOne(fxTextures().scorches, this.#random);

    // The marks fade out well inside their images, so they're drawn larger than the blast.
    if (scorch) {
      this.#decals.add(scorch, { x: position.x, y: position.y, rotation: this.#random() * Math.PI * 2, scale: (radius * 2.6) / scorch.width, opacity: 0.9, life: SETTINGS.feel.decalLife * 1.5 });
    }
  }
}
