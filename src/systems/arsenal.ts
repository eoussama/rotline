import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TLoadout, TOwnedGun } from "../core/loadout";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Bullets } from "./bullets";
import type { Horde } from "./horde";

import { bulletColor } from "../art/tiers";
import { MELEE } from "../content/weapons";
import { fire, isDry, startReload, tickAmmo } from "../core/ammo";
import { activeGun, collectAmmo, createLoadout, gunStats, levelOf, rollUpgrades, swapGun, updateActiveGun, upgradeActiveGun } from "../core/loadout";
import { inSwing } from "../core/melee";
import { aimFrom, kickRecoil, settleRecoil, spreadShot, stepTrigger } from "../core/shot";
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
  readonly #bullets: Bullets;
  readonly #horde: Horde;
  readonly #random: TRandom;
  readonly #on: TArsenalListeners;
  #loadout: TLoadout = createLoadout();
  #fireCooldown = 0;
  #meleeCooldown = 0;
  /** How far recoil has thrown the aim off, in radians, settling between shots */
  #recoil = 0;

  /**
   * Creates the arsenal.
   *
   * @param bullets The bullet system guns fire into
   * @param horde The horde melee swings hit
   * @param random The random generator for spread and upgrade rolls
   * @param on What to call as the player fights
   */
  constructor(bullets: Bullets, horde: Horde, random: TRandom, on: TArsenalListeners) {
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

    return gunStats(gun.id, gun.upgrades).spread + this.#recoil;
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
   * Rolls the upgrades the bench offers for the gun in hand.
   *
   * @returns The upgrades to pick from
   */
  rollUpgrades(): TUpgradeId[] {
    return rollUpgrades(this.gun, this.#random);
  }

  /**
   * Applies an upgrade to the gun in hand.
   *
   * @param upgrade The upgrade
   */
  upgrade(upgrade: TUpgradeId): void {
    this.#loadout = upgradeActiveGun(this.#loadout, upgrade);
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
    const stats = gunStats(gun.id, gun.upgrades);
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
    this.#fireCooldown = stepTrigger(this.#fireCooldown, input.trigger && !player.swinging, stats.fireInterval, seconds, () => {
      const shot = fire(ammo);

      ammo = shot.ammo;

      if (shot.fired) {
        const muzzle = player.muzzle(gun.id);
        const bullet = { damage: stats.damage, speed: stats.bulletSpeed, life: stats.bulletLife, pierce: stats.pierce, knockback: stats.knockback * this.knockbackBoost, color: bulletColor(level) };

        const toward = aimFrom(muzzle, aim, input.target, SETTINGS.aim.closest);

        for (const direction of spreadShot(toward, stats.pellets, stats.spread + this.#recoil, this.#random)) {
          this.#bullets.fire(muzzle, direction, bullet);
        }

        this.#recoil = kickRecoil(this.#recoil, stats.recoil, stats.maxRecoil);
        this.#on.shot(gun.id, muzzle, Math.atan2(toward.y, toward.x), stats.damage, stats.pellets);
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
    player.equip({ gun: gun.id, level, melee: this.#loadout.melee });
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
      this.#horde.hit(zombie, melee.damage, aim, melee.knockback * this.knockbackBoost);
    }

    this.#on.swing(melee.id, origin, Math.atan2(aim.y, aim.x), struck.length > 0);

    if (struck.length > 0) {
      this.#on.strike();
    }
  }
}
