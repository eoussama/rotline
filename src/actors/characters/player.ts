import type { TNullable } from "@eoussama/core";
import type { SheetFrames } from "../../art/sheet-frames";
import type { SurvivorSkin, TGear } from "../../art/survivor-skin";
import type { TGunId } from "../../content/weapons";
import type { TDash } from "../../core/dash";
import type { TGrid, TTile } from "../../core/grid";
import type { THealth, TRegen } from "../../core/health";
import type { TPush } from "../../core/knockback";
import type { TBox, TVec } from "../../core/vec";
import type { TPlayerCore, TPlayerLook } from "../../systems/looks";

import { perkEffect } from "../../content/perks";
import { RIVAL_HARM } from "../../content/versus";
import { slideCircle } from "../../core/collision";
import { dashLeft, dashReadiness, dashWorth, READY, startDash, stepDash, untouchable, withDashes } from "../../core/dash";
import { tileCenter } from "../../core/grid";
import { createHealth, damage, heal, isDead, isFatal, spare, tick } from "../../core/health";
import { addPush, stepPush } from "../../core/knockback";
import { add, length, scale, wayOf, ZERO } from "../../core/vec";
import { DEV } from "../../dev";
import { SETTINGS } from "../../settings";
import { Character } from "./character";



/**
 * What has a player ride along.
 */
export interface TMount {
  /** Whether they're inside it, such as at the wheel of a car, where no one sees them */
  readonly inside: boolean;
  /** The map object of the big prop it is, such as a car, or `null` for none, such as a boat */
  readonly prop: TNullable<number>;
  /** The ground it has them over, where whoever is after them gets at it, or `null` with none, such as out at sea */
  readonly ground: TNullable<TVec>;
  /** How deep they're drawn on it, or `null` for as deep as where they stand */
  readonly depth: TNullable<number>;
  /** Takes what would hurt them instead of them, if it can be hurt */
  readonly takes: TNullable<(harm: number) => void>;
  /** Finds where it comes nearest to a point, or `null` with no more to it than where they are */
  readonly edge: TNullable<(point: TVec) => TVec>;
}

/**
 * Seconds the player flashes after being hit.
 */
const HURT_FLASH = 0.15;

/**
 * What the game hears from the player.
 */
export interface TPlayerListeners {
  /**
   * The player was hurt: by how hard the blow was, for sound and screen shake, and by the health
   * it took, which is less when it was more than was left.
   */
  readonly hurt: (amount: number, lost: number) => void;
  /** A killing blow was spared by a second wind */
  readonly spared: () => void;
  /** Whether another device runs the game, and only its word hurts them, heals them or throws them about */
  readonly told: () => boolean;
}

/**
 * The character the player controls. Its logic is driven by the game scene through
 * {@link step}, not by the engine's physics.
 */
export class Player extends Character {
  readonly #skin: SurvivorSkin;
  readonly #on: TPlayerListeners;
  #health: THealth = createHealth(SETTINGS.player.health);
  #flash = 0;
  /** The dash under way, and the dashes ready */
  #dash: TDash = READY;
  /** The most dashes ready at once: one, or more with a perk */
  #dashes = 1;
  #swing = 0;
  /** Seconds left reeling from a hard hit */
  #reel = 0;
  /** Seconds left slowed by a rival's cold, and by what stuns, in a match */
  #chilled = 0;
  #stunned = 0;
  /** A shove under way, such as from a charge, fading fast */
  readonly #push: TPush = { x: 0, y: 0 };
  #gear: Omit<TGear, "swinging" | "carrying"> = { gun: "pistol", level: 0, evolved: false, melee: "knife", sawing: false };
  /** Multiplies walking speed, such as with a perk */
  #speedFactor = 1;
  /** Multiplies the most health and the walking speed for the survivor played, which perks build on */
  #hardiness = 1;
  #pace = 1;
  /** Multiplies walking speed for now, such as while firing a heavy gun */
  burden = 1;
  /** The share of their pace they keep on what they stand in, such as glue */
  grip = 1;
  /** Whether burning ground never hurts them, as for one survivor */
  #fireproof = false;
  /** Multiplies walking speed for a while, such as from the survivor's ability */
  haste = 1;
  /** Whether something is held overhead, which slows the player and raises their arms */
  #carrying = false;
  /** What has the player ride along, out of the horde's reach, or `null` on foot */
  #mount: TNullable<TMount> = null;
  /** Whether the next killing blow is spared, once, such as with a perk */
  secondWind = false;
  /** What a spared killing blow leaves: the share of health, and the seconds nothing can touch the player */
  spare: { readonly keep: number; readonly guard: number } = perkEffect("secondWind", 1);
  /** Seconds left that nothing can touch the player, after a second wind */
  #guard = 0;
  /** Whose body it is, which tells it apart from the others' over a network */
  seat = 0;
  /** Whether a rival set them on fire, for flames */
  burning = false;

