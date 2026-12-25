import type { TNullable } from "@eoussama/core";
import type { TShot } from "../actors/bullet";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TPerkId } from "../content/perks";
import type { TBlast, TCrit, TGunId, TMeleeId, TMeleeSpec, TMotor } from "../content/weapons";
import type { TStock } from "../core/armory";
import type { TBenchPick, TGunStats, TLoadout, TOwnedGun } from "../core/loadout";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Bullets } from "./bullets";
import type { Horde } from "./horde";
import type { Rivals } from "./rivals";
import { isDefined } from "@eoussama/core";

import { Color } from "excalibur";

import { bulletColor } from "../art/tiers";
import { SHELL_PEAK } from "../content/explosives";
import { RIVAL_HARM } from "../content/versus";
import { MELEE } from "../content/weapons";
import { fire, isDry, startReload, tickAmmo } from "../core/ammo";
import { addCrit, rollCrit } from "../core/crit";
import { activeGun, bursts, collectAmmo, createLoadout, evolveActiveGun, hitDamage, levelOf, modActiveGun, partsBoost, refundRound, rollBench, statsOf, swapGun, updateActiveGun, upgradeActiveGun } from "../core/loadout";
import { inSwing, stepMotor } from "../core/melee";
import { aimFrom, kickRecoil, settleRecoil, shellFlight, spinInterval, spreadShot, stepSpin, stepTrigger } from "../core/shot";
import { add, scale } from "../core/vec";
import { blowHarm } from "../core/versus";
import { DEV } from "../dev";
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
 * A beam's color until its gun is improved, which colors it by its tier, as bullets are.
 */
const BEAM_COLOR = Color.fromHex("#6fe8ff");

/**
 * How soon after a shot the free one that echoes it follows, in seconds.
 */
const ECHO_GAP = 0.06;

/**
 * How far along a swing's reach a hammer comes down.
 */
