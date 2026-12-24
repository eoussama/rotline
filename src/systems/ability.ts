import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TAbilityEffect } from "../content/abilities";
import type { TSurvivorId } from "../content/survivors";
import type { TBlast } from "../content/weapons";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Arsenal } from "./arsenal";
import type { Bullets } from "./bullets";
import type { Horde } from "./horde";
import type { Rivals } from "./rivals";

import { Color } from "excalibur";

import { PLAIN_SHOT } from "../actors/bullet";
import { ABILITIES } from "../content/abilities";
import { RIVAL_HARM, RUSH } from "../content/versus";
import { abilityEffect, chargeFor, ringOfWays } from "../core/ability";
import { refillAll } from "../core/loadout";
import { pickOne } from "../core/random";
import { offset } from "../core/vec";



/**
 * What a survivor's ability works on.
 */
export interface TAbilityNeeds {
  readonly player: Player;
  readonly arsenal: Arsenal;
  readonly bullets: Bullets;
  readonly horde: Horde;
  readonly random: TRandom;
}

/**
 * What a survivor's ability tells the rest of the game.
 */
export interface TAbilityListeners {
  /** It filled up, ready to use */
  readonly ready: () => void;
  /** It went off: what it does, and where */
  readonly used: (effect: TAbilityEffect, at: TVec) => void;
  /** It ran out */
  readonly over: () => void;
  /** It throws back and hurts everything around: where, how far, its damage at the middle in pistol hits, and how hard it shoves */
  readonly wave: (at: TVec, radius: number, damage: number, push: number) => void;
  /** It healed the player: a share of their most health */
  readonly healed: (share: number) => void;
  /** It fired a ring of bullets */
  readonly volley: (at: TVec) => void;
  /** It called down a shell: where it lands, and its burst */
  readonly shell: (to: TVec, blast: TBlast) => void;
}

/**
 * How it stands, for the HUD.
 */
export interface TAbilityView {
  readonly name: string;
  readonly color: string;
  /** How charged it is, from 0 to 1 */
  readonly charge: number;
  /** While it lasts, how much of it is left, from 0 to 1; 0 otherwise */
  readonly left: number;
}

/**
 * How far around a zombie a called shell can land, so a rain of them isn't one hole.
 */
const SHELL_SCATTER = 34;

/**
 * How a ring's bullets fly.
 */
const RING_SHOT = { speed: 620, life: 0.55, pierce: 1, knockback: 150, gun: "shotgun" } as const;

/**
 * The survivor's own ability: kills charge it, a press lets it go, and it lasts or repeats a while.
 */
export class Ability {
  /** The players it works on besides the horde, in a match against each other */
  rivals: TNullable<Rivals> = null;
  readonly #needs: TAbilityNeeds;
  readonly #on: TAbilityListeners;
  #survivor: TSurvivorId = "sam";
  #rank = 1;
  #charge = 0;
  /** What it's doing, how long it has left and lasts in all, and what repeats: how often, the seconds to the next, and how many are left */
  #running: TNullable<{ readonly effect: TAbilityEffect; left: number; readonly lasts: number; readonly gap: number; timer: number; count: number }> = null;
  /** What a hit has to do to fell a walker this round, in pistol hits */
  #walker = 1;

  /**
   * Creates the ability.
   *
   * @param needs What it works on
   * @param on Told what it does
   */
  constructor(needs: TAbilityNeeds, on: TAbilityListeners) {
    this.#needs = needs;
    this.#on = on;
  }

  /**
   * Gets a run's survivor their ability.
   *
   * @param survivor Who
   * @param rank Their rank, from 1
   * @param charge How charged it starts, from 0 to 1
   */
  arm(survivor: TSurvivorId, rank: number, charge: number): void {
    this.reset();
    this.#survivor = survivor;
    this.#rank = rank;
    this.#charge = charge;
  }

  /**
   * Puts it away, for a fresh run.
   */
  reset(): void {
    this.#stop();
    this.#charge = 0;
  }

