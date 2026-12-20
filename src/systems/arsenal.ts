import type { TNullable } from "@eoussama/core";
import type { TShot } from "../actors/bullet";
import type { Player } from "../actors/characters/player";
import type { TPerkId } from "../content/perks";
import type { TBlast, TGunId, TMeleeId } from "../content/weapons";
import type { TBenchPick, TGunStats, TLoadout, TOwnedGun } from "../core/loadout";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Bullets } from "./bullets";
import type { Horde } from "./horde";
import { isDefined } from "@eoussama/core";

import { Color } from "excalibur";

import { bulletColor } from "../art/tiers";
import { SHELL_PEAK } from "../content/explosives";
import { MELEE } from "../content/weapons";
import { fire, isDry, startReload, tickAmmo } from "../core/ammo";
import { activeGun, collectAmmo, createLoadout, evolveActiveGun, hitDamage, levelOf, modActiveGun, refundRound, rollBench, statsOf, swapGun, updateActiveGun, upgradeActiveGun } from "../core/loadout";
import { inSwing } from "../core/melee";
import { aimFrom, kickRecoil, settleRecoil, shellFlight, spinInterval, spreadShot, stepSpin, stepTrigger } from "../core/shot";
import { SETTINGS } from "../settings";



/**
 * The weapon controls pressed or held in one frame.
 */
export interface TArsenalInput {
  readonly trigger: boolean;
  /** The exact point aimed at, if known, which shots fly to */
  readonly target: TNullable<TVec>;
  readonly reload: boolean;
  readonly swap: boolean;
  readonly melee: boolean;
}

/**
 * The nearest a launcher's shell lands from the muzzle, so it never bursts in the player's face.
 */
const SHELL_LEAST = 50;

/**
 * The streak a magazine's last round leaves when it hits harder: white-hot.
 */
const HAMMER_COLOR = Color.fromHex("#fff4d6");

/**
 * What the arsenal reports as the player fights, for sound and screen shake.
 */
export interface TArsenalListeners {
  /** A gun fired: which, from where and which way (in radians), one pellet's damage and the pellets per shot */
  readonly shot: (gun: TGunId, muzzle: TVec, angle: number, damage: number, pellets: number) => void;
  /** The trigger was pulled on a gun with no ammo left at all */
  readonly dry: () => void;
  /** A reload started on a gun */
  readonly reload: (gun: TGunId) => void;
  /** A reload finished, or stopped when the gun was put away */
  readonly reloadEnd: () => void;
  /** A launcher lobbed a shell: from where, to where it lands, how long it flies, how high it arcs, and its burst */
  readonly lob: (from: TVec, to: TVec, seconds: number, peak: number, blast: TBlast) => void;
  /** A beam gun fired: from where, where its beam ended, and its color */
  readonly beam: (from: TVec, to: TVec, color: Color) => void;
  /** A charging gun is winding up: where its muzzle is, and how far charged, from 0 to 1 */
  readonly charging: (muzzle: TVec, share: number) => void;
  /** A melee weapon swung: which, from where, which way (in radians), and whether it caught a zombie */
  readonly swing: (melee: TMeleeId, origin: TVec, angle: number, caught: boolean) => void;
  /** A swing landed on at least one zombie */
  readonly strike: () => void;
}

/**
 * The player's weapons in play: the loadout, the trigger and the melee swing. It fires the gun in
 * hand through the bullet system and swings the melee weapon into the horde.
 */
export class Arsenal {
  /** Multiplies how fast reloads go, such as with a perk */
  reloadSpeed = 1;
  /** Multiplies every weapon's knockback, such as with a perk */
  knockbackBoost = 1;
  /** Multiplies melee damage, such as for a survivor who hits harder */
  meleeBoost = 1;
  /** The seat of the player who holds these weapons, whose kills they make */
  readonly owner: number;
  readonly #bullets: Bullets;
  readonly #horde: Horde;
  readonly #random: TRandom;
  readonly #on: TArsenalListeners;
  #loadout: TLoadout = createLoadout();
  #fireCooldown = 0;
  #meleeCooldown = 0;
  /** How far recoil has thrown the aim off, in radians, settling between shots */
  #recoil = 0;
  /** How spun up a spinning gun is, from 0 to 1 */
  #spin = 0;
  /** Seconds a charging gun's trigger has been held toward its next shot */
  #charge = 0;
  /** Whether the gun in hand fired or wound up this frame, for what it weighs on the player */
  #firing = false;

  /**
   * Creates the arsenal.
   *
   * @param bullets The bullet system guns fire into
   * @param horde The horde melee swings hit
   * @param random The random generator for spread and upgrade rolls
   * @param on What to call as the player fights
   * @param owner The seat of the player who holds them
   */
  constructor(bullets: Bullets, horde: Horde, random: TRandom, on: TArsenalListeners, owner = 0) {
    this.owner = owner;
    this.#bullets = bullets;
    this.#horde = horde;
    this.#random = random;
    this.#on = on;
  }

