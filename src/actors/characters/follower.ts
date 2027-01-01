import type { TCharacterSkin, TPose } from "../../art/skin";
import type { THealth } from "../../core/health";
import type { TPush } from "../../core/knockback";
import type { TVec } from "../../core/vec";
import type { TPetLook } from "../../systems/looks";

import { createHealth, damage, isDead, tick } from "../../core/health";
import { addThrow, haltPush, stepPush } from "../../core/knockback";
import { distance, wayOf } from "../../core/vec";
import { DEV } from "../../dev";
import { SETTINGS } from "../../settings";
import { Character, HURT_FLASH } from "./character";



/**
 * Seconds a follower takes to fade in where it turns up, lies where it fell, and fades away after.
 */
const FADE_IN = 0.35;
const LIES = 5;
const FADE_OUT = 0.8;

/**
 * Seconds it winces after a blow, seconds between its yelps as something keeps at it, and how much of its shape a blow
 * squashes.
 */
const WINCE = 0.28;
const YELPS_EVERY = 0.45;
const SQUASH = 0.22;

/**
 * What a follower tells whoever looks after it.
 */
export interface TFollowerListeners {
  /** Something hurt it, or keeps at it */
  readonly hurt: (body: Follower) => void;
  /** It's had too much, and fell */
  readonly fell: (body: Follower) => void;
  /** Whether whoever runs the game tells how it fares, which is then not for this device to say */
  readonly told: () => boolean;
}

/**
 * An animal that comes along with the player. Its behavior lives in the companion system; the actor
 * only holds its state and draws it.
 */
export class Follower extends Character {
  /** How far around where it stands its body reaches, in world units */
  readonly girth: number;
  /** How much it takes till it falls */
  health: THealth;
  /** Whether it's out of sight in what carries it, such as a car */
  inside = false;
  readonly #on: TFollowerListeners;
  /** How a blast or a charge throws it, fading */
  readonly #push: TPush = { x: 0, y: 0 };
  /** How much of it shows, from 0 to 1, but for a flash */
  #shown = 0;
  /** Seconds of its bite, its flash and its wince left to play */
  #biting = 0;
  #flash = 0;
  #wincing = 0;
  /** The share it had left as it was last told to be hurt, or better since, for one that's told how it fares */
  #felt = 1;
  /** Seconds since it last yelped, and since it fell */
  #sinceYelp = YELPS_EVERY;
  #lain = 0;

  /**
   * Creates a follower.
   *
   * @param skin How it's drawn
   * @param girth How far around where it stands its body reaches, in world units
   * @param health How much it takes till it falls
   * @param on What to call as things happen to it
   */
  constructor(skin: TCharacterSkin, girth: number, health: THealth, on: TFollowerListeners) {
    super(skin);
    this.girth = girth;
    this.health = health;
    this.#on = on;
  }

  /**
   * How much it has left.
   *
   * @returns The share of all it takes, from 0 to 1
   */
  get share(): number {
    return this.health.current / this.health.max;
  }

  /**
   * Whether it fell.
   *
   * @returns Whether it did
   */
  get fallen(): boolean {
    return isDead(this.health);
  }

  /**
   * Whether it's gone from where it fell.
   *
   * @returns Whether it is
   */
  get gone(): boolean {
    return this.fallen && this.#lain >= LIES + FADE_OUT;
  }

