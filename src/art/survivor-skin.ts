import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TVec } from "../core/vec";
import type { SheetFrames } from "./sheet-frames";
import type { TCharacterSkin, TPose } from "./skin";



import { isDefined } from "@eoussama/core";

import { tierAt } from "../content/tiers";
import { MELEE } from "../content/weapons";
import { clampLength, offset } from "../core/vec";
import { SETTINGS } from "../settings";
import { FrameAnimation } from "./frame-animation";
import { gunFrames } from "./gun-looks";
import { directionAngle } from "./sheet";
import { gunTint } from "./tiers";



/**
 * What the survivor has in hand, which picks the weapon layer.
 */
export interface TGear {
  readonly gun: TGunId;
  /** The gun's level, whose tier tints it */
  readonly level: number;
  /** Whether the gun has evolved, which tints it alike at any level */
  readonly evolved: boolean;
  readonly melee: TMeleeId;
  /** Whether a melee swing is playing, which shows the melee weapon instead of the gun */
  readonly swinging: boolean;
  /** Whether the melee weapon's motor is running, held out in the gun's place */
  readonly sawing: boolean;
  /** Whether something is held overhead, which raises both arms and puts the weapon away */
  readonly carrying: boolean;
}

/**
 * The body animation for each pose while holding a gun.
 */
const GUN_POSE: Readonly<Record<TPose, string>> = {
  rush: "run",
  idle: "idle",
  move: "walk",
  attack: "idle",
  hit: "hit",
  death: "death",
};

/**
 * The body animation for each pose while carrying something overhead.
 */
const CARRY_POSE: Readonly<Record<TPose, string>> = {
  rush: "carryWalk",
  idle: "carryIdle",
  move: "carryWalk",
  attack: "carryIdle",
  hit: "hit",
  death: "death",
};

/**
 * Poses the body plays alone, its weapon dropped out of sight.
 */
const BODY_ONLY: ReadonlySet<string> = new Set(["hit", "death", "carryIdle", "carryWalk"]);

/**
 * The survivor's skin: the baked body with a baked weapon layer over it, drawn together and
 * stepped in lockstep. The layer shows the gun in hand, tinted by its tier, or the melee weapon
 * during a swing. It keeps the survivor's gear, so each survivor needs its own skin.
 */
export class SurvivorSkin implements TCharacterSkin {
  bodyOffset: TVec;
  #body: SheetFrames;
  readonly #weapons: Readonly<Record<TGunId | TMeleeId, SheetFrames>>;
  readonly #scale: number;
  #gear: TGear = { gun: "pistol", level: 0, evolved: false, melee: "knife", swinging: false, sawing: false, carrying: false };
  /** How far the gun in hand is thrown back right now, and the body with it, in the sheet's pixels */
  readonly #recoil = { x: 0, y: 0 };
  readonly #lean = { x: 0, y: 0 };
  #shown = "";
  /** The weapon layer shown last, which changes as a gun turns into another */
  #layer: TNullable<SheetFrames> = null;
  /** The barrel tip in each direction, from the feet, of each gun as it looks, found once */
  readonly #muzzles = new Map<SheetFrames, Map<number, TVec>>();
  /** The top of the raised hands in each direction while carrying, from the feet, found once */
  readonly #hands = new Map<number, TVec>();

  /**
   * Creates the skin.
   *
   * @param body The body sheet, with every pose the weapon layers use
   * @param weapons A layer sheet for each weapon
   * @param scale How large frames are drawn, relative to their baked size
   */
  constructor(body: SheetFrames, weapons: Readonly<Record<TGunId | TMeleeId, SheetFrames>>, scale: number) {
    this.#body = body;
    this.#weapons = weapons;
    this.#scale = scale;
    this.bodyOffset = body.bodyOffset(scale);
  }

