import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TDefenseId } from "../content/defenses";
import type { TEliteKind } from "../content/elites";
import type { TExplosive } from "../content/explosives";
import type { TModId } from "../content/mods";
import type { TPerkId } from "../content/perks";
import type { TPowerUpId } from "../content/power-ups";
import type { TGunId, TUpgradeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TProgress } from "../core/progress";
import type { TScore } from "../core/scoring";
import type { TDevFlag, TDevNumber } from "../dev";
import type { TDevChoice, TDevItem, TDevTab } from "../ui/dev-panel";
import type { Ability } from "./ability";
import type { Arsenal } from "./arsenal";
import type { TCompany } from "./company";
import type { Defenses } from "./defenses";
import type { PerkKit } from "./perk-kit";
import type { TProfile } from "./seat";
import type { TStandInNeeds } from "./stand-ins";
import type { World } from "./world";


import { ARMORY } from "../content/armory";
import { DEFENSES } from "../content/defenses";
import { ELITES } from "../content/elites";
import { MILESTONES } from "../content/milestones";
import { MODIFIERS } from "../content/modifiers";
import { MODS, modsFor } from "../content/mods";
import { PERKS } from "../content/perks";
import { POWER_UPS } from "../content/power-ups";
import { GUNS, MELEE, UPGRADES } from "../content/weapons";
import { WEATHERS } from "../content/weather";
import { ZOMBIES } from "../content/zombies";
import { allDone } from "../core/armory";
import { evolveActiveGun, isMaxed, modActiveGun, ranksOf, refillAll, takeGun, updateActiveGun, upgradeActiveGun } from "../core/loadout";
import { perkRanks } from "../core/perks";
import { NO_PROGRESS } from "../core/progress";
import { changeDev, DEV, DEV_RANGES } from "../dev";
import { loadProgress } from "./saved-progress";
import { StandIns } from "./stand-ins";



/**
 * What dev mode needs of the game.
 */
export interface TDevNeeds {
  readonly player: Player;
  readonly arsenal: Arsenal;
  readonly ability: Ability;
  readonly defenses: Defenses;
  readonly perks: PerkKit;
  readonly world: () => World;
  /** Whether there's a run under way to change */
  readonly live: () => boolean;
  /** The run, for its score */
  readonly run: () => { score: TScore };
  /** The round it's at */
  readonly round: () => number;
  /** What the player keeps from run to run, for as long as the page is open */
  readonly progress: () => TProgress;
  readonly keep: (progress: TProgress) => void;
  /** Goes on from the start of a round, with nothing of the one before left */
  readonly jump: (round: number) => void;
  /** Rolls the round's modifier again, now that another was asked for */
  readonly recast: () => void;
  /** Takes every zombie away, and the rest of the round's with them if it's to be over */
  readonly clear: (over: boolean) => void;
  readonly send: (kind: TZombieKind, elite: TNullable<TEliteKind>) => void;
  readonly powerUp: (id: TPowerUpId) => void;
  /** Sets a defense down by the player, so many quarter turns around them */
  readonly deploy: (id: TDefenseId, turn: number) => void;
  /** Turns the sky to the weather asked for */
  readonly weather: () => void;
  /** Opens what walls can be made of, as asked for */
  readonly walls: () => void;
  /** Tells the guide which tips to show, as asked for */
  readonly tips: () => void;
  /** Puts the player back on ground they can stand on */
  readonly unstick: () => void;
  readonly openDoors: () => void;
  /** Fits every part of the boat, where there is one */
  readonly fitBoat: () => void;
  /** Starts over, in the town a seed grows, or the same one again for `null` */
  readonly restart: (seed: TNullable<string>) => void;
  /** Has the nearest of the others go down */
  readonly fell: () => void;
  /** What the others who play along by themselves need */
  readonly standIns: TStandInNeeds;
}

/**
 * What a pick that leaves things as usual goes by.
 */
const USUAL = "";

/**
 * The most health and points there's any use setting.
 */
const MOST = { health: 100_000, points: 100_000_000, sent: 50, carried: 99 } as const;

/**
 * Lists what a catalog has, by id.
 *
 * @param catalog The catalog
 * @returns Its things, to pick from
 */
function listed(catalog: Readonly<Record<string, { readonly name: string }>>): readonly TDevChoice[] {
  return Object.entries(catalog).map(([id, { name }]) => ({ id, name }));
}

/**
 * Adds something to a list, or takes it off if it's on it.
 *
 * @param list The list
 * @param id What
 * @returns The new list
 */