  /**
   * Creates the player.
   *
   * @param skin How the player is drawn; the player keeps its gear on it
   * @param on What the game hears from the player
   */
  constructor(skin: SurvivorSkin, on: TPlayerListeners) {
    super(skin);
    this.#skin = skin;
    this.#on = on;
  }

  /**
   * Where the gun in hand's barrel ends, the way the player faces.
   *
   * @param gun The gun
   * @returns The barrel's tip, in the world
   */
  muzzle(gun: TGunId): TVec {
    const offset = this.#skin.muzzle(gun, this.facing);

    return { x: this.pos.x + offset.x, y: this.pos.y + offset.y };
  }

  /**
   * Where the top of the player's hands is when raised to carry something.
   *
   * @returns The point, in the world
   */
  get hands(): TVec {
    const offset = this.#skin.hands(this.facing);

    return { x: this.pos.x + offset.x, y: this.pos.y + offset.y };
  }

  /**
   * Whether a melee swing is still playing.
   *
   * @returns Whether the player is swinging
   */
  get swinging(): boolean {
    return this.#swing > 0;
  }

  /**
   * Shows what the player has in hand.
   *
   * @param gear The gun, its level and the melee weapon; whether it's swinging comes from the player
   */
  equip(gear: Omit<TGear, "swinging" | "carrying">): void {
    this.#gear = gear;
    this.#showGear();
  }

  /**
   * Starts a melee swing with the melee weapon in hand.
   *
   * @param melee The melee weapon
   */
  swing(melee: TGear["melee"]): void {
    this.#swing = this.#skin.swingSeconds(melee);
    this.#showGear();
  }

