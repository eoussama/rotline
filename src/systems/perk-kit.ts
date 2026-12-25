import type { Player } from "../actors/characters/player";
import type { TPerkId } from "../content/perks";
import type { TCrit } from "../content/weapons";
import type { Arsenal } from "./arsenal";
import type { Defenses } from "./defenses";
import type { Pickups } from "./pickups";
import type { World } from "./world";

import { perkEffect } from "../content/perks";
import { addCrit } from "../core/crit";
import { CALM, coolFrenzy, feedFrenzy, frenzyRate } from "../core/frenzy";
import { perkLoadout } from "../core/perks";



/**
 * What perks change, and what the player has without any of them.
 */
export interface TPerkKitNeeds {
  readonly player: Player;
  readonly arsenal: Arsenal;
  readonly defenses: Defenses;
  readonly pickups: Pickups;
  /** The run's town, which holds the perks bought and is built afresh for each run */
  readonly world: () => World;
  /** Holds back how much stronger something makes a player, against others who may not have it */
  readonly temper: (factor: number) => number;
  /** What the survivor reloads, swings and lands critical hits at before any perk */
  readonly base: () => { readonly reload: number; readonly melee: number; readonly crit: TCrit };
}

/**
 * The perks the player bought at work: each one's rank turned into what it does to the player, the
 * weapons, the defenses and the drops. Those that answer to a moment, such as a reload or a killing
 * blow, are read here by whoever handles it.
 */
export class PerkKit {
  readonly #needs: TPerkKitNeeds;
  #frenzy = CALM;

  /**
   * Creates the kit.
   *
   * @param needs What perks change
   */
  constructor(needs: TPerkKitNeeds) {
    this.#needs = needs;
  }

  /**
   * Checks whether the player owns a perk.
   *
   * @param perk Which
   * @returns Whether they do
   */
  owns(perk: TPerkId): boolean {
    return this.#needs.world().perks.owned.has(perk);
  }

  /**
   * Gets the rank a perk is at, 1 at the least, for reading its effect.
   *
   * @param perk Which
   * @returns The rank
   */
  rank(perk: TPerkId): number {
    return Math.max(1, this.#needs.world().perks.rank(perk));
  }

  /**
   * Applies a perk just bought, or bought up a rank.
   *
   * @param perk Which
   */
  apply(perk: TPerkId): void {
    const { player, arsenal, defenses, pickups, world, base } = this.#needs;
    const rank = this.rank(perk);

    switch (perk) {
      case "quickHands":
        arsenal.reloadSpeed = base().reload / perkEffect("reload", rank);
        break;

      case "toughSkin":
        player.toughen(this.#needs.temper(perkEffect("health", rank)));
        break;

      case "fleetFoot":
        player.quicken(perkEffect("speed", rank));
        break;

      case "packMule":
        arsenal.loadout = perkLoadout(arsenal.loadout, perk, rank);
        break;

      case "heavyHitter": {
        const { knockback, damage } = perkEffect("heavy", rank);

        arsenal.knockbackBoost = knockback;
        arsenal.power = damage;
        break;
      }

      case "secondWind":
        player.secondWind = true;
        player.spare = perkEffect("secondWind", rank);
        break;

      case "footwork":
        player.footwork(perkEffect("dashes", rank));
        break;

      case "lifeline":
        player.regenerate(perkEffect("regen", rank));
        break;

      case "deadeye":
        arsenal.crit = addCrit(base().crit, perkEffect("deadeye", rank));
        break;

      case "berserker":
        arsenal.meleeBoost = base().melee * perkEffect("berserker", rank).damage;
        break;

      case "magnetism":
        pickups.reach = perkEffect("magnetism", rank).reach;
        break;

      case "tinkerer":
        arsenal.loadout = perkLoadout(arsenal.loadout, perk, rank);
        defenses.tune({ strength: perkEffect("tinkerer", rank).strength });
        break;

      case "luckyCharm":
        world().box.luck = perkEffect("luckyCharm", rank).levels;
        break;

      case "highVoltage":
        defenses.tune({ highVoltage: perkEffect("highVoltage", rank) });
        world().traps.longer = perkEffect("highVoltage", rank).cables;
        break;

      // Paid for as the player dies.
      case "bloodMoney":
        break;

      case "overwatch":

      case "razorWire":

      case "pyromaniac":

      case "buzzsaw":

      case "heavyBass":

      case "bombardier":
        defenses.tune({ [perk]: perkEffect(perk, rank) });
        break;

      // The rest work as they happen: on kills, dashes, reloads, and whoever comes along.
      case "bloodthirst":

      case "afterburner":

      case "kickback":

      case "frenzy":

      case "packLeader":
        break;
    }
  }

  /**
   * The luck the player's charm brings: how much more often power-ups drop, and how much more
   * coins are worth.
   *
   * @returns What multiplies each, 1 without the charm
   */
  get luck(): { readonly powerUps: number; readonly coins: number } {
    return this.owns("luckyCharm") ? perkEffect("luckyCharm", this.rank("luckyCharm")) : { powerUps: 1, coins: 1 };
  }

  /**
   * How much ammo a pickup gives, against its usual.
   *
   * @returns What multiplies it
   */
  get ammo(): number {
    return this.owns("magnetism") ? perkEffect("magnetism", this.rank("magnetism")).ammo : 1;
  }

  /**
   * What the player's pack is like: how many come along, how much more each takes, and how much harder it bites.
   *
   * @returns It, one and as it is without the perk
   */
  get pack(): { readonly pugs: number; readonly health: number; readonly bite: number } {
    return this.owns("packLeader") ? perkEffect("packLeader", this.rank("packLeader")) : { pugs: 1, health: 1, bite: 1 };
  }

  /**
   * How much a kill heals the player.
   *
   * @returns The health
   */
  get killHeal(): number {
    return this.owns("bloodthirst") ? perkEffect("lifesteal", this.rank("bloodthirst")) : 0;
  }

  /**
   * How much a kill with a melee weapon heals the player, on top of any kill's.
   *
   * @returns The health
   */
  get meleeHeal(): number {
    return this.owns("berserker") ? perkEffect("berserker", this.rank("berserker")).heal : 0;
  }

  /**
   * A zombie fell, feeding the player's frenzy.
   */
  killed(): void {
    if (this.owns("frenzy")) {
      this.#frenzy = feedFrenzy(this.#frenzy, perkEffect("frenzy", this.rank("frenzy")));
    }
  }

  /**
   * How much faster the guns fire for the frenzy the player is in.
   *
   * @returns What multiplies the fire rate, 1 or more
   */
  get fireRate(): number {
    return this.#frenzy.kills > 0 ? this.#needs.temper(frenzyRate(this.#frenzy, perkEffect("frenzy", this.rank("frenzy")))) : 1;
  }

  /**
   * Lets a frenzy die down.
   *
   * @param seconds Seconds since the last frame
   */
  update(seconds: number): void {
    this.#frenzy = coolFrenzy(this.#frenzy, seconds);
  }

  /**
   * Forgets every perk, for a fresh run, even one on the town as it stands: what they changed of the
   * player, the weapons and the defenses is forgotten with those.
   */
  reset(): void {
    const { pickups, world } = this.#needs;
    const { perks, box, traps } = world();

    this.#frenzy = CALM;
    perks.reset();
    box.luck = 0;
    traps.longer = 1;
    pickups.reach = 1;
  }
}