function flipped<T>(list: readonly T[], id: T): readonly T[] {
  return list.includes(id) ? list.filter(other => other !== id) : [...list, id];
}

/**
 * Dev mode at work, only ever loaded with `?dev` in the page address: what its options do to a run as it
 * starts and as it's played, and everything its panel lists.
 */
export class DevMode {
  readonly #needs: TDevNeeds;
  /** The most points had in hand this run while rich, which they never fall below */
  #held = 0;
  /** What the panel sends next */
  #sent: { readonly kind: TZombieKind; readonly elite: TNullable<TEliteKind>; readonly count: number } = { kind: "walker", elite: null, count: 1 };

  /**
   * Readies it.
   *
   * @param needs What it needs of the game
   */
  constructor(needs: TDevNeeds) {
    this.#needs = needs;
  }

  /**
   * Gives the player what every run is to start with.
   */
  begin(): void {
    const { player, arsenal, defenses, deploy } = this.#needs;
    const { gun, melee, ammo, perks, hold } = DEV.options;

    this.#held = 0;

    if (melee) {
      arsenal.loadout = { ...arsenal.loadout, melee };
    }

    if (gun) {
      arsenal.loadout = takeGun(arsenal.loadout, gun);
    }

    this.#fitMods();

    for (const [perk, rank] of Object.entries(perks) as [TPerkId, number][]) {
      this.#own(perk, rank);
    }

    DEV.options.defenses.forEach((id, turn) => deploy(id, turn));

    if (hold && !player.dead) {
      defenses.hold(hold);
    }

    if (ammo) {
      arsenal.loadout = refillAll(arsenal.loadout);
    }
  }