  /**
   * How far shots from the gun in hand can stray either way now, in radians: its spread and the
   * recoil still settling.
   *
   * @returns The spread
   */
  get spread(): number {
    const gun = this.gun;

    return statsOf(gun).spread + this.#recoil;
  }

  /**
   * What the player carries.
   *
   * @returns The loadout
   */
  get loadout(): TLoadout {
    return this.#loadout;
  }

  /**
   * Replaces what the player carries, such as after buying at a station.
   *
   * @param loadout The new loadout
   */
  set loadout(loadout: TLoadout) {
    this.#loadout = loadout;
  }

  /**
   * The gun in hand.
   *
   * @returns The gun
   */
  get gun(): TOwnedGun {
    return activeGun(this.#loadout);
  }

  /**
   * Goes back to the starting loadout.
   */
  reset(): void {
    this.reloadSpeed = 1;
    this.knockbackBoost = 1;
    this.meleeBoost = 1;
    this.#loadout = createLoadout();
    this.#fireCooldown = 0;
    this.#meleeCooldown = 0;
    this.#recoil = 0;
  }

  /**
   * Adds magazines of ammo to the gun in hand.
   *
   * @param magazines How many magazines
   */
  collectAmmo(magazines: number): void {
    this.#loadout = collectAmmo(this.#loadout, magazines);
  }

  /**
   * Rolls what the bench offers for the gun in hand: stat upgrades, or mods when it has earned one,
   * and its evolution when it can evolve.
   *
   * @param perks The perks the player owns, which an evolution needs
   * @returns The picks
   */
  rollBench(perks: ReadonlySet<TPerkId>): TBenchPick[] {
    return rollBench(this.gun, this.#random, perks);
  }

  /**
   * Applies what was picked at the bench to the gun in hand.
   *
   * @param pick A stat upgrade, a mod or the gun's evolution
   */
  improve(pick: TBenchPick): void {
    switch (pick.kind) {
      case "upgrade":
        this.#loadout = upgradeActiveGun(this.#loadout, pick.id);
        break;

      case "mod":
        this.#loadout = modActiveGun(this.#loadout, pick.id);
        break;

      case "evolution":
        this.#loadout = evolveActiveGun(this.#loadout);
        break;
    }
  }

  /**
   * Puts a round back in a gun's magazine, such as for a kill with a mod.
   *
   * @param gun The gun
   */
  refund(gun: TGunId): void {
    this.#loadout = refundRound(this.#loadout, gun);
  }

  /**
   * Swaps, reloads, swings and fires for one frame, and shows the gear in the player's hands.
   *
   * @param player The player
   * @param aim The aim direction, a unit vector
   * @param input The weapon controls
   * @param seconds The frame time
   */
  update(player: Player, aim: TVec, input: TArsenalInput, seconds: number): void {
    if (input.swap) {
      // Putting a gun away mid-reload stops its reload sound.
      if (this.gun.ammo.reloading > 0) {
        this.#on.reloadEnd();
      }

      this.#loadout = swapGun(this.#loadout);
      this.#recoil = 0;
    }

    this.#meleeCooldown = Math.max(0, this.#meleeCooldown - seconds);
    this.#recoil = settleRecoil(this.#recoil, seconds, SETTINGS.aim.recoilSettle);

    if (input.melee && this.#meleeCooldown === 0 && !player.swinging) {
      this.#swing(player, aim);
    }

    const gun = this.gun;
    const stats = statsOf(gun);
    const level = levelOf(gun);
    let ammo = tickAmmo(gun.ammo, seconds * this.reloadSpeed);

    if (gun.ammo.reloading > 0 && ammo.reloading === 0) {
      this.#on.reloadEnd();
    }

    const wasReloading = ammo.reloading > 0;

    if (input.reload) {
      ammo = startReload(ammo);
    }

    // No shooting mid-swing: the gun is put away while the melee weapon is out.
    const { fire: firing } = stats;
    const pulling = input.trigger && !player.swinging;
    const loaded = ammo.magazine > 0 && ammo.reloading <= 0;
    let held = pulling;

    // A spinning gun winds up while its trigger is held, and fires slowly until it has.
    this.#spin = isDefined(firing.spinUp) ? stepSpin(this.#spin, pulling && loaded, seconds, firing.spinUp) : 0;

    // A charging gun fires once its trigger has been held long enough, and starts over if let go.
    if (isDefined(firing.charge)) {
      this.#charge = pulling && loaded ? this.#charge + seconds : 0;
      held = this.#charge >= firing.charge;

      if (this.#charge > 0) {
        this.#on.charging(player.muzzle(gun.id), Math.min(1, this.#charge / firing.charge));
      }
    }

    const interval = isDefined(firing.spinUp) ? spinInterval(stats.fireInterval, this.#spin) : stats.fireInterval;

    this.#firing = pulling && loaded;
    this.#fireCooldown = stepTrigger(this.#fireCooldown, held, interval, seconds, () => {
      const shot = fire(ammo);

      ammo = shot.ammo;

      if (shot.fired) {
        const muzzle = player.muzzle(gun.id);
        const toward = aimFrom(muzzle, aim, input.target, SETTINGS.aim.closest);

        this.#charge = 0;
        this.#shoot(gun, stats, muzzle, toward, input.target, ammo.magazine === 0);
        this.#recoil = kickRecoil(this.#recoil, stats.recoil, stats.maxRecoil);
        this.#on.shot(gun.id, muzzle, Math.atan2(toward.y, toward.x), hitDamage(stats), stats.pellets);
      }
      else if (isDry(ammo)) {
        this.#on.dry();
      }

      return shot.fired;
    });

    // A reload started this frame, by hand or by emptying the magazine.
    if (!wasReloading && ammo.reloading > 0) {
      this.#on.reload(gun.id);
    }

    this.#loadout = updateActiveGun(this.#loadout, held => ({ ...held, ammo }));
    player.equip({ gun: gun.id, level, evolved: gun.evolved, melee: this.#loadout.melee });
  }

  /**
   * How much the gun in hand slows the player this frame: a heavy gun weighs them down while
   * they fire it.
   *
   * @returns The share of their speed they keep
   */
  get burden(): number {
    return this.#firing ? statsOf(this.gun).fire.walkSlow ?? 1 : 1;
  }

  /**
   * Fires one shot the way the gun fires: bullets or flame spread around the aim, a shell lobbed
   * at the point aimed at, or a beam along the aim.
   *
   * @param gun The gun, whose level and evolution color its shots
   * @param stats The gun's stats
   * @param muzzle Where the shot leaves the barrel
   * @param toward The way it's fired, a unit vector
   * @param target The point aimed at, if known
   * @param last Whether it's the magazine's last round, which can hit harder
   */
  #shoot(gun: TOwnedGun, stats: TGunStats, muzzle: TVec, toward: TVec, target: TNullable<TVec>, last: boolean): void {
    const { fire: firing } = stats;
    const reach = stats.bulletSpeed * stats.bulletLife;

    if (firing.kind === "shell" && firing.blast) {
      const flight = shellFlight(muzzle, toward, target, { least: SHELL_LEAST, most: reach }, stats.bulletSpeed);

      this.#on.lob(muzzle, flight.to, flight.seconds, SHELL_PEAK, firing.blast);

      return;
    }

    // A magazine's last round can hit harder, streaking white-hot.
    const hammer = last && isDefined(firing.lastRound) ? firing.lastRound : 1;
    const bullet: TShot = {
      damage: stats.damage * hammer,
      speed: stats.bulletSpeed,
      life: stats.bulletLife,
      pierce: stats.pierce,
      knockback: stats.knockback * this.knockbackBoost,
      color: hammer > 1 ? HAMMER_COLOR : bulletColor(levelOf(gun), gun.evolved),
      kind: firing.kind === "flame" ? "flame" : "bullet",
      bounces: firing.bounces ?? 0,
      burn: firing.burn ?? null,
      gun: gun.id,
      blast: firing.blast ?? null,
      split: firing.split ?? 0,
      chain: firing.chain ?? null,
      chill: firing.chill ?? null,
      refund: firing.refund === true,
      owner: this.owner,
    };

    if (firing.kind === "beam") {
      this.#on.beam(muzzle, this.#bullets.beam(muzzle, toward, reach, bullet, this.#horde), bullet.color);

      return;
    }

    for (const direction of spreadShot(toward, stats.pellets, stats.spread + this.#recoil, this.#random)) {
      this.#bullets.fire(muzzle, direction, bullet);
    }
  }

  /**
   * Swings the melee weapon, hitting every zombie within its reach and arc.
   *
   * @param player The player
   * @param aim The aim direction
   */
  #swing(player: Player, aim: TVec): void {
    const melee = MELEE[this.#loadout.melee];
    const origin = player.bodyCenter;

    player.swing(melee.id);
    this.#meleeCooldown = melee.cooldown;
    const struck = this.#horde.bodiesWithin(origin, melee.reach).filter(zombie => inSwing(origin, aim, zombie.bodyCenter, melee.reach, melee.arc));

    for (const zombie of struck) {
      this.#horde.hit(zombie, melee.damage * this.meleeBoost, aim, melee.knockback * this.knockbackBoost, false, this.owner);
    }

    this.#on.swing(melee.id, origin, Math.atan2(aim.y, aim.x), struck.length > 0);

    if (struck.length > 0) {
      this.#on.strike();
    }
  }
}