  /**
   * How it stands.
   *
   * @returns What the HUD shows of it
   */
  get view(): TAbilityView {
    const { name, color } = ABILITIES[this.#survivor];
    const running = this.#running;

    return { name, color, charge: this.#charge, left: running && running.lasts > 0 ? Math.max(0, running.left / running.lasts) : 0 };
  }

  /**
   * How fast the world goes while it lasts: slower than usual in bullet time. In a match the world is
   * everyone's, and nobody slows it.
   *
   * @returns The speed, 1 when nothing slows it
   */
  get worldSpeed(): number {
    const effect = this.#running?.effect;

    return effect?.kind === "slow" && !this.rivals ? effect.speed : 1;
  }

  /**
   * Whether bullet time speeds up whoever set it off rather than slowing the world, as in a match.
   *
   * @returns Whether it does right now
   */
  get #rushing(): boolean {
    return this.rivals !== null && this.#running?.effect.kind === "slow";
  }

  /**
   * How much a melee kill heals while it lasts.
   *
   * @returns The health
   */
  get meleeHeal(): number {
    const effect = this.#running?.effect;

    return effect?.kind === "rampage" ? effect.heal : 0;
  }

  /**
   * How much faster the player moves while it lasts.
   *
   * @returns What multiplies their speed
   */
  get haste(): number {
    const effect = this.#running?.effect;

    return effect?.kind === "rampage" ? effect.haste : this.#rushing ? RUSH.haste : 1;
  }

  /**
   * How much faster the player fires while it lasts.
   *
   * @returns What multiplies how fast their guns fire
   */
  get fireRate(): number {
    return this.#rushing ? RUSH.fireRate : 1;
  }

  /**
   * A zombie fell, charging it, but not while it lasts.
   *
   * @param round The round
   * @param worth How many kills the zombie counts for
   */
  killed(round: number, worth: number): void {
    this.feed(chargeFor(ABILITIES[this.#survivor], round, worth));
  }

  /**
   * Charges it by a share, but not while it lasts.
   *
   * @param share How much of it, from 0 to 1
   */
  feed(share: number): void {
    if (this.#running || this.#charge >= 1) {
      return;
    }

    this.#charge = Math.min(1, this.#charge + share);

    if (this.#charge >= 1) {
      this.#on.ready();
    }
  }

  /**
   * How much of it is charged.
   *
   * @returns Its charge, from 0 to 1
   */
  get charge(): number {
    return this.#charge;
  }

  /**
   *
   */
  /**
   * Charges it so far, whatever it had.
   */
  set charge(charge: number) {
    this.#charge = Math.min(1, Math.max(0, charge));
  }

  /**
   * Fills it up at once, such as in dev mode.
   */
  fill(): void {
    this.#charge = 1;
  }

  /**
   * Lets it go, if it's charged.
   *
   * @returns Whether it went off
   */
  use(): boolean {
    if (this.#charge < 1 || this.#running) {
      return false;
    }

    const { player, arsenal } = this.#needs;
    const effect = abilityEffect(ABILITIES[this.#survivor], this.#rank);
    const at = { x: player.pos.x, y: player.pos.y };

    this.#charge = 0;
    this.#on.used(effect, at);

    switch (effect.kind) {
      case "supply":
        arsenal.loadout = refillAll(arsenal.loadout);
        arsenal.bottomless = true;
        this.#run(effect, effect.seconds);
        break;

      case "slow":
        this.#run(effect, effect.seconds);
        break;

      case "rampage":
        arsenal.rage = effect.melee;
        player.shield(this.#guard(effect.guard));
        this.#run(effect, effect.seconds);
        break;

      case "ring":
        this.#run(effect, effect.rings * effect.gap, effect.gap, effect.rings);
        break;

      case "heal":
        player.shield(this.#guard(effect.guard));
        this.#on.healed(effect.share);
        this.#on.wave(at, effect.radius, 0, effect.push);
        this.#run(effect, this.#guard(effect.guard));
        break;

      case "fire":
        this.#on.wave(at, effect.radius, effect.damage * this.#walker, effect.push);
        this.#needs.horde.igniteAround(at, effect.radius, { ...effect.burn, perSecond: effect.burn.perSecond * this.#walker });
        this.rivals?.bodiesWithin(at, effect.radius).forEach(rival => this.rivals?.ignite(rival));
        break;

      case "shells":
        this.#run(effect, effect.count * effect.gap, effect.gap, effect.count);
        break;

      case "stun":
        this.#on.wave(at, effect.radius, effect.damage * this.#walker, effect.push);

        for (const zombie of this.#needs.horde.bodiesWithin(at, effect.radius)) {
          this.#needs.horde.stun(zombie, effect.seconds);
        }

        this.rivals?.bodiesWithin(at, effect.radius).forEach(rival => this.rivals?.stun(rival, effect.seconds));

        break;
    }

    return true;
  }

  /**
   * Carries on what it's doing.
   *
   * @param seconds Seconds since the last frame, by the player's clock
   * @param walker A walker's health this round, in pistol hits
   */
  update(seconds: number, walker: number): void {
    this.#walker = walker;

    const running = this.#running;

    if (!running) {
      return;
    }

    running.left -= seconds;
    running.timer -= seconds;

    while (running.count > 0 && running.timer <= 0) {
      running.count -= 1;
      running.timer += running.gap;
      this.#repeat(running.effect, running.count);
    }

    if (running.left <= 0) {
      this.#stop();
      this.#on.over();
    }
  }

  /**
   * How long it keeps the player from harm: for less in a match, where those shooting at them wait it out.
   *
   * @param seconds How long it does in a run
   * @returns How long it does here
   */
  #guard(seconds: number): number {
    return this.rivals ? Math.min(RIVAL_HARM.guard, seconds) : seconds;
  }

  /**
   * Starts what lasts or repeats a while.
   *
   * @param effect What it does
   * @param lasts How long, in seconds
   * @param gap Seconds between what repeats
   * @param count How many times it does
   */
  #run(effect: TAbilityEffect, lasts: number, gap = 0, count = 0): void {
    this.#running = { effect, left: lasts, lasts, gap, timer: 0, count };
  }

  /**
   * Ends what it was doing.
   */
  #stop(): void {
    this.#running = null;
    this.#needs.arsenal.bottomless = false;
    this.#needs.arsenal.rage = 1;
  }

  /**
   * Does what it repeats once more.
   *
   * @param effect What it does
   * @param left How many times it still will after this one
   */
  #repeat(effect: TAbilityEffect, left: number): void {
    const { player, bullets, horde, random } = this.#needs;

    if (effect.kind === "ring") {
      const from = player.bodyCenter;
      const shot = { ...PLAIN_SHOT, ...RING_SHOT, damage: effect.damage * this.#walker, color: Color.fromHex(ABILITIES[this.#survivor].color) };

      // Each ring is turned half a gap, so its bullets fly between the last one's.
      for (const way of ringOfWays(effect.bullets, (left % 2) * (Math.PI / effect.bullets))) {
        bullets.fire(from, way, shot, player.pos);
      }

      this.#on.volley(from);
    }

    if (effect.kind === "shells") {
      const target = pickOne([...horde.bodiesWithin(player.pos, effect.reach), ...this.rivals?.bodiesWithin(player.pos, effect.reach) ?? []], random);
      const angle = random() * Math.PI * 2;
      // On the crowd, or anywhere around with no one in reach.
      const about = target ? { at: target.pos, by: SHELL_SCATTER } : { at: player.pos, by: effect.reach * 0.7 };
      const reach = about.by * (0.3 + 0.7 * random());

      this.#on.shell(offset(about.at, angle, reach), { ...effect.blast, damage: effect.blast.damage * this.#walker });
    }
  }
}
