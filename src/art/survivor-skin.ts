import type { Actor } from "excalibur";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TVec } from "../core/vec";
import type { SheetFrames } from "./sheet-frames";
import type { TCharacterSkin, TPose } from "./skin";



import { MELEE } from "../content/weapons";
import { FrameAnimation } from "./frame-animation";
import { facingIndex } from "./sheet";
import { gunTint } from "./tiers";



/**
 * What the survivor has in hand, which picks the weapon layer.
 */
export interface TGear {
  readonly gun: TGunId;
  /** The gun's upgrade tier, which tints it */
  readonly tier: number;
  readonly melee: TMeleeId;
  /** Whether a melee swing is playing, which shows the melee weapon instead of the gun */
  readonly swinging: boolean;
}

/**
 * The body animation for each pose while holding a gun.
 */
const GUN_POSE: Readonly<Record<TPose, string>> = {
  rush: "run",
  idle: "idle",
  move: "walk",
};

/**
 * The survivor's skin: the baked body with a baked weapon layer over it, drawn together and
 * stepped in lockstep. The layer shows the gun in hand, tinted by its tier, or the melee weapon
 * during a swing. It keeps the survivor's gear, so each survivor needs its own skin.
 */
export class SurvivorSkin implements TCharacterSkin {
  readonly bodyOffset: TVec;
  readonly #body: SheetFrames;
  readonly #weapons: Readonly<Record<TGunId | TMeleeId, SheetFrames>>;
  readonly #scale: number;
  #gear: TGear = { gun: "pistol", tier: 0, melee: "knife", swinging: false };
  #shown = "";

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
   * Places the survivor's frames on the actor.
   *
   * @param actor The survivor's actor
   */
  attach(actor: Actor): void {
    this.#body.place(actor, this.#scale);
  }

  /**
   * Shows the body and weapon layer for the pose, gear and closest of the 8 directions, starting
   * both from their first frame whenever any of those change.
   *
   * @param actor The survivor's actor
   * @param pose The pose
   * @param facing The way it faces
   */
  show(actor: Actor, pose: TPose, facing: TVec): void {
    const { gun, tier, melee, swinging } = this.#gear;
    const direction = facingIndex(facing);
    const animation = swinging ? MELEE[melee].swing : GUN_POSE[pose];
    const weapon = swinging ? melee : gun;
    const key = `${animation}|${weapon}|${swinging ? 0 : tier}|${direction}`;

    if (key === this.#shown) {
      return;
    }

    const { frameDurationMs, loop } = this.#body.timing(animation);

    this.#shown = key;
    actor.graphics.use(new FrameAnimation({
      layers: [
        this.#body.layer(animation, direction),
        this.#weapons[weapon].layer(animation, direction, swinging ? null : gunTint(tier)),
      ],
      frameDurationMs,
      loop,
    }));
  }
}