  /**
   * Who plays along with the next run.
   *
   * @param like What the player brings to it
   * @returns The others, or `null` with none
   */
  company(like: TProfile): TNullable<TCompany> {
    const { players } = DEV.options;

    return players > 1 ? new StandIns(this.#needs.standIns, players - 1, like) : null;
  }

  /**
   * Keeps up what never runs out, a frame at a time.
   */
  update(): void {
    const { ability, arsenal, run } = this.#needs;
    const { rich, ammo, ability: charged } = DEV.options;
    const now = run();

    // Whatever's paid is back before anyone sees it gone, and what comes in goes on top.
    this.#held = rich ? Math.max(MOST.points, this.#held, now.score.score) : 0;

    if (rich && now.score.score < this.#held) {
      now.score = { ...now.score, score: this.#held };
    }

    if (ammo) {
      arsenal.loadout = { ...arsenal.loadout, explosives: arsenal.loadout.pouch };
    }

    if (charged && ability.view.left === 0) {
      ability.fill();
    }
  }

  /**
   * Everything the panel lists.
   *
   * @returns Its tabs
   */
  get tabs(): readonly TDevTab[] {
    return [
      { name: "You", items: this.#you },
      { name: "Money", items: this.#money },
      { name: "Weapons", items: this.#weapons },
      { name: "Perks", items: this.#perks },
      { name: "Zombies", items: this.#zombies },
      { name: "Town", items: this.#town },
      { name: "Others", items: this.#others },
    ];
  }

  /**
   * What there is to change about the player.
   *
   * @returns The lines
   */
  get #you(): readonly TDevItem[] {
    const { player, powerUp, unstick } = this.#needs;
    const setHealth = (current: number, max = player.health.max): void => {
      player.health = { ...player.health, current: Math.min(current, max), max };
    };

    return [
      this.#toggle("invincible", "Invincible", "Nothing hurts you"),
      this.#toggle("noclip", "Noclip", "Walk through everything", unstick),
      this.#number("speed", "Walking speed", "Times the usual"),
      this.#number("time", "Game speed", "Times the usual"),
      { kind: "number", label: "Health", live: true, value: () => Math.ceil(player.health.current), set: setHealth, least: 1, most: MOST.health, step: 10 },
      { kind: "number", label: "Most health", live: true, value: () => Math.ceil(player.health.max), set: max => setHealth(player.health.current, max), least: 1, most: MOST.health, step: 50 },
      this.#toggle("ability", "Ability always charged"),
      {
        kind: "buttons",
        label: "Right now",
        live: true,
        buttons: [
          { name: "Heal", use: () => setHealth(player.health.max) },
          { name: "Nearly dead", use: () => setHealth(1) },
          { name: "Die", use: () => setHealth(0) },
        ],
      },
      { kind: "buttons", label: "Power-ups", live: true, buttons: listed(POWER_UPS).map(({ id, name }) => ({ name, use: () => powerUp(id as TPowerUpId) })) },
    ];
  }

  /**
   * What there is to change about points and what they unlock.
   *
   * @returns The lines
   */
  get #money(): readonly TDevItem[] {
    const { run, progress, keep } = this.#needs;

    return [
      this.#toggle("rich", "Rich", "The most points there are, however many you spend"),
      {
        kind: "number",
        label: "Points in hand",
        live: true,
        value: () => run().score.score,
        set: (points) => {
          const now = run();

          now.score = { ...now.score, score: points };
        },
        least: 0,
        most: MOST.points,
        step: 1000,
      },
      { kind: "number", label: "Bank", note: "For the Armory", value: () => progress().bank, set: bank => keep({ ...progress(), bank }), least: 0, most: MOST.points, step: 5000 },
      {
        kind: "buttons",
        label: "Unlocks",
        note: "Armory and milestones, from the next run on",
        buttons: [
          { name: "Everything", use: () => keep({ ...progress(), bought: ARMORY.map(({ key }) => key), milestones: MILESTONES.map(({ id }) => id) }) },
          { name: "All the Armory asks for", use: () => keep({ ...progress(), done: allDone() }) },
          { name: "Nothing, like a new player", use: () => keep(NO_PROGRESS) },
          { name: "What I really have", use: () => keep(loadProgress()) },
        ],
      },
    ];
  }

  /**
   * What there is to change about weapons.
   *
   * @returns The lines
   */
  get #weapons(): readonly TDevItem[] {
    const { arsenal, live } = this.#needs;
    // What's in hand, or will be once a run starts, and what's on it.
    const held = (): TGunId => (live() ? arsenal.gun.id : DEV.options.gun ?? arsenal.gun.id);
    const modded = (): readonly TModId[] => (live() ? arsenal.gun.mods : DEV.options.mods);

    return [
      this.#pick("Gun", GUNS, () => DEV.options.gun, (gun) => {
        changeDev({ gun });

        if (live() && gun) {
          arsenal.loadout = takeGun(arsenal.loadout, gun);
          this.#fitMods();
        }
      }),
      this.#pick("Melee", MELEE, () => DEV.options.melee, (melee) => {
        changeDev({ melee });

        if (live() && melee) {
          arsenal.loadout = { ...arsenal.loadout, melee };
        }
      }),
      this.#toggle("ammo", "Ammo never runs out", undefined, () => (arsenal.loadout = refillAll(arsenal.loadout))),
      { kind: "buttons", label: "Gun in hand", live: true, buttons: [{ name: "Fill ammo", use: () => (arsenal.loadout = refillAll(arsenal.loadout)) }, { name: "Evolve", use: () => (arsenal.loadout = evolveActiveGun(arsenal.loadout)) }] },
      this.#carried("grenade", "Grenades"),
      this.#carried("mine", "Sensor bombs"),
      {
        kind: "chips",
        label: "Mods",
        chips: () => modsFor(GUNS[held()]).map(id => ({ id, name: MODS[id].name, on: modded().includes(id) })),
        press: (id) => {
          const mod = id as TModId;
          const others = DEV.options.mods.filter(other => other !== mod);

          if (!modded().includes(mod)) {
            changeDev({ mods: [...others, mod] });

            if (live()) {
              this.#fitMods();
            }
          }
          else {
            changeDev({ mods: others });
            arsenal.loadout = updateActiveGun(arsenal.loadout, gun => ({ ...gun, mods: gun.mods.filter(other => other !== mod) }));
          }
        },
      },
      {
        kind: "chips",
        label: "Upgrades",
        note: "Each press is a rank more",
        live: true,
        chips: () => {
          const ranks = ranksOf(arsenal.gun.upgrades);

          return GUNS[arsenal.gun.id].upgrades.map(id => ({ id, name: UPGRADES[id].name, on: ranks[id] > 0, aside: ranks[id] > 0 ? String(ranks[id]) : "" }));
        },
        press: (id) => {
          const upgrade = id as TUpgradeId;

          if (!isMaxed(upgrade, ranksOf(arsenal.gun.upgrades)[upgrade])) {
            arsenal.loadout = upgradeActiveGun(arsenal.loadout, upgrade);
          }
        },
      },
    ];
  }

  /**
   * What there is to change about perks.
   *
   * @returns The lines
   */
  get #perks(): readonly TDevItem[] {
    const { live, world } = this.#needs;
    const ids = Object.keys(PERKS) as TPerkId[];
    const kept = (perk: TPerkId): number => DEV.options.perks[perk] ?? 0;
    const rankOf = (perk: TPerkId): number => (live() ? world().perks.rank(perk) : kept(perk));
    const own = (wanted: (perk: TPerkId) => number): void => {
      changeDev({ perks: Object.fromEntries(ids.map(perk => [perk, wanted(perk)] as const).filter(([, rank]) => rank > 0)) });

      if (live()) {
        ids.forEach(perk => this.#own(perk, kept(perk)));
      }
    };
    // One rank more, or past the last none, or that last one again.
    const next = (perk: TPerkId): number => (rankOf(perk) < perkRanks(perk) ? rankOf(perk) + 1 : kept(perk) > 0 ? 0 : perkRanks(perk));

    return [
      {
        kind: "chips",
        label: "Perks",
        note: "Each press is a rank more, and none after the last. One taken away is gone from the next run on",
        chips: () => ids.map(id => ({ id, name: PERKS[id].name, on: rankOf(id) > 0, aside: rankOf(id) === 0 ? "" : kept(id) === 0 ? "this run only" : `${rankOf(id)}/${perkRanks(id)}` })),
        press: id => own(perk => (perk === id ? next(perk) : kept(perk))),
      },
      { kind: "buttons", label: "All of them", buttons: [{ name: "At their best", use: () => own(perkRanks) }, { name: "None", use: () => own(() => 0) }] },
    ];
  }

  /**
   * What there is to change about rounds and who comes.
   *
   * @returns The lines
   */
  get #zombies(): readonly TDevItem[] {
    const { round: now, jump, recast, clear, send } = this.#needs;
    const { least, most, step } = DEV_RANGES.round;

    return [
      { kind: "number", label: "Round", note: "Goes there now", live: true, value: now, set: round => jump(Math.round(round)), least, most, step },
      this.#number("round", "Runs start at round"),
      this.#toggle("endless", "Endless", "No rounds, zombies without end"),
      this.#number("zombies", "Zombies kept up", "While endless"),
      this.#pick("Modifier", MODIFIERS, () => DEV.options.modifier, (modifier) => {
        changeDev({ modifier });
        recast();
      }),
      { kind: "buttons", label: "Right now", live: true, buttons: [{ name: "Take them away", use: () => clear(false) }, { name: "End the round", use: () => clear(true) }] },
      this.#chips("kinds", "Only these come", ZOMBIES),
      { kind: "pick", label: "Send a", live: true, choices: listed(ZOMBIES), picked: () => this.#sent.kind, pick: kind => (this.#sent = { ...this.#sent, kind: kind as TZombieKind }) },
      { ...this.#pick<TEliteKind>("Elite", ELITES, () => this.#sent.elite, elite => (this.#sent = { ...this.#sent, elite }), "No"), live: true },
      { kind: "number", label: "How many", live: true, value: () => this.#sent.count, set: count => (this.#sent = { ...this.#sent, count: Math.round(count) }), least: 1, most: MOST.sent, step: 1 },
      {
        kind: "buttons",
        label: "Send them",
        live: true,
        buttons: [{ name: "Now", use: () => Array.from({ length: this.#sent.count }, () => send(this.#sent.kind, this.#sent.elite)) }],
      },
    ];
  }

  /**
   * Others who play along by themselves.
   *
   * @returns The items
   */
  get #others(): readonly TDevItem[] {
    return [
      this.#number("players", "Players", "From the next run on. The others play by themselves"),
      { kind: "buttons", label: "Right now", live: true, buttons: [{ name: "One goes down", use: this.#needs.fell }] },
    ];
  }

  /**
   * What there is to change about the town.
   *
   * @returns The lines
   */
  get #town(): readonly TDevItem[] {
    const { defenses, live, deploy, weather, walls, tips, openDoors, fitBoat, restart } = this.#needs;

    return [
      this.#pick("Weather", Object.fromEntries(Object.keys(WEATHERS).map(id => [id, { name: id }])) as Record<keyof typeof WEATHERS, { name: string }>, () => DEV.options.weather, (id) => {
        changeDev({ weather: id });
        weather();
      }),
      { kind: "text", label: "Seed", hint: "Such as rot", action: "Build", use: restart },
      this.#toggle("build", "Every wall and gate", "Open to build with", walls),
      this.#toggle("drive", "Every car", "Open to drive"),
      this.#toggle("tips", "Every tip", "Shown again, as to a new player", tips),
      this.#chips("defenses", "Defenses around you", DEFENSES, (id) => {
        if (live()) {
          deploy(id, DEV.options.defenses.length - 1);
        }
      }),
      this.#pick("Defense in your hands", DEFENSES, () => DEV.options.hold, (hold) => {
        changeDev({ hold });

        if (live() && hold) {
          defenses.hold(hold);
        }
      }, "None"),
      { kind: "buttons", label: "Right now", live: true, buttons: [{ name: "Open every door", use: openDoors }, { name: "Fit the boat", use: fitBoat }, { name: "Start over", use: () => restart(null) }] },
    ];
  }

  /**
   * Builds the line of an option that's on or off.
   *
   * @param key The option
   * @param label What it's called
   * @param note What it does
   * @param changed Told once it's changed, for what isn't looked up every frame
   * @returns The line
   */
  #toggle(key: TDevFlag, label: string, note?: string, changed?: () => void): TDevItem {
    return {
      kind: "toggle",
      label,
      note,
      on: () => DEV.options[key],
      set: (on) => {
        changeDev({ [key]: on });
        changed?.();
      },
    };
  }

