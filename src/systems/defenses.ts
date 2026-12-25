import type { TNullable } from "@eoussama/core";
import type { Actor, Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { Zombie } from "../actors/characters/zombie";
import type { TDefenseId } from "../content/defenses";
import type { TBlast } from "../content/weapons";
import type { TLedgerSection } from "../core/ledger";
import type { TBlockReason, TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { Color } from "excalibur";

import { PLAIN_SHOT } from "../actors/bullet";
import { WEAR_STAGES } from "../art/wear";
import { DEFENSE_RULES, DEFENSES } from "../content/defenses";
import { setDownSpots, SHAKE, shakeSway } from "../core/carry";
import { footprint, pickTarget, spikesReach, thickest, wornStage } from "../core/defenses";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { MOST_SEATS, PerSeat } from "../core/turn";
import { boxesOverlap, distance, normalize, offset, sub } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";
import { DefenseView, standingDepth, turns } from "./defense-view";



/**
 * What defenses tell the scene, for shots, sound and effects.
 */
export interface TDefenseListeners {
  /** A turret fired: from where, which way, what its shot carries, and where it stands */
  readonly fire: (from: TVec, direction: TVec, shot: TShot, feet: TVec) => void;
  /** A tesla coil's bolt leapt from one point to the next */
  readonly zap: (from: TVec, to: TVec) => void;
  /** A boombox thumped */
  readonly thump: (at: TVec) => void;
  /** A mortar lobbed a shell: from where, to where, how long it flies, how high, and its burst */
  readonly lob: (from: TVec, to: TVec, seconds: number, peak: number, blast: TBlast) => void;
  /** A boombox blew up */
  readonly burst: (at: TVec, blast: TBlast) => void;
  /** A flame vent burst: where, and how far its flames reach */
  readonly vent: (at: TVec, radius: number) => void;
  /** A spike strip or blade trap bit into the zombies in reach */
  readonly bite: (at: TVec) => void;
  /** A defense took a blow, or a turn for the worse */
  readonly dented: (at: TVec) => void;
  /** A defense wore out and fell apart */
  readonly worn: (at: TVec, id: TDefenseId) => void;
}

/**
 * A placed defense in reach of the player, to pick up and move.
 */
export interface TDefenseInReach {
  readonly offer: TOffer;
  readonly distance: number;
  readonly view: Actor;
  readonly device: TDevice;
}

/**
 * A defense set down in the town.
 */
export interface TDevice {
  /** What tells it from every other one set down this run */
  readonly key: number;
  readonly id: TDefenseId;
  readonly at: TVec;
  /** The seat of whoever set it down, whose perks help it and whose kills are its kills */
  readonly owner: number;
  readonly view: DefenseView;
  /** Multiplies its damage, by the round it was set down in */
  readonly strength: number;
  /** How much use it has left */
  wear: number;
  /** How worn it looks */
  stage: number;
  /** Seconds before it acts again */
  cooldown: number;
  /** Seconds it still looks lit: a vent burning, a coil arcing, a boombox on the beat */
  lit: number;
  /** How many times it lit up */
  flashes: number;
  /** Seconds it still shakes from a blow */
  shaking: number;
  /** Which way its top points, or how far its blades have spun, by frame */
  aim: number;
  /** Whether it was set down turned a quarter turn */
  readonly turned: boolean;
}

/**
 * What's true of a defense set down, which everyone who plays along must agree on. Blades spin by themselves.
 */
type TDeviceState = Pick<TDevice, "id" | "at" | "owner" | "strength" | "turned" | "stage" | "flashes" | "aim">;

/**
 * A defense in the player's hands: bought, or picked up to move, and shown faintly where it would
 * go.
 */
interface THeld {
  readonly id: TDefenseId;
  readonly wear: number;
  readonly view: DefenseView;
  readonly ghost: DefenseView;
  /** Whether it's turned a quarter turn */
  readonly turned: boolean;
  /** Where it would go, or `null` with no room ahead */
  spot: TNullable<TVec>;
}

/**
 * What perks make of defenses: how much stronger and longer lasting they all are, and what each
 * kind's own perk changes.
 */
export interface TDefenseTuning {
  readonly strength: number;
  /** Multiplies how much use each has in it */
  readonly lasting: number;
  readonly overwatch: { readonly rate: number; readonly pierce: number; readonly range: number };
  readonly razorWire: { readonly damage: number; readonly slow: number };
  readonly pyromaniac: { readonly radius: number; readonly burn: number; readonly rest: number };
  readonly buzzsaw: { readonly reach: number; readonly damage: number };
  readonly highVoltage: { readonly leaps: number; readonly damage: number };
  readonly heavyBass: { readonly reach: number; readonly blast: number; readonly damage: number };
  readonly bombardier: { readonly shells: number; readonly blast: number };
}

/**
 * Defenses with no perk to help them.
 */
export const PLAIN_TUNING: TDefenseTuning = {
  strength: 1,
  lasting: 1,
  overwatch: { rate: 1, pierce: 0, range: 1 },
  razorWire: { damage: 1, slow: 1 - DEFENSE_RULES.spikes.slow.slow },
  pyromaniac: { radius: 1, burn: 1, rest: 1 },
  buzzsaw: { reach: 1, damage: 1 },
  highVoltage: { leaps: 0, damage: 1 },
  heavyBass: { reach: 1, blast: 1, damage: 1 },
  bombardier: { shells: 1, blast: 1 },
};

/**
 * The ground each defense takes, which no wall, prop or other defense may share.
 */
const FOOTPRINTS: Readonly<Record<TDefenseId, { readonly width: number; readonly depth: number }>> = {
  turret: { width: 18, depth: 12 },
  spikes: { width: DEFENSE_RULES.spikes.width, depth: DEFENSE_RULES.spikes.depth },
  vent: { width: 22, depth: 14 },
  blades: { width: 20, depth: 14 },
  tesla: { width: 18, depth: 13 },
  boombox: { width: 24, depth: 12 },
  mortar: { width: 24, depth: 16 },
};

/**
 * How far in front of the player a defense is set down.
 */
const PLACE_REACH = 30;

/**
 * How opaque the spot a held defense would go to shows it.
 */
const GHOST_OPACITY = 0.35;

/**
 * How many of its frames a blade trap's blades spin through each second.
 */
const BLADE_SPIN = 34;

/**
 * Seconds each kind looks lit once it goes off: a vent's grate glowing, a coil arcing, and a
 * boombox's cones out on the beat.
 */
const LIT_SECONDS = { vent: 0.6, tesla: 0.18, boombox: 0.14 } as const;

/**
 * What a defense's own blast does to a player standing right on it, in health.
 */
const OWN_BLAST = 10;

/**
 * How high a mortar's shells arc, in world units.
 */
const SHELL_ARC = 150;

/**
 * How high up a coil its bolts leave from, in world units.
 */
const COIL_TOP = 26;

/**
 * Seconds a defense that found nothing to shoot waits before it looks again.
 */
const LOOK_AGAIN = 0.1;

/**
 * How far around a spike strip or a blade trap to look for what it might reach, in world units.
 */
const SHRED_REACH = 90;

/**
 * A turret's tracers: warm brass.
 */
const TRACER = Color.fromHex("#ffc75a");

/**
 * Defenses the player sets down: sentry turrets that shoot what they see, spike strips that shred
 * and slow, flame vents that burst when stepped on, blade traps that shred all around, tesla coils
 * whose bolts leap through a crowd, boomboxes that lure it in and blow up, and mortars that shell it
 * from afar. Bought at a supply crate, each comes into the player's hands to set down where they like, and can be
 * picked up and moved again. Each works on its own, wearing down with what it deals and with the
 * blows zombies land on it, until it breaks.
 */
export class Defenses {
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #turn: Turn;
  readonly #on: TDefenseListeners;
  #devices: TDevice[] = [];

  /**
   * How many defenses were set down so far.
   */
  #count = 0;
  /** What each player has in their hands, and what their perks make of theirs */
  readonly #hands: PerSeat<TNullable<THeld>>;
  readonly #tunings: PerSeat<TDefenseTuning>;

  /**
   * Readies the defenses.
   *
   * @param scene The scene they're drawn in
   * @param level The level, whose walls block a turret's sight and where defenses go
   * @param turn Whose turn it is
   * @param on What to call as they work, each in the turn of whoever set it down
   */
  constructor(scene: Scene, level: Level, turn: Turn, on: TDefenseListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#turn = turn;
    this.#on = on;
    this.#hands = new PerSeat(turn, () => null);
    this.#tunings = new PerSeat(turn, () => PLAIN_TUNING);
  }

  /**
   * The defense in the player's hands.
   *
   * @returns It, or `null`
   */
  get #held(): TNullable<THeld> {
    return this.#hands.now;
  }

  /**
   * What the player's perks make of their defenses.
   *
   * @returns What
   */
  get #tuning(): TDefenseTuning {
    return this.#tunings.now;
  }

  /**
   * Every defense set down.
   */
  readonly ledger: TLedgerSection = ledgerSection<TDeviceState, number>({
    list: () => this.#devices.map(({ key, id, at, owner, strength, turned, stage, flashes, aim, wear }) => [key, { id, at, owner, strength, turned, stage, flashes, aim: id === "blades" ? 0 : Math.floor(aim) }, wear]),
    put: (key, state, wear) => {
      this.#make(Number(key), state, wear);

      return true;
    },
    drop: (key) => {
      const device = this.#devices.find(other => other.key === key);

      this.#devices = this.#devices.filter(other => other !== device);
      device?.view.remove();
    },
  });

  /**
   * What each player has in their hands to set down.
   */
  readonly inHands: TLedgerSection = ledgerSection<Pick<THeld, "id" | "turned">, number>({
    list: () => Array.from({ length: MOST_SEATS }, (_, seat) => this.#hands.of(seat)).flatMap((held, seat) => (held ? [[seat, { id: held.id, turned: held.turned }, held.wear] as const] : [])),
    put: (seat, { id, turned }, wear) => {
      this.#turn.as(Number(seat), () => this.hold(id, wear, turned));

      return true;
    },
    drop: seat => this.#turn.as(Number(seat), () => this.#letGo()),
  });

  /**
   * Has a defense stand as it does on another device.
   *
   * @param key What tells it from the others
   * @param state What's true of it there
   * @param wear How much use it has left
   */
  #make(key: number, state: TDeviceState, wear: number): void {
    const { id, at, owner, strength, turned, stage, flashes, aim } = state;
    const device = this.#devices.find(other => other.key === key) ?? this.#turn.as(owner, () => this.#stand(key, id, at, strength, wear, turned));

    if (flashes > device.flashes && id in LIT_SECONDS) {
      device.lit = LIT_SECONDS[id as keyof typeof LIT_SECONDS];
    }

    if (stage > device.stage) {
      device.shaking = SHAKE.seconds;
    }

    Object.assign(device, { wear, stage, flashes, aim: id === "blades" ? device.aim : aim });
    this.#dress(device);
  }

  /**
   * Makes the player's defenses better, those set down already too, such as with a perk bought.
   *
   * @param tuning What changes
   */
  tune(tuning: Partial<TDefenseTuning>): void {
    this.#tunings.now = { ...this.#tuning, ...tuning };
  }

  /**
   * Checks whether a defense still stands, neither broken nor picked up.
   *
   * @param device The defense
   * @returns Whether it does
   */
  stands(device: TDevice): boolean {
    return device.wear > 0 && this.#devices.includes(device);
  }

  /**
   * How far off a boombox is heard.
   *
   * @returns The distance, in world units
   */
  get #heard(): number {
    return DEFENSE_RULES.boombox.reach * this.#tuning.heavyBass.reach;
  }

  /**
   * The defense in the player's hands.
   *
   * @returns Which, or `null` with nothing held
   */
  get held(): TNullable<TDefenseId> {
    return this.#held?.id ?? null;
  }

  /**
   * What the prompt offers while a defense is held: setting it down, if there's room ahead.
   *
   * @returns The offer, or `null` with nothing held
   */
  get heldOffer(): TNullable<TOffer> {
    const held = this.#held;

    return held ? { ...offer("setDown", t("Place {name}", { name: DEFENSES[held.id].name }), isDefined(held.spot) ? null : "noRoom"), turns: turns(held.id) } : null;
  }

  /**
   * Puts a defense in the player's hands, such as one just bought.
   *
   * @param id Which
   * @param wear How much use it has left, all of it for a new one
   * @param turned Whether it's turned a quarter turn
   */
  hold(id: TDefenseId, wear: number = DEFENSES[id].wear, turned = false): void {
    this.#letGo();

    const stage = wornStage(wear, DEFENSES[id].wear, WEAR_STAGES);
    const view = new DefenseView(this.#scene, id, turned, stage, SETTINGS.carry.held.opacity);
    const ghost = new DefenseView(this.#scene, id, turned, stage, GHOST_OPACITY);

    this.#hands.now = { id, wear, view, ghost, turned, spot: null };
  }

  /**
   * Turns the defense in the player's hands a quarter turn, for those that lie one way along the
   * ground, such as a spike strip.
   *
   * @returns Whether it turned
   */
  turn(): boolean {
    const held = this.#held;

    if (!held || !turns(held.id)) {
      return false;
    }

    this.hold(held.id, held.wear, !held.turned);

    return true;
  }

  /**
   * Finds the nearest defense set down that the player can pick up, while their hands are free.
   *
   * @param feet Where the player stands
   * @param range How far they reach
   * @returns It, or `null`
   */
  nearest(feet: TVec, range: number): TNullable<TDefenseInReach> {
    let best: TNullable<TDefenseInReach> = null;

    for (const device of this.#devices) {
      const gap = distance(feet, device.at);

      if (gap <= range && (!best || gap < best.distance)) {
        best = { offer: offer("pickUp", t("Pick up {name}", { name: DEFENSES[device.id].name }), null), distance: gap, view: device.view.base, device };
      }
    }

    return best;
  }

  /**
   * Picks a defense up to move it, as worn as it is.
   *
   * @param device The defense
   */
  pickUp(device: TDevice): void {
    this.#devices = this.#devices.filter(other => other !== device);
    device.view.remove();
    this.hold(device.id, device.wear, device.turned);
  }

  /**
   * Holds the defense in the player's hands over their head, and shows where it would go: the
   * nearest clear spot ahead of them.
   *
   * @param feet Where the player stands
   * @param hands The top of the player's raised hands, which it rests on
   * @param depth How far forward the player is drawn
   * @param facing The way they face
   * @param others Other ground it mustn't go on, such as stands
   */
  carry(feet: TVec, hands: TVec, depth: number, facing: TVec, others: readonly TBox[]): void {
    const held = this.#held;

    if (!held) {
      return;
    }

    held.view.raise(hands, SETTINGS.carry.held.sink, depth + 0.001);
    held.spot = setDownSpots(feet, facing, PLACE_REACH).find(spot => this.#fits(held.id, spot, others, held.turned)) ?? null;
    // Only whoever holds it is shown where it would go.
    held.ghost.reveal(isDefined(held.spot) && this.#turn.mine);

    if (held.spot) {
      held.ghost.stand(held.spot, standingDepth(held.id, held.spot));
    }
  }

  /**
   * Sets the held defense down where it's shown, as strong as the round's zombies are tough.
   *
   * @param strength Multiplies its damage
   * @returns Where it went, or `null` with nothing held or no room
   */
  place(strength: number): TNullable<TVec> {
    const held = this.#held;

    if (!held?.spot) {
      return null;
    }

    const at = held.spot;

    this.#letGo();
    this.deploy(held.id, at, strength, held.wear, held.turned);

    return at;
  }

  /**
   * Lets the held defense fall where it would go, or else where the player stands, such as when
   * they die.
   *
   * @param feet Where the player stands
   * @param strength Multiplies its damage
   */
  drop(feet: TVec, strength: number): void {
    const held = this.#held;

    if (held && !this.place(strength)) {
      this.#letGo();
      this.deploy(held.id, feet, strength, held.wear, held.turned);
    }
  }

  /**
   * Sets a defense down.
   *
   * @param id Which
   * @param at Where it stands
   * @param strength Multiplies its damage, such as by the round's zombie health
   * @param wear How much use it has left, all of it for a new one
   * @param turned Whether it's turned a quarter turn
   */
  deploy(id: TDefenseId, at: TVec, strength: number, wear: number = DEFENSES[id].wear, turned = false): void {
    this.#stand(this.#count, id, at, strength, wear, turned);
  }

  /**
   * Sets a defense down under what tells it from the others.
   *
   * @param key What does
   * @param id Which defense
   * @param at Where it stands
   * @param strength Multiplies its damage
   * @param wear How much use it has left
   * @param turned Whether it's turned a quarter turn
   * @returns The defense
   */
  #stand(key: number, id: TDefenseId, at: TVec, strength: number, wear: number, turned: boolean): TDevice {
    const stage = wornStage(wear, DEFENSES[id].wear, WEAR_STAGES);
    const view = new DefenseView(this.#scene, id, turned, stage);

    view.stand(at, standingDepth(id, at));

    const device: TDevice = { key, id, at: { x: at.x, y: at.y }, owner: this.#turn.seat, view, strength, wear, stage, cooldown: 0, lit: 0, flashes: 0, shaking: 0, aim: view.aimFor(Math.PI / 2), turned };

    this.#count = Math.max(this.#count, key + 1);
    this.#devices.push(device);

    return device;
  }

  /**
   * Checks whether a defense set down stands on some ground.
   *
   * @param box The ground
   * @returns Whether one does
   */
  covers(box: TBox): boolean {
    return this.#devices.some(device => boxesOverlap(box, footprint(device.at, lying(FOOTPRINTS[device.id], device.turned))));
  }

  /**
   * Lists the defenses set down around a point, such as for a zombie to turn on.
   *
   * @param at The point
   * @param reach How far from it a defense's middle can be
   * @returns The defenses
   */
  near(at: TVec, reach: number): TDevice[] {
    return this.#devices.filter(device => device.wear > 0 && distance(device.at, at) <= reach);
  }

  /**
   * Lands a zombie's blows on a defense: it shakes, and wears down toward breaking.
   *
   * @param device The defense
   * @param blows How hard, in a walker's blows
   */
  strike(device: TDevice, blows: number): void {
    // How much it takes is for whoever runs the game to say.
    if (this.#turn.follows) {
      return;
    }

    const { wear, toughness } = DEFENSES[device.id];

    this.#use(device, wear * blows / toughness);
    device.shaking = SHAKE.seconds;
    this.#on.dented(device.at);
  }

  /**
   * Wears a defense down, the less the longer lasting perks make it.
   *
   * @param device The defense
   * @param use How much
   */
  #use(device: TDevice, use: number): void {
    const { strength, lasting } = this.#tunings.of(device.owner);

    device.wear -= use / (Math.sqrt(strength) * lasting);
  }

  /**
   * Lands a zombie's blast on every defense it reaches, harder the nearer it stands.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   * @param damage What it does to the player at its middle, in health
   */
  blast(center: TVec, radius: number, damage: number): void {
    for (const device of this.near(center, radius)) {
      this.strike(device, blastDamage(distance(device.at, center), radius, damage) / SETTINGS.zombie.damage);
    }
  }

  /**
   * Finds the nearest clear spot ahead of a point to set a defense down, such as around the start.
   *
   * @param id Which
   * @param feet Where to look from
   * @param facing The way to look
   * @returns The spot, or `null` with no room
   */
  spotFor(id: TDefenseId, feet: TVec, facing: TVec): TNullable<TVec> {
    return setDownSpots(feet, facing, PLACE_REACH).find(spot => this.#fits(id, spot, [], false)) ?? null;
  }

  /**
   * Runs every defense for a frame, each in the turn of whoever set it down, taking away those worn out.
   *
   * @param horde The horde they work on
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    if (this.#turn.follows) {
      this.#devices.forEach(device => this.#idle(device, seconds));

      return;
    }

    this.#devices = this.#devices.filter(device => this.#turn.as(device.owner, () => this.#run(device, horde, seconds)));
  }

  /**
   * Shows a defense for a frame, without having it do anything: what it does is for whoever runs the game to say.
   *
   * @param device The defense
   * @param seconds The frame time
   */
  #idle(device: TDevice, seconds: number): void {
    this.#sway(device, seconds);
    this.#dim(device, seconds);

    if (device.id === "blades") {
      this.#spin(device, seconds);
    }
  }

  /**
   * Runs a defense for a frame.
   *
   * @param device The defense
   * @param horde The horde it works on
   * @param seconds The frame time
   * @returns Whether it's still standing
   */
  #run(device: TDevice, horde: Horde, seconds: number): boolean {
    device.cooldown = Math.max(0, device.cooldown - seconds);
    this.#sway(device, seconds);
    this.#dim(device, seconds);
    this.#work(device, horde, seconds);

    if (device.wear > 0) {
      this.#age(device);

      return true;
    }

    device.view.remove();
    this.#on.worn(device.at, device.id);

    if (device.id === "boombox") {
      const { radius, damage } = DEFENSE_RULES.boombox.blast;
      const { blast, damage: harder } = this.#tuning.heavyBass;

      this.#on.burst(device.at, { radius: radius * blast, damage: damage * harder * this.#strength(device), playerDamage: OWN_BLAST, sparesCars: true });
    }

    return false;
  }

  /**
   * Takes every defense away, and out of everyone's hands, for a fresh run.
   */
  reset(): void {
    for (const device of this.#devices) {
      device.view.remove();
    }

    for (const held of this.#hands.all) {
      held?.view.remove();
      held?.ghost.remove();
    }

    this.#devices = [];
    this.#hands.reset();
    this.#tunings.reset();
  }

  /**
   * Finds how much harder a defense hits than one set down in the first round with no perks.
   *
   * @param device The defense
   * @returns What its damage is multiplied by
   */
  #strength(device: TDevice): number {
    return device.strength * this.#tuning.strength;
  }

  /**
   * Counts down how long a defense still looks lit.
   *
   * @param device The defense
   * @param seconds The frame time
   */
  #dim(device: TDevice, seconds: number): void {
    if (device.lit > 0) {
      device.lit -= seconds;

      if (device.lit <= 0) {
        this.#dress(device);
      }
    }
  }

  /**
   * Shakes a defense that took a blow for a frame.
   *
   * @param device The defense
   * @param seconds The frame time
   */
  #sway(device: TDevice, seconds: number): void {
    if (device.shaking > 0) {
      device.shaking = Math.max(0, device.shaking - seconds);
      device.view.stand({ x: device.at.x + shakeSway(device.shaking), y: device.at.y }, standingDepth(device.id, device.at));
    }
  }

  /**
   * Spins a blade trap's blades for a frame.
   *
   * @param device The trap
   * @param seconds The frame time
   */
  #spin(device: TDevice, seconds: number): void {
    device.aim += BLADE_SPIN * seconds;
    this.#dress(device);
  }

  /**
   * Runs one defense for a frame.
   *
   * @param device The defense
   * @param horde The horde
   * @param seconds The frame time
   */
  #work(device: TDevice, horde: Horde, seconds: number): void {
    const { razorWire, buzzsaw } = this.#tuning;
    const { spikes, blades, tick } = DEFENSE_RULES;

    switch (device.id) {
      case "turret":
        this.#shoot(device, horde);
        break;

      case "vent":
        this.#vent(device, horde);
        break;

      case "spikes":
        this.#shred(device, horde, zombie => spikesReach(device.at, zombie.pos, lying(spikes, device.turned)), (zombie) => {
          horde.chill(zombie, { seconds: spikes.slow.seconds, slow: 1 - razorWire.slow });
          horde.hit(zombie, spikes.damage * razorWire.damage * this.#strength(device) * tick, null, 0, { steady: true });
        });
        break;

      case "blades":
        this.#spin(device, seconds);
        this.#shred(device, horde, zombie => distance(zombie.pos, device.at) <= blades.radius * buzzsaw.reach, (zombie) => {
          horde.hit(zombie, blades.damage * buzzsaw.damage * this.#strength(device) * tick, normalize(sub(zombie.pos, device.at)), blades.push);
        });
        break;

      case "tesla":
        this.#zap(device, horde);
        break;

      case "boombox":
        this.#play(device, horde, seconds);
        break;

      case "mortar":
        this.#shell(device, horde);
        break;
    }
  }

  /**
   * Shows a defense as worn as the use it has left, with a clank when it turns for the worse.
   *
   * @param device The defense
   */
  #age(device: TDevice): void {
    const stage = wornStage(device.wear, DEFENSES[device.id].wear, WEAR_STAGES);

    if (stage !== device.stage) {
      device.stage = stage;
      this.#dress(device);
      this.#on.dented(device.at);
    }
  }

  /**
   * Draws a defense as it looks now: as worn as it is, lit or not, and pointing where it aims.
   *
   * @param device The defense
   */
  #dress(device: TDevice): void {
    device.view.dress({ stage: device.stage, lit: device.lit > 0, aim: Math.floor(device.aim) });
  }

  /**
   * Fires a turret at the nearest zombie it can see, turning its gun that way.
   *
   * @param device The turret
   * @param horde The horde
   */
  #shoot(device: TDevice, horde: Horde): void {
    const { range, interval, damage, speed, life, knockback } = DEFENSE_RULES.turret;
    const { rate, pierce, range: farther } = this.#tuning.overwatch;

    if (device.cooldown > 0) {
      return;
    }

    // It aims from the middle of its gun, as high as its barrel.
    const from = { x: device.at.x, y: device.view.muzzle(device.at, 0).y };
    const target = pickTarget(from, horde.bodiesWithin(from, range * farther), zombie => this.#level.clearShot(from, device.at, zombie.bodyCenter));

    if (!target) {
      device.cooldown = LOOK_AGAIN;

      return;
    }

    const way = sub(target.bodyCenter, from);

    device.aim = device.view.aimFor(Math.atan2(way.y, way.x));
    device.cooldown = interval / rate;
    this.#use(device, 1 / rate);
    this.#dress(device);

    const muzzle = device.view.muzzle(device.at, device.aim);
    // A zombie nearer than the barrel is long is shot right where it stands.
    const direction = normalize(distance(from, target.bodyCenter) > distance(from, muzzle) ? sub(target.bodyCenter, muzzle) : way);

    this.#on.fire(muzzle, direction, {
      ...PLAIN_SHOT,
      damage: damage * this.#strength(device),
      speed,
      life: life * farther,
      pierce,
      knockback,
      color: TRACER,
      gun: "smg",
      sentry: true,
    }, device.at);
  }

  /**
   * Bursts a flame vent when a zombie steps on it, setting alight everything around, then lets it
   * cool off.
   *
   * @param device The vent
   * @param horde The horde
   */
  #vent(device: TDevice, horde: Horde): void {
    const { trigger, radius, cooldown, burn } = DEFENSE_RULES.vent;
    const { radius: wider, burn: hotter, rest } = this.#tuning.pyromaniac;

    if (device.cooldown > 0 || !horde.standingAt(device.at, trigger)) {
      return;
    }

    horde.igniteAround(device.at, radius * wider, { seconds: burn.seconds, perSecond: burn.perSecond * hotter * this.#strength(device) });
    device.cooldown = cooldown * rest;
    this.#use(device, 1);
    this.#light(device, LIT_SECONDS.vent);
    this.#on.vent(device.at, radius * wider);
  }

  /**
   * Looses a tesla coil's bolt at the nearest zombie it sees, leaping on from it through the crowd
   * and stunning each it hits.
   *
   * @param device The coil
   * @param horde The horde
   */
  #zap(device: TDevice, horde: Horde): void {
    const { range, interval, damage, leaps, reach, stun } = DEFENSE_RULES.tesla;
    const { leaps: more, damage: harder } = this.#tuning.highVoltage;

    if (device.cooldown > 0) {
      return;
    }

    const top = { x: device.at.x, y: device.at.y - COIL_TOP };
    const first = pickTarget(device.at, horde.bodiesWithin(device.at, range), zombie => this.#level.clearShot(top, device.at, zombie.bodyCenter));

    if (!first) {
      device.cooldown = LOOK_AGAIN;

      return;
    }

    const start = { x: first.bodyCenter.x, y: first.bodyCenter.y };
    const shock = (zombie: Zombie, from: TVec, to: TVec): void => {
      this.#on.zap(from, to);
      horde.stun(zombie, stun);
      horde.hit(zombie, damage * harder * this.#strength(device), null, 0, { steady: true });
    };

    device.cooldown = interval;
    this.#use(device, 1);
    this.#light(device, LIT_SECONDS.tesla);

    shock(first, top, start);
    horde.chain(start, { count: leaps + more, reach }, [first], shock);
  }

  /**
   * Plays a boombox while anything's near enough to hear it: it thumps on the beat, calling the dead
   * to it, and its battery runs down.
   *
   * @param device The boombox
   * @param horde The horde
   * @param seconds The frame time
   */
  #play(device: TDevice, horde: Horde, seconds: number): void {
    if (horde.bodiesWithin(device.at, this.#heard).length === 0) {
      return;
    }

    this.#use(device, seconds);

    if (device.cooldown <= 0) {
      device.cooldown = DEFENSE_RULES.boombox.beat;
      horde.lure(device, this.#heard, DEFENSE_RULES.boombox.beat * 1.5);
      this.#light(device, LIT_SECONDS.boombox);
      this.#on.thump(device.at);
    }
  }

  /**
   * Lobs a mortar's shells into the thickest of the crowd in its range.
   *
   * @param device The mortar
   * @param horde The horde
   */
  #shell(device: TDevice, horde: Horde): void {
    const { near, range, interval, flight, spread, blast } = DEFENSE_RULES.mortar;
    const { shells, blast: bigger } = this.#tuning.bombardier;

    if (device.cooldown > 0) {
      return;
    }

    const radius = blast.radius * bigger;
    const target = thickest(device.at, horde.bodiesWithin(device.at, range).filter(zombie => distance(zombie.pos, device.at) >= near), radius);

    if (!target) {
      device.cooldown = LOOK_AGAIN;

      return;
    }

    device.aim = device.view.aimFor(Math.atan2(target.pos.y - device.at.y, target.pos.x - device.at.x));
    device.cooldown = interval;
    this.#use(device, 1);
    this.#dress(device);

    const from = device.view.muzzle(device.at, device.aim);

    for (let index = 0; index < shells; index++) {
      // The first lands where it's aimed, and the rest around it, one after another.
      const angle = Math.random() * Math.PI * 2;
      const stray = index === 0 ? 0 : spread * (0.5 + Math.random() * 0.7);
      const to = offset(target.pos, angle, stray);

      this.#on.lob(from, to, flight + index * 0.12, SHELL_ARC, { radius, damage: blast.damage * this.#strength(device), playerDamage: OWN_BLAST, sparesCars: true });
    }
  }

  /**
   * Lights a defense up a moment.
   *
   * @param device The defense
   * @param seconds How long
   */
  #light(device: TDevice, seconds: number): void {
    device.lit = seconds;
    device.flashes++;
    this.#dress(device);
  }

  /**
   * Bites into every zombie a spike strip or blade trap reaches, a tick at a time, wearing it down
   * for every zombie it bites.
   *
   * @param device The defense
   * @param horde The horde
   * @param reaches Whether it reaches a zombie
   * @param bite What it does to each zombie it reaches
   */
  #shred(device: TDevice, horde: Horde, reaches: (zombie: Zombie) => boolean, bite: (zombie: Zombie) => void): void {
    if (device.cooldown > 0) {
      return;
    }

    const caught = horde.bodiesWithin(device.at, SHRED_REACH).filter(reaches);

    device.cooldown = DEFENSE_RULES.tick;

    if (caught.length === 0) {
      return;
    }

    for (const zombie of caught) {
      bite(zombie);
    }

    this.#use(device, DEFENSE_RULES.tick * caught.length);
    this.#on.bite(device.at);
  }

  /**
   * Checks whether a defense fits at a spot: on open ground, clear of walls, props, other
   * defenses and any other ground given.
   *
   * @param id Which
   * @param at Where it would stand
   * @param others Other ground it mustn't go on
   * @param turned Whether it's turned a quarter turn
   * @returns Whether it fits
   */
  #fits(id: TDefenseId, at: TVec, others: readonly TBox[], turned: boolean): boolean {
    const ground = footprint(at, lying(FOOTPRINTS[id], turned));

    return this.#level.groundClear(ground, others) && !this.covers(ground);
  }

  /**
   * Lets go of the defense in the player's hands, taking it out of the scene.
   */
  #letGo(): void {
    this.#held?.view.remove();
    this.#held?.ghost.remove();
    this.#hands.now = null;
  }
}

/**
 * Turns a defense's size a quarter turn for one that's turned and can be, swapping its length and
 * depth.
 *
 * @param size How long and deep it is, unturned
 * @param size.width Its length, across
 * @param size.depth Its depth, down
 * @param turned Whether it's turned
 * @returns How long and deep it lies
 */
function lying(size: { readonly width: number; readonly depth: number }, turned: boolean): { readonly width: number; readonly depth: number } {
  return turned ? { width: size.depth, depth: size.width } : size;
}

/**
 * Builds an offer for handling a defense, which costs nothing.
 *
 * @param action What it does
 * @param label What the prompt says
 * @param blocked Why it can't be done, or `null`
 * @returns The offer
 */
function offer(action: "pickUp" | "setDown", label: string, blocked: TNullable<TBlockReason>): TOffer {
  return { action, label, price: 0, scoreGate: 0, blocked };
}