  /**
   * Puts on another survivor's body. The weapon layers, baked on the same rig, sit over it alike.
   *
   * @param body The body sheet
   */
  wear(body: SheetFrames): void {
    if (body === this.#body) {
      return;
    }

    this.#body = body;
    this.bodyOffset = body.bodyOffset(this.#scale);
    this.#hands.clear();
    this.#muzzles.clear();
    this.#shown = "";
  }

  /**
   * Seconds a melee weapon's swing lasts.
   *
   * @param melee The melee weapon
   * @returns The swing's length
   */
  swingSeconds(melee: TMeleeId): number {
    const swing = this.#body.sheet.animations[MELEE[melee].swing];

    return swing ? (swing.frames * swing.frameDurationMs) / 1000 : 0;
  }

  /**
   * Changes what the survivor has in hand; it shows from the next update.
   *
   * @param gear The gear
   */
  setGear(gear: TGear): void {
    this.#gear = gear;
  }

  /**
   * Kicks the gun in hand back against the way it fired.
   *
   * @param angle The way it fired, in radians
   * @param back How far back it jumps, in world units
   */
  kick(angle: number, back: number): void {
    const { climb, most } = SETTINGS.feel.recoil;
    const far = back / this.#scale;
    const thrown = offset(this.#recoil, angle, -far);
    // The muzzle climbs with every shot, which is up the screen.
    const { x, y } = clampLength({ x: thrown.x, y: thrown.y - climb * far }, far * most);

    this.#recoil.x = x;
    this.#recoil.y = y;
  }

  /**
   * Brings the gun back to rest after a kick.
   *
   * @param seconds The frame time
   */
  settle(seconds: number): void {
    const { body, settle } = SETTINGS.feel.recoil;
    const keep = Math.exp(-seconds / settle);

    this.#recoil.x *= keep;
    this.#recoil.y *= keep;
    this.#lean.x = this.#recoil.x * body;
    this.#lean.y = this.#recoil.y * body;
  }

  /**
   * Finds where a gun's barrel ends when held facing a way, from the baked gun itself.
   *
   * @param gun The gun
   * @param facing The way the survivor faces
   * @returns The barrel's tip, in world units from the feet
   */
  muzzle(gun: TGunId, facing: TVec): TVec {
    const sheet = gun === this.#gear.gun ? this.#gunLayer : this.#weapons[gun];
    const direction = sheet.facing(facing);
    const tips = this.#muzzles.get(sheet) ?? new Map<number, TVec>();
    let muzzle = tips.get(direction);

    if (!isDefined(muzzle)) {
      const tip = sheet.reach(GUN_POSE.idle, direction, directionAngle(direction, sheet.directions)) ?? { x: this.bodyOffset.x / this.#scale, y: this.bodyOffset.y / this.#scale };

      muzzle = { x: tip.x * this.#scale, y: tip.y * this.#scale };
      this.#muzzles.set(sheet, tips.set(direction, muzzle));
    }

    return muzzle;
  }

  /**
   * The gun in hand's layer, as it looks at its level.
   *
   * @returns The layer
   */
  get #gunLayer(): SheetFrames {
    const { gun, level, evolved } = this.#gear;

    return gunFrames(gun, level, evolved) ?? this.#weapons[gun];
  }

  /**
   * Finds the top of the hands raised to carry something, facing a way, from the baked pose.
   *
   * @param facing The way the survivor faces
   * @returns The hands' top, in world units from the feet
   */
  hands(facing: TVec): TVec {
    const direction = this.#body.facing(facing);
    let hands = this.#hands.get(direction);

    if (!isDefined(hands)) {
      const top = this.#body.crown(CARRY_POSE.idle, direction) ?? { x: 0, y: this.bodyOffset.y * 2 / this.#scale };

      hands = { x: top.x * this.#scale, y: top.y * this.#scale };
      this.#hands.set(direction, hands);
    }

    return hands;
  }

  /**
   * Places the survivor's frames on the actor.
   *
   * @param actor The survivor's actor
   */
  attach(actor: Actor): void {
    this.#body.place(actor, this.#scale);
  }

  /**
   * Shows the body and weapon layer for the pose, gear and closest direction, starting both from
   * their first frame whenever any of those change. Each sheet picks from the directions it faces.
   *
   * @param actor The survivor's actor
   * @param pose The pose
   * @param facing The way it faces
   */
  show(actor: Actor, pose: TPose, facing: TVec): void {
    const { gun, level, evolved, melee, swinging, sawing, carrying } = this.#gear;
    const posed = (carrying ? CARRY_POSE : GUN_POSE)[pose];
    const animation = swinging && !BODY_ONLY.has(posed) ? MELEE[melee].swing : posed;
    const bladed = swinging || sawing;
    const layer = bladed ? this.#weapons[melee] : this.#gunLayer;
    const direction = this.#body.facing(facing);
    const key = `${animation}|${bladed ? melee : gun}|${bladed ? 0 : evolved ? -1 : tierAt(level)}|${direction}`;

    if (key === this.#shown && layer === this.#layer) {
      return;
    }

    const { frameDurationMs, loop } = this.#body.timing(animation);

    this.#shown = key;
    this.#layer = layer;
    actor.graphics.use(new FrameAnimation({
      layers: BODY_ONLY.has(animation)
        ? [this.#body.layer(animation, direction)]
        : [
            { ...this.#body.layer(animation, direction), offset: this.#lean },
            { ...layer.layer(animation, layer.facing(facing), bladed ? null : gunTint(level, evolved)), offset: this.#recoil },
          ],
      frameDurationMs,
      loop,
    }));
  }
}
