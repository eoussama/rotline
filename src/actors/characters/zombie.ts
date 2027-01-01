import type { TNullable } from "@eoussama/core";
import type { Engine, Material } from "excalibur";
import type { TCharacterSkin } from "../../art/skin";
import type { TEliteKind } from "../../content/elites";
import type { TZombieKind } from "../../content/zombies";
import type { TBurn } from "../../core/burn";
import type { TPush } from "../../core/knockback";
import type { TPowerState } from "../../core/powers";
import type { TVec } from "../../core/vec";
import type { TDevice } from "../../systems/defenses";
import type { TBodyLook } from "../../systems/looks";

import { FrameAnimation } from "../../art/frame-animation";
import { isBoss, ZOMBIES } from "../../content/zombies";
import { UNBURNT } from "../../core/burn";
import { riseOf } from "../../core/digging";
import { createPowers } from "../../core/powers";
import { bendToward } from "../../core/shot";
import { SLANT } from "../../core/slant";
import { wayOf } from "../../core/vec";
import { SETTINGS } from "../../settings";
import { Character } from "./character";



/**
 * How many zombies are told apart before their numbers start over: as many as two bytes hold.
 */
const IDS = 0xFFFF;

/**
 * How far past the numbers another device gave the next ones start. More of them than are ever about at once may
 * have been out of sight.
 */
const TAGS_APART = 1000;

/**
 * How far down the near edge of the hole it climbs out of the ground hides it, as a share of the way there from its
 * middle.
 */
const BRINK = 0.92;

/**
 * What a zombie glows with.
 */
export type TZombieGlow = "elite" | "rage" | "chill";

/**
 * A zombie of one kind. Its behavior lives in the horde system; the actor only holds its state
 * and draws it.
 */
export class Zombie extends Character {
  /** The number the last zombie to appear went by */
  static #last = 0;

  /**
   * Has the next zombies to appear go by numbers well past those another device gave, so no two go by the same,
   * not even one that was never heard of here.
   *
   * @param tags The numbers it gave to those about
   */
  static after(tags: readonly number[]): void {
    Zombie.#last = Math.max(0, ...tags) + TAGS_APART;
  }

  /** What it's told apart by from every other about, also on the devices of those who play along */
  tag = 0;
  readonly kind: TZombieKind;
  health = 0;
  /** Its health when it appeared, for health bars */
  maxHealth = 0;
  speed: number = SETTINGS.zombie.speed;
  attackCooldown = 0;
  /** Seconds into its blow at what's in its way: a board on a window, or a prop */
  striking = 0;
  /** Seconds it has got nowhere, held up by something in its way; below zero for as long as it knows no way round */
  stalled = 0;
  /** Where it last got anywhere, which it must leave behind to count as moving */
  readonly foothold: { x: number; y: number } = { x: 0, y: 0 };
  /** The way it's taking round what held it up: where it turns next, and on to where it ends */
  detour: TVec[] = [];
  /** The machines, walls and animals its charge has already run into */
  readonly trampled = new Set<unknown>();
  /** How it's burning, if at all, and the seat of whoever set it alight last, whose kill it is if that fells it */
  burn: TBurn = UNBURNT;
  burner = 0;
  /** The seat of the player it's after */
  prey = 0;
  /** The burn damage gathered since its last tick, and the seconds since that tick */
  scorch = 0;
  sinceScorch = 0;
  /** Its charge and slam, for the kinds that have them */
  powers: TPowerState = createPowers(0);
  /** How fast a hit is shoving it, fading */
  readonly push: TPush = { x: 0, y: 0 };
  /** Seconds left reeling from a hit */
  flinch = 0;
  /** The share of its pace it keeps on what it stands in, such as glue */
  grip = 1;
  /** Seconds left chilled, and the share of its speed it keeps meanwhile */
  chill = 0;
  slow = 1;
  /** How many times as hard every hit lands on it while it's chilled */
  brittle = 1;
  /** Seconds left standing stunned, doing nothing */
  stun = 0;
  /** Whether it was called up from the ground: worth little, and carrying nothing */
  raised = false;
  /** The points killing it paid, for what pays more on top */
  paid = 0;
  /** Where its leap started and where it lands, while it's in the air */
  leap: TNullable<{ readonly from: TVec; readonly to: TVec }> = null;
  /** How far it can still turn this frame, in radians, for a kind too heavy to turn at once */
  swivel = Infinity;
  /** What it glows with, which picks its outline: its elite's color, a frenzy or a chill */
  glow: TNullable<TZombieGlow> = null;
  /** Seconds left in a frenzy, such as from a screamer's scream */
  rage = 0;
  /** The boombox it heard and has a clear way to, and the seconds it still heads for it */
  lure: TNullable<{ readonly device: TDevice; left: number }> = null;
  /** What bit it, how far off that may get before it lets it be, and the seconds it's still after it */
  grudge: TNullable<{ readonly pet: object; readonly reach: number; left: number }> = null;
  /** What makes it an elite, if it is one */
  elite: TNullable<TEliteKind> = null;
  /** Its own material, such as an elite's glowing outline, which a hit's flash gives way to and back */
  look: TNullable<Material> = null;
  /** Seconds left flashing white from a hit */
  blink = 0;
  /** How far into its next stride it is, for footsteps */
  stride = 0;
  /** Seconds it has been out of the player's sight */
  unseen = 0;
  /** How far along it is with digging itself out of the ground, from 0 to 1, when it's out */
  #dug = 1;
  /** How much of it the player's light shows, from 0 to 1: all of it but in the dark */
  #lit = 1;