  /**
   * Builds the line of an option that's a number.
   *
   * @param key The option
   * @param label What it's called
   * @param note What it does
   * @returns The line
   */
  #number(key: TDevNumber, label: string, note?: string): TDevItem {
    return { kind: "number", label, note, value: () => DEV.options[key], set: value => changeDev({ [key]: value }), ...DEV_RANGES[key] };
  }

  /**
   * Builds a line that picks one thing, or leaves it as usual.
   *
   * @param label What it's for
   * @param catalog What there is to pick from
   * @param picked The one picked, or `null`
   * @param pick Picks one, or none
   * @param usual What picking none is called
   * @returns The line
   */
  #pick<T extends string>(label: string, catalog: Readonly<Record<T, { readonly name: string }>>, picked: () => TNullable<T>, pick: (id: TNullable<T>) => void, usual = "As usual"): TDevItem {
    return { kind: "pick", label, choices: [{ id: USUAL, name: usual }, ...listed(catalog)], picked: () => picked() ?? USUAL, pick: id => pick(id === USUAL ? null : id as T) };
  }

  /**
   * Builds a line for an option that's several things.
   *
   * @param key The option
   * @param label What it's for
   * @param catalog What there is to pick from
   * @param added Told what's put on it
   * @returns The line
   */
  #chips<K extends "kinds" | "defenses">(key: K, label: string, catalog: Readonly<Record<string, { readonly name: string }>>, added?: (id: (typeof DEV.options)[K][number]) => void): TDevItem {
    const list = (): readonly string[] => DEV.options[key];

    return {
      kind: "chips",
      label,
      chips: () => listed(catalog).map(choice => ({ ...choice, on: list().includes(choice.id) })),
      press: (id) => {
        changeDev({ [key]: flipped(list(), id) });

        if (list().includes(id)) {
          added?.(id as (typeof DEV.options)[K][number]);
        }
      },
    };
  }

  /**
   * Builds the line of an explosive carried, still locked or not.
   *
   * @param kind Which
   * @param label What it's called
   * @returns The line
   */
  #carried(kind: TExplosive, label: string): TDevItem {
    const { arsenal } = this.#needs;

    return {
      kind: "number",
      label,
      live: true,
      value: () => arsenal.loadout.explosives[kind],
      set: (count) => {
        const { explosives, pouch } = arsenal.loadout;
        const carried = Math.round(count);

        arsenal.loadout = { ...arsenal.loadout, explosives: { ...explosives, [kind]: carried }, pouch: { ...pouch, [kind]: Math.max(pouch[kind], carried) } };
      },
      least: 0,
      most: MOST.carried,
      step: 1,
    };
  }

  /**
   * Fits the gun in hand with the mods asked for that it takes and hasn't yet.
   */
  #fitMods(): void {
    const { arsenal } = this.#needs;
    const { id, mods } = arsenal.gun;

    for (const mod of modsFor(GUNS[id]).filter(fitting => DEV.options.mods.includes(fitting) && !mods.includes(fitting))) {
      arsenal.loadout = modActiveGun(arsenal.loadout, mod);
    }
  }

  /**
   * Has the player own a perk, rank by rank up to one, as if bought.
   *
   * @param perk Which
   * @param rank The rank
   */
  #own(perk: TPerkId, rank: number): void {
    const { perks, world } = this.#needs;

    while (world().perks.rank(perk) < rank) {
      world().perks.buy(perk);
      perks.apply(perk);
    }
  }
}