  /**
   * Hands the skin the gear to show, swinging or not.
   */
  #showGear(): void {
    this.#skin.setGear({ ...this.#gear, swinging: this.swinging, carrying: this.#carrying });
  }

  /**
   * Plays the run as a survivor: their health and pace are the player's own, which perks then
   * build on, and they look the part.
   *
   * @param survivor The survivor's health and speed
   * @param survivor.health Multiplies the base health
   * @param survivor.speed Multiplies the base walking speed
   * @param survivor.fireproof Whether fire doesn't hurt them
   * @param body Their body sheet, which the weapon layers sit over
   */
  become(survivor: { readonly health: number; readonly speed: number; readonly fireproof?: boolean }, body: SheetFrames): void {
    this.#fireproof = survivor.fireproof === true;
    this.#hardiness = survivor.health;
    this.#pace = survivor.speed;
    this.#speedFactor = survivor.speed;
    this.#health = { ...this.#health, max: SETTINGS.player.health * survivor.health, current: SETTINGS.player.health * survivor.health };
    this.wear(body);
  }

  /**
   * Has the player look like a survivor.
   *
   * @param body Their body sheet, which the weapon layers sit over
   */
  wear(body: SheetFrames): void {
    this.#skin.wear(body);
    this.#skin.attach(this);
  }

  /**
   * Lets the player dash more times in a row, every dash ready at once.
   *
   * @param most The most dashes ready at once
   */
  footwork(most: number): void {
    this.#dashes = most;
    this.#dash = { ...this.#dash, charges: most, refill: 0 };
  }

  /**
   * Raises the player's most health, and heals them to it.
   *
   * @param factor Multiplies the survivor's health
   */
  toughen(factor: number): void {
    const max = SETTINGS.player.health * this.#hardiness * factor;

    this.#health = { ...this.#health, max, current: max };
  }

  /**
   * Lets the player's health come back on its own, such as with a perk.
   *
   * @param regen How it comes back
   */
  regenerate(regen: TRegen): void {
    this.#health = { ...this.#health, regen };
  }

  /**
   * Speeds the player up.
   *
   * @param factor Multiplies the survivor's walking speed
   */
  quicken(factor: number): void {
    this.#speedFactor = this.#pace * factor;
  }

  /**
   * Raises the player's arms to carry something overhead, slowing them, or lowers them again.
   *
   * @param carrying Whether they carry something
   */
  carry(carrying: boolean): void {
    if (carrying !== this.#carrying) {
      this.#carrying = carrying;
      this.#showGear();
    }
  }

  /**
   * The player's current health.
   *
   * @returns The health
   */
  get health(): THealth {
    return this.#health;
  }

  /**
   * How much of their health is left.
   *
   * @returns The share, from 0 to 1
   */
  get healthShare(): number {
    return this.#health.current / this.#health.max;
  }

  /**
   * Sets the player's health outright, as dev mode does. None left, and they die.
   *
   * @param health The health
   */
  set health(health: THealth) {
    this.#health = health;
  }

  /**
   * Whether the player is short of health, so healing is worth picking up.
   *
   * @returns Whether they are
   */
  get hurting(): boolean {
    return this.#health.current < this.#health.max;
  }

  /**
   * Whether the player has died.
   *
   * @returns Whether health is gone
   */
  get dead(): boolean {
    return isDead(this.#health);
  }

  /**
   * Puts the player back at a tile with full health.
   *
   * @param grid The map grid
   * @param tile The spawn tile
   */
  reset(grid: TGrid, tile: TTile): void {
    const position = tileCenter(grid, tile);

    this.pos.setTo(position.x, position.y);
    this.#health = createHealth(SETTINGS.player.health);
    this.#speedFactor = 1;
    this.haste = 1;
    this.grip = 1;
    this.#carrying = false;
    this.dismount();
    this.#flash = 0;
    this.#swing = 0;
    this.#reel = 0;
    this.#chilled = 0;
    this.#stunned = 0;
    this.burning = false;
    this.secondWind = false;
    this.spare = perkEffect("secondWind", 1);
    this.#guard = 0;
    this.#halt();
    this.#dash = READY;
    this.#dashes = 1;
    this.#showGear();
    this.facing = { x: 0, y: 1 };
    this.pose = "idle";
    this.graphics.opacity = 1;
  }

  /**
   * Moves the player and updates its facing and health for one frame.
   *
   * @param grid The map grid, which blocks movement
   * @param move The movement input, at most length 1
   * @param aim The aim direction, or zero to face the way the player moves
   * @param seconds The frame time
   * @param blockers Other ground that blocks, such as the bases of stands
   */
  step(grid: TGrid, move: TVec, aim: TVec, seconds: number, blockers: readonly TBox[] = []): void {
    this.dismount();

    if (this.dead) {
      this.pose = "death";
      this.graphics.opacity = 1;

      return;
    }

    // A dash carries the player its own way, faster than walking, whatever the stick says.
    const dashing = this.#dash.left > 0;
    const going = dashing ? scale(this.#dash.direction, SETTINGS.dash.speed) : move;
    const { noclip, speed } = DEV.options;
    const walked = add(this.pos, scale(going, SETTINGS.player.speed * speed * this.#speedFactor * this.haste * this.burden * this.grip * this.#nimbleness * (this.#carrying ? SETTINGS.carry.slow : 1) * seconds));
    const next = add(walked, stepPush(this.#push, seconds, SETTINGS.knockback.fade));
    const resolved = noclip ? next : slideCircle(grid, this.pos, next, SETTINGS.player.radius, blockers);

    this.pos.setTo(resolved.x, resolved.y);
    this.#stand(going, aim.x === 0 && aim.y === 0 ? move : aim, seconds);
  }

  /**
   * Whether the player stands where they are, doing nothing.
   *
   * @returns Whether they do
   */
  get idles(): boolean {
    return this.pose === "idle";
  }

  /**
   * Whether something carries the player along, such as a boat, where nothing reaches them.
   *
   * @returns Whether it does
   */
  get riding(): boolean {
    return this.#mount !== null;
  }

  /**
   * The big prop the player rides, such as a car, whose own shots fly past it.
   *
   * @returns Its map object, or `null` for none
   */
  get rides(): TNullable<number> {
    return this.#mount?.prop ?? null;
  }

  /**
   * Where on the ground whoever is after them gets at them: where they stand, or what they ride.
   *
   * @returns Where, or `null` while there's no getting at them, such as out at sea
   */
  get footing(): TNullable<TVec> {
    return this.#mount ? this.#mount.ground : this.pos;
  }

  /**
   * Finds where something off to a side reaches them first: where they stand, or the side of what they ride.
   *
   * @param point Where it is
   * @returns The spot
   */
  nearest(point: TVec): TVec {
    return this.#mount?.edge?.(point) ?? this.pos;
  }

  /**
   * Has something carry the player along for a frame, such as a boat or a car: nothing blocks them there, and
   * nothing hurts them.
   *
   * @param at Where it has them
   * @param mount What it is to them
   */
  ride(at: TVec, mount: TMount): void {
    this.#mount = mount;
    this.mounted = mount.depth;
    this.#halt();
    this.pos.setTo(at.x, at.y);

    if (mount.inside) {
      this.graphics.opacity = 0;
    }
  }

  /**
   * Has the player stay where they are for a frame instead of walking, as something carries them along.
   *
   * @param aim The aim direction, or zero to go on facing the way they do
   * @param seconds The frame time
   */
  sit(aim: TVec, seconds: number): void {
    this.#stand(ZERO, aim, seconds);
  }

  /**
   * Gets off what carried them along, thrown on the way it had them going.
   *
   * @param at Where they get to
   * @param going How fast it had them going, in the world
   */
  alight(at: TVec, going: TVec): void {
    const speed = length(going);

    this.dismount();
    this.pos.setTo(at.x, at.y);

    if (speed > 0) {
      this.#throw(scale(going, 1 / speed), speed);
    }
  }

  /**
   * Has nothing carry them along anymore.
   */
  dismount(): void {
    this.#mount = null;
    this.mounted = null;
  }

  /**
   * Whether they're inside what they ride, where no one sees them.
   *
   * @returns Whether they are
   */
  get inside(): boolean {
    return this.#mount?.inside === true;
  }

  /**
   * Turns the player the way they face, and moves their pose, health, dash and timers on for one frame.
   *
   * @param going The way they go, or zero while they stand
   * @param toward The way to face, or zero to go on facing the way they do
   * @param seconds The frame time
   */
  #stand(going: TVec, toward: TVec, seconds: number): void {
    this.#dash = stepDash(this.#dash, seconds, SETTINGS.dash, this.#dashes);
    this.#reel = Math.max(0, this.#reel - seconds);
    this.#chilled = Math.max(0, this.#chilled - seconds);
    this.#stunned = Math.max(0, this.#stunned - seconds);
    this.pose = this.#reel > 0 ? "hit" : going.x === 0 && going.y === 0 ? "idle" : "move";
    // Facing holds still mid-swing, so turning doesn't restart the swing in a new direction.
    if (!this.swinging) {
      this.face(toward);
    }

    this.#health = tick(this.#health, seconds);
    this.#flash = Math.max(0, this.#flash - seconds);
    this.#guard = Math.max(0, this.#guard - seconds);
    this.#swing = Math.max(0, this.#swing - seconds);
    this.#skin.settle(seconds);
    this.#showGear();
    // Half there while nothing can touch them, so the dodge reads.
    this.graphics.opacity = this.inside ? 0 : this.#flash > 0 ? 0.4 : this.untouchable ? 0.55 : 1;
  }

  /**
   * Starts a dash, if the last one has cooled down.
   *
   * @param direction The way to dash
   * @returns Whether it started
   */
  dash(direction: TVec): boolean {
    const before = this.#dash;

    this.#dash = startDash(this.#dash, direction, SETTINGS.dash);

    return this.#dash !== before;
  }

  /**
   * Keeps anything from touching the player for a while, such as from their ability.
   *
   * @param seconds How long
   */
  shield(seconds: number): void {
    this.#guard = Math.max(this.#guard, seconds);
  }

  /**
   * Lets what keeps the player from harm run out sooner, such as once they're done with what it was for.
   *
   * @param seconds How long it may still last
   */
  unshield(seconds: number): void {
    this.#guard = Math.min(this.#guard, seconds);
  }

  /**
   * How long something still keeps the player from harm.
   *
   * @returns The seconds left
   */
  get shielded(): number {
    return this.#guard;
  }

  /**
   * Whether the player is out of harm's way: early in a dash, just after a second wind, or shielded.
   *
   * @returns Whether nothing can hurt them
   */
  get untouchable(): boolean {
    return this.#guard > 0 || untouchable(this.#dash, SETTINGS.dash);
  }

  /**
   * The dash under way, for its look and what it leaves behind: how much of it is left and the way it
   * goes. One cut short, by dying or by getting aboard something, carries them no further.
   *
   * @returns From 1, just started, to 0 when not dashing, and the way
   */
  get dashing(): { readonly left: number; readonly direction: TVec } {
    return { left: this.dead || this.riding ? 0 : dashLeft(this.#dash, SETTINGS.dash), direction: this.#dash.direction };
  }

  /**
   * How ready each dash is, for the HUD.
   *
   * @returns Each dash's readiness, from 0, just spent, to 1, ready
   */
  get dashReadiness(): number[] {
    return dashReadiness(this.#dash, SETTINGS.dash, this.#dashes);
  }

  /**
   * Kicks the gun back in their hands as it fires, and a heavy one shoves them back a step with it.
   *
   * @param angle The way it fired, in radians
   * @param back How far back the gun jumps, in world units
   * @param shove How hard it shoves them, in world units per second
   */
  recoil(angle: number, back: number, shove: number): void {
    this.#skin.kick(angle, back);

    if (shove > 0) {
      this.#throw({ x: -Math.cos(angle), y: -Math.sin(angle) }, shove);
    }
  }

  /**
   * Throws the player back, such as when a charge lands, unless a dash has them out of harm's way, or something
   * carries them along.
   *
   * @param direction The way they're thrown, a unit vector
   * @param speed How hard, in world units per second
   */
  shove(direction: TVec, speed: number): void {
    if (!this.untouchable && !this.riding && !this.#on.told()) {
      this.#throw(direction, speed);
    }
  }

  /**
   * Has nothing throw them any farther.
   */
  #halt(): void {
    this.#push.x = 0;
    this.#push.y = 0;
  }

  /**
   * Adds to how they're being thrown, which a weaker push never holds back.
   *
   * @param direction The way they're thrown, a unit vector
   * @param speed How hard, in world units per second
   */
  #throw(direction: TVec, speed: number): void {
    addPush(this.#push, direction, speed, Math.max(speed, Math.hypot(this.#push.x, this.#push.y)));
  }

  /**
   * What their next step depends on, exactly, for the device they play on to put its own right by.
   *
   * @returns It
   */
  get core(): TPlayerCore {
    const { current: health, sinceDamage } = this.#health;

    return { at: { x: this.pos.x, y: this.pos.y }, health, sinceDamage };
  }

  /**
   * Puts them right by the word of whoever runs the game, but for where they are.
   *
   * @param core How they are there
   */
  settle(core: TPlayerCore): void {
    const { health, sinceDamage } = core;

    this.#health = { ...this.#health, current: Math.min(this.#health.max, health), sinceDamage };
  }

  /**
   * The share of their pace a rival's cold and stuns leave them: whichever slows them more.
   *
   * @returns The share: 1 with neither
   */
  get #nimbleness(): number {
    return this.#stunned > 0 ? RIVAL_HARM.stun.pace : this.#chilled > 0 ? RIVAL_HARM.chill.pace : 1;
  }

  /**
   * Slows the player for a while, as a rival's cold does.
   *
   * @param seconds How long
   */
  chill(seconds: number): void {
    if (!this.untouchable && !this.#on.told()) {
      this.#chilled = Math.max(this.#chilled, seconds);
    }
  }

  /**
   * Leaves the player reeling and barely able to walk, as a rival's shock does.
   *
   * @param seconds How long
   */
  stun(seconds: number): void {
    if (!this.untouchable && !this.#on.told()) {
      this.#stunned = Math.max(this.#stunned, seconds);
      this.#reel = Math.max(this.#reel, seconds);
    }
  }

  /**
   * What wears off or comes back by itself: the dashes they have ready, and the seconds left of what
   * guards them, of their reeling, and of what slows them.
   *
   * @returns All five
   */
  get stamina(): readonly [dashes: number, guard: number, reel: number, chilled: number, stunned: number] {
    return [dashWorth(this.#dash, SETTINGS.dash, this.#dashes), this.#guard, this.#reel, this.#chilled, this.#stunned];
  }

  /**
   * Changes what wears off or comes back by itself.
   */
  set stamina([dashes, guard, reel, chilled, stunned]: readonly [dashes: number, guard: number, reel: number, chilled: number, stunned: number]) {
    this.#dash = withDashes(this.#dash, dashes, SETTINGS.dash, this.#dashes);
    this.#guard = Math.max(0, guard);
    this.#reel = Math.max(0, reel);
    this.#chilled = Math.max(0, chilled);
    this.#stunned = Math.max(0, stunned);
  }

  /**
   * Shows them as whoever runs the game last told of them: someone who plays on another device.
   *
   * @param look What they look like
   * @param seconds The frame time
   */
  mimic(look: TPlayerLook, seconds: number): void {
    const { at, facing, pose, health, gun, level, evolved, melee, sawing, carrying, guarded, burning } = look;

    this.pos.setTo(at.x, at.y);
    this.burning = burning;
    // Shots pass by them for as long as nothing can touch them.
    this.#guard = guarded ? 1 : 0;
    this.pose = pose;
    this.#health = { ...this.#health, current: this.#health.max * health };
    this.#flash = Math.max(0, this.#flash - seconds);
    this.#swing = Math.max(0, this.#swing - seconds);
    this.#gear = { gun, level, evolved, melee, sawing };
    this.#carrying = carrying;

    if (!this.swinging) {
      this.face(wayOf(facing));
    }

    this.#skin.settle(seconds);
    this.#showGear();
    this.graphics.opacity = this.dead ? 1 : this.inside ? 0 : this.#flash > 0 ? 0.4 : guarded ? 0.55 : 1;
  }

  /**
   * What they look like to those they're told of, but for what only the run knows.
   *
   * @returns It
   */
  override get seen(): Pick<TPlayerLook, "at" | "facing" | "pose" | "health" | "gun" | "level" | "evolved" | "melee" | "sawing" | "carrying" | "guarded" | "burning"> {
    const { gun, level, evolved, melee, sawing } = this.#gear;

    return {
      ...super.seen,
      health: this.healthShare,
      gun,
      level,
      evolved,
      melee,
      sawing,
      carrying: this.#carrying,
      guarded: this.untouchable,
      burning: this.burning,
    };
  }

  /**
   * Shows that something hurt them, as word came that it did.
   */
  wince(): void {
    this.#flash = HURT_FLASH;
  }

  /**
   * Hurts the player, or what they ride if something carries them along, unless they're invincible in dev mode.
   *
   * @param amount The damage
   * @param fire Whether it's fire that hurts them, which some shrug off
   */
  hurt(amount: number, fire = false): void {
    if (this.#on.told()) {
      return;
    }

    if (this.#mount) {
      this.#mount.takes?.(amount);

      return;
    }

    // In dev mode, or early in a dash, nothing may touch the player: no wound, flinch, flash or shake.
    if (DEV.options.invincible || this.untouchable || (fire && this.#fireproof)) {
      return;
    }

    // A second wind spares a killing blow once, leaving the player up and untouchable a moment.
    if (this.secondWind && isFatal(this.#health, amount)) {
      const { keep, guard } = this.spare;

      this.secondWind = false;
      this.#health = spare(this.#health, keep);
      this.#guard = guard;
      this.#flash = HURT_FLASH;
      this.#on.spared();

      return;
    }

    const before = this.#health.current;

    this.#health = damage(this.#health, amount);
    this.#flash = HURT_FLASH;

    if (amount >= SETTINGS.player.reelDamage && !this.swinging) {
      this.#reel = SETTINGS.player.reelSeconds;
    }

    this.#on.hurt(amount, before - this.#health.current);
  }

  /**
   * Gets the player back up after dying: with a share of their most health, and out of harm's way for a while.
   *
   * @param share The share of their most health
   * @param guard The seconds nothing can touch them
   */
  revive(share: number, guard: number): void {
    this.#health = spare(this.#health, share);
    this.#guard = guard;
    this.#flash = HURT_FLASH;
    this.#reel = 0;
    this.#chilled = 0;
    this.#stunned = 0;
    this.burning = false;
    this.#halt();
    this.pose = "idle";
  }

  /**
   * Heals the player, such as for a kill with a perk, never past their most health.
   *
   * @param amount The health to give back
   * @returns The health it gave back
   */
  heal(amount: number): number {
    const before = this.#health.current;

    if (this.#on.told()) {
      return 0;
    }

    this.#health = heal(this.#health, amount);

    return this.#health.current - before;
  }
}