const QUAKE_REACH = 0.65;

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
  /** A melee weapon landed critical hits: how many at once */
  readonly criticals: (count: number) => void;
  /** A swing landed on at least one zombie, and whether any hit was critical */
  readonly strike: (critical: boolean) => void;
  /** A melee weapon killed: how many at once */
  readonly felled: (kills: number) => void;
  /** A hammer came down and shook the ground: where, how far, and how hard */
  readonly quake: (at: TVec, radius: number, damage: number) => void;
  /** A hit arced on to another zombie: from where, to where */
  readonly arc: (from: TVec, to: TVec) => void;
  /** A motor's teeth cut in front: where they are, which way (in radians), and whether they bit a zombie */
  readonly sawed: (tip: TVec, angle: number, bit: boolean) => void;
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
  /** Multiplies melee damage on top of that for a while, such as from a survivor's ability */
  rage = 1;
  /** Multiplies how fast every gun fires, such as in a frenzy */
  fireRate = 1;
  /** Multiplies what every shot does, such as with a perk */
  power = 1;
  /** The odds every hit has of being critical, before what its weapon adds */
  crit: TCrit = SETTINGS.crit;
  /** Whether shots cost no ammo, such as from a survivor's ability */
  bottomless = false;
  /** The players that blows strike besides the horde, in a match against each other */
  rivals: TNullable<Rivals> = null;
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
  /** The rounds a burst still has to fire, and the seconds to the next */
  #burst = { left: 0, timer: 0 };
  /** The guns owed a round back, a round each */
  readonly #refunds: TGunId[] = [];
  /** Shots fired toward the next free one, and the seconds until that one goes */
  #echo = { count: 0, timer: 0 };
  /** The motor of the melee weapon carried: its fuel, in seconds, whether it runs, and the seconds to its next cut */
  #motor = { fuel: Infinity, running: false, tick: 0 };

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
   *
   * @param stock What the player's runs can bring
   */
  reset(stock: TStock): void {
    this.reloadSpeed = 1;
    this.knockbackBoost = 1;
    this.meleeBoost = 1;
    this.rage = 1;
    this.fireRate = 1;
    this.power = 1;
    this.crit = SETTINGS.crit;
    this.bottomless = false;
    this.#burst.left = 0;
    this.#echo = { count: 0, timer: 0 };
    this.#motor = { fuel: Infinity, running: false, tick: 0 };
    this.#loadout = createLoadout(stock);
    this.#refunds.length = 0;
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
   * @param stock What the player's runs can bring
   * @param shown The cards already on show, when rolling again
   * @returns The picks
   */
  rollBench(perks: ReadonlySet<TPerkId>, stock: TStock, shown?: readonly TBenchPick[]): TBenchPick[] {
    return rollBench(this.gun, this.#random, perks, stock, shown);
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
   * Puts a round back in a gun's magazine, such as for a kill with a mod. It goes in next frame: a
   * beam or a bolt kills while the gun is still counting the round it fired.
   *
   * @param gun The gun
   */
  refund(gun: TGunId): void {
    this.#refunds.push(gun);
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
    for (const gun of this.#refunds.splice(0)) {
      const wasReloading = this.gun.ammo.reloading > 0;

      this.#loadout = refundRound(this.#loadout, gun);

      if (wasReloading && this.gun.ammo.reloading === 0) {
        this.#on.reloadEnd();
      }
    }

    if (input.swap) {
      // Putting a gun away mid-reload stops its reload sound.
      if (this.gun.ammo.reloading > 0) {
        this.#on.reloadEnd();
      }

      this.#loadout = swapGun(this.#loadout);
      this.#recoil = 0;
      this.#burst.left = 0;
      this.#echo.timer = 0;
    }

    this.#meleeCooldown = Math.max(0, this.#meleeCooldown - seconds);
    this.#recoil = settleRecoil(this.#recoil, seconds, SETTINGS.aim.recoilSettle);

    const melee = MELEE[this.#loadout.melee];

    if (melee.motor) {
      this.#saw(player, aim, melee, melee.motor, input.melee, seconds);
    }
    else {
      this.#motor.running = false;

      if (input.melee && this.#meleeCooldown === 0 && !player.swinging) {
        this.#swing(player, aim);
      }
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
    const busy = player.swinging || this.#motor.running;
    const pulling = input.trigger && !busy;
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

    const interval = (isDefined(firing.spinUp) ? spinInterval(stats.fireInterval, this.#spin) : stats.fireInterval) / this.fireRate;
    const loose = (last: boolean): void => {
      const muzzle = player.muzzle(gun.id);
      const toward = aimFrom(muzzle, aim, input.target, SETTINGS.aim.closest);

      this.#shoot(gun, stats, { muzzle, feet: player.pos, rides: player.rides }, toward, input.target, last);
      this.#recoil = kickRecoil(this.#recoil, stats.recoil, stats.maxRecoil);
      this.#on.shot(gun.id, muzzle, Math.atan2(toward.y, toward.x), hitDamage(stats) * this.power, stats.pellets);
    };
    const pull = (): boolean => {
      const shot = (this.bottomless || DEV.options.ammo) && ammo.magazine > 0 && ammo.reloading === 0 ? { ammo, fired: true } : fire(ammo);

      ammo = shot.ammo;

      if (shot.fired) {
        this.#charge = 0;
        loose(ammo.magazine === 0);
        this.#countEcho(firing.echo);
      }
      else if (isDry(ammo)) {
        this.#on.dry();
      }

      return shot.fired;
    };

    this.#firing = pulling && loaded;
    this.#fireCooldown = stepTrigger(this.#fireCooldown, held, interval, seconds, () => {
      const fired = pull();

      if (fired && firing.burst) {
        this.#burst = { left: firing.burst.rounds - 1, timer: firing.burst.gap };
      }

      return fired;
    });

    // The rest of a burst follows on its own, whether or not the trigger is still held.
    if (busy || ammo.reloading > 0) {
      this.#burst.left = 0;
    }
    else if (firing.burst && this.#burst.left > 0) {
      this.#burst.timer -= seconds;

      while (this.#burst.timer <= 0 && this.#burst.left > 0) {
        this.#burst.left = ammo.magazine > 0 && pull() ? this.#burst.left - 1 : 0;
        this.#burst.timer += firing.burst.gap;
      }
    }

    // A free shot follows on the heels of the one that earned it.
    if (this.#echo.timer > 0) {
      this.#echo.timer -= seconds;

      if (this.#echo.timer <= 0 && !busy) {
        loose(false);
      }
    }

    // A reload started this frame, by hand or by emptying the magazine.
    if (!wasReloading && ammo.reloading > 0) {
      this.#on.reload(gun.id);
    }

    this.#loadout = updateActiveGun(this.#loadout, held => ({ ...held, ammo }));
    player.equip({ gun: gun.id, level, evolved: gun.evolved, melee: this.#loadout.melee, sawing: this.#motor.running });
  }

  /**
   * Whether the motor of the melee weapon in hand is running.
   *
   * @returns Whether it is
   */
  get sawing(): boolean {
    return this.#motor.running;
  }

  /**
   * How fast the barrels of a spinning gun turn.
   *
   * @returns How fast, from 0, still, to 1
   */
  get spin(): number {
    return this.#spin;
  }

  /**
   * How long the melee weapon carried runs on what's in its tank.
   *
   * @returns Seconds, without end for one not run yet
   */
  get tank(): number {
    return this.#motor.fuel;
  }

  /**
   * Fills the tank so far, whatever was in it.
   */
  set tank(fuel: number) {
    this.#motor.fuel = Math.max(0, fuel);
  }

  /**
   * How full the tank of the melee weapon carried is.
   *
   * @returns Its share, from 0 to 1, or `null` for one without a motor
   */
  get fuel(): TNullable<number> {
    const { motor } = MELEE[this.#loadout.melee];

    return motor ? Math.min(1, this.#motor.fuel / motor.fuel) : null;
  }

  /**
   * Counts a shot toward the next one that goes free.
   *
   * @param every Every how many shots one follows free, if any does
   */
  #countEcho(every: number | undefined): void {
    if (!isDefined(every)) {
      return;
    }

    this.#echo.count += 1;

    if (this.#echo.count >= every) {
      this.#echo = { count: 0, timer: ECHO_GAP };
    }
  }

  /**
   * How much the gun in hand slows the player this frame: a heavy gun weighs them down while
   * they fire it.
   *
   * @returns The share of their speed they keep
   */
  get burden(): number {
    if (this.#motor.running) {
      return MELEE[this.#loadout.melee].motor?.walkSlow ?? 1;
    }

    return this.#firing ? statsOf(this.gun).fire.walkSlow ?? 1 : 1;
  }

  /**
   * Fires one shot the way the gun fires: bullets, flame or cold spread around the aim, a shell
   * lobbed at the point aimed at, a beam along the aim, or lightning to whatever is nearest ahead.
   *
   * @param gun The gun, whose level and evolution color its shots
   * @param stats The gun's stats
   * @param from Where it's fired from
   * @param from.muzzle Where the shot leaves the barrel
   * @param from.feet Where the player stands
   * @param from.rides The big prop they ride, such as a car, or `null`
   * @param toward The way it's fired, a unit vector
   * @param target The point aimed at, if known
   * @param last Whether it's the magazine's last round, which can hit harder
   */
  #shoot(gun: TOwnedGun, stats: TGunStats, { muzzle, feet, rides }: { readonly muzzle: TVec; readonly feet: TVec; readonly rides: TNullable<number> }, toward: TVec, target: TNullable<TVec>, last: boolean): void {
    const { fire: firing } = stats;
    const reach = stats.bulletSpeed * stats.bulletLife;
    // Where the burst is all of a shot's hit, what makes shots hit harder is in it.
    const blast = firing.blast ? { ...firing.blast, damage: firing.blast.damage * (bursts(firing) ? this.power : 1) } : null;

    if (firing.kind === "shell" && blast) {
      const flight = shellFlight(muzzle, toward, target, { least: SHELL_LEAST, most: reach }, stats.bulletSpeed);

      this.#on.lob(muzzle, flight.to, flight.seconds, SHELL_PEAK, blast);

      return;
    }

    // A magazine's last round can hit harder, streaking white-hot.
    const hammer = last && isDefined(firing.lastRound) ? firing.lastRound : 1;
    const bullet: TShot = {
      damage: stats.damage * hammer * this.power,
      speed: stats.bulletSpeed,
      life: stats.bulletLife,
      pierce: stats.pierce,
      knockback: stats.knockback * this.knockbackBoost,
      color: hammer > 1 ? HAMMER_COLOR : bulletColor(levelOf(gun), gun.evolved),
      kind: firing.kind === "flame" ? (firing.burn ? "flame" : "frost") : firing.kind === "rocket" ? "rocket" : firing.blade ? "blade" : "bullet",
      bounces: firing.bounces ?? 0,
      burn: firing.burn ?? null,
      gun: gun.id,
      blast,
      split: firing.split ?? 0,
      chain: firing.chain ?? null,
      chill: firing.chill ?? null,
      refund: firing.refund === true,
      sentry: false,
      crit: addCrit(this.crit, firing.crit),
      homing: firing.homing,
      execute: firing.execute,
      midas: firing.midas,
      slipstream: firing.slipstream,
      shatter: firing.shatter,
    };

    if (firing.kind === "arc") {
      this.#bullets.bolt(muzzle, toward, reach, stats.spread, bullet, this.#horde, feet, rides);

      return;
    }

    if (firing.kind === "beam") {
      this.#on.beam(muzzle, this.#bullets.beam(muzzle, toward, reach, bullet, this.#horde, feet, rides), levelOf(gun) > 1 || gun.evolved ? bullet.color : BEAM_COLOR);

      return;
    }

    for (const direction of spreadShot(toward, stats.pellets, stats.spread + this.#recoil, this.#random)) {
      this.#bullets.fire(muzzle, direction, bullet, feet, rides);
    }
  }

  /**
   * Runs a melee weapon's motor for a frame: held, it cuts everything in front, a tick at a time,
   * until its tank runs dry; let go, it fills up again. Every kill tops it up.
   *
   * @param player The player
   * @param aim The aim direction
   * @param melee The weapon
   * @param motor Its motor
   * @param held Whether it's held running
   * @param seconds The frame time
   */
  #saw(player: Player, aim: TVec, melee: TMeleeSpec, motor: TMotor, held: boolean, seconds: number): void {
    const state = this.#motor;
    const stepped = stepMotor({ fuel: Math.min(state.fuel, motor.fuel), running: state.running }, motor, held && !player.swinging, seconds);

    state.fuel = stepped.fuel;
    state.running = stepped.running;
    state.tick = state.running ? state.tick - seconds : 0;

    while (state.running && state.tick <= 0) {
      const origin = player.bodyCenter;
      const caught = this.#caught(origin, aim, melee);
      const rivals = this.#rivalsCaught(player, aim, melee);
      const { kills } = this.#land(caught, melee, aim, rivals);

      state.tick += motor.tick;
      state.fuel = Math.min(motor.fuel, state.fuel + kills * motor.perKill);
      this.#on.sawed(add(origin, scale(aim, melee.reach * 0.8)), Math.atan2(aim.y, aim.x), caught.length + rivals.length > 0);

      if (kills > 0) {
        this.#on.felled(kills);
      }
    }
  }

  /**
   * Lists the zombies a melee weapon reaches.
   *
   * @param origin Where it's swung from
   * @param aim The aim direction
   * @param melee The weapon
   * @returns The zombies
   */
  #caught(origin: TVec, aim: TVec, melee: TMeleeSpec): Zombie[] {
    return this.#horde.bodiesWithin(origin, melee.reach).filter(zombie => inSwing(origin, aim, zombie.bodyCenter, melee.reach, melee.arc));
  }

  /**
   * Lists the rivals a melee weapon reaches, in a match.
   *
   * @param player The player
   * @param aim The aim direction
   * @param melee The weapon
   * @returns The rivals
   */
  #rivalsCaught(player: Player, aim: TVec, melee: TMeleeSpec): readonly Player[] {
    return this.rivals?.caught(player, aim, melee.reach, melee.arc) ?? [];
  }

  /**
   * How hard a melee weapon hits in the player's hands now.
   *
   * @param melee The weapon
   * @returns The damage
   */
  #blow(melee: TMeleeSpec): number {
    return melee.damage * this.meleeBoost * this.rage * partsBoost(this.gun, "melee");
  }

  /**
   * Lands a melee weapon on the zombies it caught, stunning them and arcing on to others nearby if
   * it's charged.
   *
   * @param caught The zombies
   * @param melee The weapon
   * @param aim The way it's swung
   * @param rivals The rivals it caught, in a match
   * @returns How many it killed, and whether any hit was critical
   */
  #land(caught: readonly Zombie[], melee: TMeleeSpec, aim: TVec, rivals: readonly Player[]): { readonly kills: number; readonly critical: boolean } {
    const damage = this.#blow(melee);
    const odds = addCrit(this.crit, melee.crit);
    let kills = 0;
    let criticals = 0;

    for (const zombie of caught) {
      const times = rollCrit(odds, this.#random);

      criticals += times > 1 ? 1 : 0;

      if (melee.shock) {
        this.#horde.stun(zombie, melee.shock.seconds);
      }

      kills += this.#horde.hit(zombie, damage * times, aim, melee.knockback * this.knockbackBoost, { critical: times > 1 }) ? 1 : 0;
    }

    const [first] = caught;

    if (melee.shock && first) {
      const { seconds, chain } = melee.shock;

      this.#horde.chain(first.bodyCenter, chain, caught, (next, from, to) => {
        this.#on.arc(from, to);
        this.#horde.stun(next, seconds);
        kills += this.#horde.hit(next, damage * chain.share) ? 1 : 0;
      });
    }

    for (const rival of rivals) {
      const critical = rollCrit(odds, this.#random) > 1;
      const shove = melee.knockback * this.knockbackBoost * RIVAL_HARM.shove.blow;

      criticals += critical ? 1 : 0;

      if (melee.shock) {
        this.rivals?.stun(rival, melee.shock.seconds);
      }

      kills += this.rivals?.hit(rival, blowHarm(melee.id, damage, critical), { means: melee.id, travel: aim, shove, critical }) === true ? 1 : 0;
    }

    if (criticals > 0) {
      this.#on.criticals(criticals);
    }

    return { kills, critical: criticals > 0 };
  }

  /**
   * Swings the melee weapon, hitting everyone within its reach and arc.
   *
   * @param player The player
   * @param aim The aim direction
   */
  #swing(player: Player, aim: TVec): void {
    const melee = MELEE[this.#loadout.melee];
    const origin = player.bodyCenter;

    player.swing(melee.id);
    this.#meleeCooldown = melee.cooldown;

    const caught = this.#caught(origin, aim, melee);
    const rivals = this.#rivalsCaught(player, aim, melee);
    const { kills, critical } = this.#land(caught, melee, aim, rivals);
    const struck = caught.length + rivals.length > 0;

    this.#on.swing(melee.id, origin, Math.atan2(aim.y, aim.x), struck);

    if (!struck) {
      return;
    }

    this.#on.strike(critical);

    if (melee.quake) {
      this.#on.quake(add(player.pos, scale(aim, melee.reach * QUAKE_REACH)), melee.quake.radius, this.#blow(melee) * melee.quake.share);
    }

    if (kills > 0) {
      this.#on.felled(kills);
    }
  }
}