  /**
   * Puts it somewhere, fading in.
   *
   * @param at Where
   */
  appear(at: TVec): void {
    this.pos.setTo(at.x, at.y);
    this.#shown = 0;
    this.#biting = 0;
    this.inside = false;
    haltPush(this.#push);
    this.#show();
  }

  /**
   * Has it be up and well again, as new.
   */
  recover(): void {
    this.health = createHealth(this.health.max, this.health.regen);
    this.#shown = 0;
    this.#lain = 0;
    this.#flash = 0;
    this.#wincing = 0;
    this.pose = "idle";
  }

  /**
   * Sets how much it takes till it falls, keeping the share it has left.
   *
   * @param max How much
   */
  toughen(max: number): void {
    if (max !== this.health.max) {
      this.health = { ...this.health, max, current: this.share * max };
    }
  }

  /**
   * Turns it to what it bites, and plays the bite.
   *
   * @param at What it bites
   * @param seconds How long the bite plays
   */
  bite(at: TVec, seconds: number): void {
    this.face({ x: at.x - this.pos.x, y: at.y - this.pos.y });
    this.#biting = seconds;
  }

  /**
   * Hurts it, unless nothing may touch whoever it's with in dev mode. It falls once it's had too much.
   *
   * @param amount The damage
   */
  hurt(amount: number): void {
    if (amount <= 0 || this.fallen || DEV.options.invincible || this.#on.told()) {
      return;
    }

    this.health = damage(this.health, amount);

    if (this.fallen) {
      this.#fall();

      return;
    }

    if (this.#startle()) {
      this.#wincing = WINCE;
      this.squash(SQUASH);
      this.#on.hurt(this);
    }
  }

  /**
   * Throws it some way, such as by a blast.
   *
   * @param direction The way, a unit vector
   * @param speed How hard, in world units per second
   */
  shove(direction: TVec, speed: number): void {
    if (!this.fallen && !this.#on.told()) {
      addThrow(this.#push, direction, speed);
    }
  }

  /**
   * Works out how far it's being thrown this frame, which dies down.
   *
   * @param seconds The frame time
   * @returns How far
   */
  thrown(seconds: number): TVec {
    return stepPush(this.#push, seconds, SETTINGS.knockback.fade);
  }

  /**
   * Shows it as whoever runs the game last told of it.
   *
   * @param look What it looks like
   * @param seconds The frame time
   */
  mimic(look: TPetLook, seconds: number): void {
    const { at, facing, pose, inside } = look;

    this.told(look.health);
    this.inside = inside;
    this.face(wayOf(facing));
    this.pos.setTo(at.x, at.y);

    if (this.fallen) {
      this.lie(seconds);

      return;
    }

    this.#age(seconds);
    this.pose = pose;
    this.#show();
  }

  /**
   * Has how much it has left be as whoever runs the game last told, showing what that did to it.
   *
   * @param left The share of its health it has left
   */
  told(left: number): void {
    const { fallen } = this;

    this.health = { ...this.health, current: left * this.health.max };
    this.#felt = Math.max(this.#felt, left);

    if (this.fallen && !fallen) {
      this.#fall();
    }
    else if (!this.fallen && fallen) {
      this.recover();
    }
    // What's told is a little coarser than what it is, and fire takes only a little at a time.
    else if (this.#felt - left > 0.01 && this.#startle()) {
      this.#felt = left;
      this.#on.hurt(this);
    }
  }

  /**
   * Moves it for one frame.
   *
   * @param to Where it goes
   * @param pose How it moves
   * @param seconds The frame time
   */
  step(to: TVec, pose: TPose, seconds: number): void {
    this.#age(seconds);
    this.health = tick(this.health, seconds);
    this.pose = this.#biting > 0 ? "attack" : this.#wincing > 0 ? "hit" : pose;

    // It keeps facing what it bites, and a nudge along a wall doesn't turn it.
    if (this.#biting === 0 && this.#wincing === 0 && distance(this.pos, to) > 0.2) {
      this.face({ x: to.x - this.pos.x, y: to.y - this.pos.y });
    }

    this.pos.setTo(to.x, to.y);
    this.#show();
  }

  /**
   * Has it lie where it fell for one frame, till it's faded away.
   *
   * @param seconds The frame time
   */
  lie(seconds: number): void {
    this.#age(seconds);
    this.pose = "death";
    this.#lain += seconds;
    this.#shown = 1 - Math.max(0, Math.min(1, (this.#lain - LIES) / FADE_OUT));
    this.#show();
  }

  /**
   * Has it be gone from where it fell at once, or from anywhere, for want of word of it.
   */
  vanish(): void {
    this.health = { ...this.health, current: 0 };
    this.#lain = LIES + FADE_OUT;
    this.#show();
  }

  /**
   * Has it flash, unless it did a moment ago: fire keeps at it every frame, which it takes a blow at a time as far as
   * anyone sees and hears.
   *
   * @returns Whether it does
   */
  #startle(): boolean {
    if (this.#sinceYelp < YELPS_EVERY) {
      return false;
    }

    this.#sinceYelp = 0;
    this.#flash = HURT_FLASH.seconds;

    return true;
  }

  /**
   * It's had too much.
   */
  #fall(): void {
    this.#lain = 0;
    this.#shown = 1;
    this.inside = false;
    this.#flash = HURT_FLASH.seconds;
    this.#biting = 0;
    this.pose = "death";
    this.#on.fell(this);
  }

  /**
   * Fades it in, and lets what plays on it run out.
   *
   * @param seconds The frame time
   */
  #age(seconds: number): void {
    this.#biting = Math.max(0, this.#biting - seconds);
    this.#flash = Math.max(0, this.#flash - seconds);
    this.#wincing = Math.max(0, this.#wincing - seconds);
    this.#sinceYelp += seconds;
    this.#shown = Math.min(1, this.#shown + seconds / FADE_IN);
  }

  /**
   * Shows as much of it as there is to.
   */
  #show(): void {
    this.graphics.isVisible = !this.gone && !this.inside;
    this.graphics.opacity = this.#shown * (this.#flash > 0 ? HURT_FLASH.shown : 1);
  }
}