  /**
   * Creates a zombie.
   *
   * @param kind What kind of zombie it is
   * @param skin How it is drawn
   */
  constructor(kind: TZombieKind, skin: TCharacterSkin) {
    super(skin);
    this.kind = kind;
  }

  /**
   * Readies the zombie to walk in from a position, as new or reused from the pool.
   *
   * @param position Where it appears
   * @param speed Its walking speed
   * @param health Its health, in pistol hits
   */
  revive(position: TVec, speed: number, health: number): void {
    Zombie.#last = (Zombie.#last % IDS) + 1;
    this.tag = Zombie.#last;
    this.pos.setTo(position.x, position.y);
    this.health = health;
    this.maxHealth = health;
    this.speed = speed;
    this.attackCooldown = SETTINGS.zombie.windUp;
    this.striking = 0;
    this.stalled = 0;
    this.detour = [];
    this.trampled.clear();
    this.burn = UNBURNT;
    this.burner = 0;
    this.prey = 0;
    this.scorch = 0;
    this.sinceScorch = 0;
    this.powers = createPowers(SETTINGS.powers.firstCooldown);
    this.push.x = 0;
    this.push.y = 0;
    this.flinch = 0;
    this.chill = 0;
    this.grip = 1;
    this.slow = 1;
    this.brittle = 1;
    this.stun = 0;
    this.raised = false;
    this.paid = 0;
    this.leap = null;
    this.glow = null;
    this.hop(0);
    this.rage = 0;
    this.lure = null;
    this.grudge = null;
    this.elite = null;
    this.look = null;
    this.blink = 0;
    this.graphics.material = null;
    this.pose = "move";
    this.unseen = 0;
    this.graphics.onPostDraw = null;
    this.#dug = 1;
    this.#lit = 1;
    this.graphics.opacity = 1;
    this.unsquash();
  }

  /**
   * How far along it is with digging itself out of the ground, from 0 to 1, when it's out.
   *
   * @returns The share
   */
  get dug(): number {
    return this.#dug;
  }

  /**
   * How wide the hole it digs itself out of is, from its middle, in world units.
   *
   * @returns The radius
   */
  get hole(): number {
    return ZOMBIES[this.kind].radius * SETTINGS.zombie.dig.hole;
  }

  /**
   * Has it dig itself out of the ground where it is, which {@link climb} sees to.
   *
   * @param from How far along it is already, from 0 to 1
   */
  dig(from = 0): void {
    this.#dug = from;
  }

  /**
   * Carries on climbing out of the ground.
   *
   * @param toward The way to whoever it's after, whom it reaches for
   * @param seconds The frame time
   */
  climb(toward: TVec, seconds: number): void {
    const { seconds: usual, boss } = SETTINGS.zombie.dig;

    this.#dug = Math.min(1, this.#dug + seconds / (isBoss(this.kind) ? boss : usual));
    this.strike(toward);
  }

  /**
   * The middle of what shows of its body, which is less of it while it's still in the ground.
   *
   * @returns The body position, in world units
   */
  override get bodyCenter(): TVec {
    const { x, y } = super.bodyCenter;

    return { x, y: this.#dug < 1 ? this.pos.y + (y - this.pos.y) * riseOf(this.#dug) : y };
  }

  /**
   * How far over it what belongs over its head is lower, while it's still in the ground.
   *
   * @returns How much, in world units
   */
  get sunk(): number {
    return this.#dug < 1 ? (1 - riseOf(this.#dug)) * this.graphics.bounds.height : 0;
  }

  /**
   * Shows what it's up to, with as much of it in the ground as there still is.
   *
   * @param engine The engine
   * @param elapsed The frame time, in milliseconds
   */
  override onPostUpdate(engine: Engine, elapsed: number): void {
    super.onPostUpdate(engine, elapsed);

    const { current } = this.graphics;

    if (current instanceof FrameAnimation) {
      current.sink(this.#dug < 1 ? 1 - riseOf(this.#dug) : 0, (this.hole * SLANT * BRINK) / this.scale.y);
    }
  }

  /**
   * How much of it the player's light shows, from 0 to 1: all of it but in the dark.
   *
   * @returns The share
   */
  get lit(): number {
    return this.#lit;
  }

  /**
   * Shows as much of it as the player's light reaches, in the dark.
   *
   * @param share How much shows, from 0 to 1
   */
  set lit(share: number) {
    if (share !== this.#lit) {
      this.#lit = share;
      this.graphics.opacity = share;
    }
  }

  /**
   * Stands reeling on the spot, stunned.
   */
  stagger(): void {
    this.pose = "hit";
  }

  /**
   * Turns it to face a way, as far as it can turn this frame.
   *
   * @param facing The way
   */
  protected override face(facing: TVec): void {
    super.face(this.swivel === Infinity ? facing : bendToward(this.facing, facing, this.swivel));
  }

  /**
   * Shows it as whoever runs the game last told of it, instead of living by itself.
   *
   * @param look What it looks like
   */
  mimic(look: TBodyLook): void {
    const { at, facing, pose, hop, dug } = look;

    this.pos.setTo(at.x, at.y);
    this.facing = wayOf(facing);
    this.pose = pose;
    this.hop(hop);
    this.#dug = dug;
  }

  /**
   * What it looks like to those it's told of, but for what only the horde knows.
   *
   * @returns Its place, the way it faces, its pose, how high it is and how far it is out of the ground
   */
  override get seen(): Pick<TBodyLook, "id" | "kind" | "at" | "facing" | "pose" | "elite" | "hop" | "dug"> {
    return {
      ...super.seen,
      id: this.tag,
      kind: this.kind,
      elite: this.elite,
      hop: -this.graphics.offset.y * this.scale.y,
      dug: this.#dug,
    };
  }

  /**
   * Lifts its body off the ground, its feet's place staying where they'd land.
   *
   * @param height How high, in world units
   */
  hop(height: number): void {
    this.graphics.offset.y = height > 0 ? -height / this.scale.y : 0;
  }

  /**
   * Moves it somewhere else at once, unseen, dropping whatever it was doing.
   *
   * @param position Where it goes
   */
  relocate(position: TVec): void {
    this.pos.setTo(position.x, position.y);
    this.push.x = 0;
    this.push.y = 0;
    this.striking = 0;
    this.stalled = 0;
    this.detour = [];
    this.attackCooldown = SETTINGS.zombie.windUp;
    this.unseen = 0;
    this.leap = null;
    this.hop(0);
  }

  /**
   * Turns the zombie to the way it walks.
   *
   * @param heading The direction it walks
   */
  walk(heading: TVec): void {
    this.pose = this.flinch > 0 ? "hit" : "move";
    this.face(heading);
  }

  /**
   * Swings at the player while touching them.
   *
   * @param heading The way to the player
   */
  strike(heading: TVec): void {
    this.pose = "attack";
    this.face(heading);
  }

  /**
   * Stands still facing a direction: tearing at a window, bracing for a move, or recovering.
   *
   * @param heading The way to face
   */
  brace(heading: TVec): void {
    this.pose = "idle";
    this.face(heading);
  }

  /**
   * Whether it's charging, or running flat out as in a charge, rather than in the air on a leap.
   *
   * @returns Whether it is
   */
  get rushing(): boolean {
    return this.pose === "rush" && this.graphics.offset.y === 0;
  }

  /**
   * Charges headlong in a direction.
   *
   * @param heading The way it charges
   */
  rush(heading: TVec): void {
    this.pose = "rush";
    this.face(heading);
  }
}
