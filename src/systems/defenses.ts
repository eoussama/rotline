import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { Zombie } from "../actors/characters/zombie";
import type { TDefenseLook } from "../art/defenses";
import type { TDefenseId } from "../content/defenses";
import type { TBlockReason, TOffer } from "../core/stations";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { Actor, Color, vec } from "excalibur";

import { defenseHeight, defenseSprite, paintDefenses } from "../art/defenses";
import { depthAt } from "../art/depth";
import { WEAR_STAGES } from "../art/wear";
import { DEFENSE_RULES, DEFENSES } from "../content/defenses";
import { setDownSpots, SHAKE, shakeSway } from "../core/carry";
import { footprint, pickTarget, spikesReach, wornStage } from "../core/defenses";
import { blastDamage } from "../core/hazards";
import { ShotPath, traceShot } from "../core/shot";
import { boxesOverlap, distance, normalize, sub } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * What defenses tell the scene, for shots, sound and effects.
 */
export interface TDefenseListeners {
  /** A turret fired: from where, which way, what its shot carries, and where it stands */
  readonly fire: (from: TVec, direction: TVec, shot: TShot, feet: TVec) => void;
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
 * What's drawn for a defense: its base, and what moves on top of it, a turret's gun or a blade
 * trap's blades.
 */
export interface TParts {
  readonly base: Actor;
  readonly top: TNullable<Actor>;
}

/**
 * A defense set down in the town.
 */
export interface TDevice extends TParts {
  readonly id: TDefenseId;
  readonly at: TVec;
  /** Multiplies its damage, by the round it was set down in */
  readonly strength: number;
  /** How much use it has left */
  wear: number;
  /** How worn it looks */
  stage: number;
  /** Seconds before it acts again */
  cooldown: number;
  /** Seconds a vent burns on, lit */
  lit: number;
  /** Seconds it still shakes from a blow */
  shaking: number;
  /** Whether it was set down turned a quarter turn */
  readonly turned: boolean;
}

/**
 * A defense in the player's hands: bought, or picked up to move, and shown faintly where it would
 * go.
 */
interface THeld {
  readonly id: TDefenseId;
  readonly wear: number;
  readonly view: TParts;
  readonly ghost: TParts;
  /** Whether it's turned a quarter turn */
  readonly turned: boolean;
  /** Where it would go, or `null` with no room ahead */
  spot: TNullable<TVec>;
}

/**
 * How each defense looks: its base, and what moves on top of it.
 */
const LOOKS: Readonly<Record<TDefenseId, readonly [TDefenseLook, TNullable<TDefenseLook>]>> = {
  turret: ["turretBase", "turretGun"],
  spikes: ["spikes", null],
  vent: ["vent", null],
  blades: ["bladeBase", "blades"],
};

/**
 * How each defense lies turned a quarter turn, for those that lie one way along the ground: a spike
 * strip has its own look, running down the ground; a vent's flat grate is laid the other way.
 * Turrets and blade traps, alike all round or aiming on their own, don't turn.
 */
const TURNED: Readonly<Record<TDefenseId, TNullable<{ readonly look: TNullable<TDefenseLook>; readonly rotation: number }>>> = {
  turret: null,
  spikes: { look: "spikesTurned", rotation: 0 },
  vent: { look: null, rotation: Math.PI / 2 },
  blades: null,
};

/**
 * The ground each defense takes, which no wall, prop or other defense may share.
 */
const FOOTPRINTS: Readonly<Record<TDefenseId, { readonly width: number; readonly depth: number }>> = {
  turret: { width: 18, depth: 12 },
  spikes: { width: DEFENSE_RULES.spikes.width, depth: DEFENSE_RULES.spikes.depth },
  vent: { width: 22, depth: 14 },
  blades: { width: 20, depth: 14 },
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
 * How fast blades spin, in radians a second.
 */
const BLADE_SPIN = 16;

/**
 * Seconds a vent's grate glows after it bursts.
 */
const LIT_SECONDS = 0.6;

/**
 * How high a turret's gun sits over its legs, and its muzzle out along the barrel, in world units.
 */
const GUN = { lift: 9, muzzle: 10 } as const;

/**
 * How far apart a turret's sight is checked against walls, in world units.
 */
const SIGHT_STEP = 8;

/**
 * A turret's tracers: warm brass.
 */
const TRACER = Color.fromHex("#ffc75a");

/**
 * Defenses the player sets down: sentry turrets that shoot what they see, spike strips that shred
 * and slow, flame vents that burst when stepped on, and blade traps that shred all around. Bought
 * at a supply crate, each comes into the player's hands to set down where they like, and can be
 * picked up and moved again. Each works on its own, wearing down with what it deals and with the
 * blows zombies land on it, until it breaks.
 */
export class Defenses {
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #on: TDefenseListeners;
  #devices: TDevice[] = [];
  #held: TNullable<THeld> = null;

  /**
   * Readies the defenses.
   *
   * @param scene The scene they're drawn in
   * @param level The level, whose walls block a turret's sight and where defenses go
   * @param on What to call as they work
   */
  constructor(scene: Scene, level: Level, on: TDefenseListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#on = on;
    paintDefenses(WEAR_STAGES);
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

    return held ? { ...offer("setDown", `Place ${DEFENSES[held.id].name}`, isDefined(held.spot) ? null : "noRoom"), turns: isDefined(TURNED[held.id]) } : null;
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
    const view = this.#parts(id, stage, SETTINGS.carry.held.opacity, turned);
    const ghost = this.#parts(id, stage, GHOST_OPACITY, turned);

    this.#held = { id, wear, view, ghost, turned, spot: null };
  }

  /**
   * Turns the defense in the player's hands a quarter turn, for those that lie one way along the
   * ground, such as a spike strip.
   *
   * @returns Whether it turned
   */
  turn(): boolean {
    const held = this.#held;

    if (!held || !isDefined(TURNED[held.id])) {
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
        best = { offer: offer("pickUp", `Pick up ${DEFENSES[device.id].name}`, null), distance: gap, view: device.base, device };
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
    this.#remove(device);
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

    const [look] = looksOf(held.id, held.turned);
    // Centered over the hands, its drawn bottom settled into them.
    const over = { x: hands.x, y: hands.y + SETTINGS.carry.held.sink - defenseHeight(look) / 2 };

    show(held.view, over, depth + 0.001);
    held.spot = setDownSpots(feet, facing, PLACE_REACH).find(spot => this.#fits(held.id, spot, others, held.turned)) ?? null;
    visible(held.ghost, isDefined(held.spot));

    if (held.spot) {
      show(held.ghost, held.spot, standingDepth(held.id, held.spot));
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
    const stage = wornStage(wear, DEFENSES[id].wear, WEAR_STAGES);
    const parts = this.#parts(id, stage, 1, turned);

    show(parts, at, standingDepth(id, at));
    this.#devices.push({ ...parts, id, at: { x: at.x, y: at.y }, strength, wear, stage, cooldown: 0, lit: 0, shaking: 0, turned });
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
    const { wear, toughness } = DEFENSES[device.id];

    device.wear -= wear * blows / toughness;
    device.shaking = SHAKE.seconds;
    this.#on.dented(device.at);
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
   * Runs every defense for a frame, taking away those worn out.
   *
   * @param horde The horde they work on
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    this.#devices = this.#devices.filter((device) => {
      device.cooldown = Math.max(0, device.cooldown - seconds);

      if (device.shaking > 0) {
        device.shaking = Math.max(0, device.shaking - seconds);
        show(device, { x: device.at.x + shakeSway(device.shaking), y: device.at.y }, standingDepth(device.id, device.at));
      }

      this.#work(device, horde, seconds);

      if (device.wear > 0) {
        this.#age(device);

        return true;
      }

      this.#remove(device);
      this.#on.worn(device.at, device.id);

      return false;
    });
  }

  /**
   * Takes every defense away, and out of the player's hands, for a fresh run.
   */
  reset(): void {
    for (const device of this.#devices) {
      this.#remove(device);
    }

    this.#devices = [];
    this.#letGo();
  }

  /**
   * Runs one defense for a frame.
   *
   * @param device The defense
   * @param horde The horde
   * @param seconds The frame time
   */
  #work(device: TDevice, horde: Horde, seconds: number): void {
    switch (device.id) {
      case "turret":
        this.#shoot(device, horde);
        break;

      case "vent":
        this.#vent(device, horde, seconds);
        break;

      case "spikes":
        this.#shred(device, horde, zombie => spikesReach(device.at, zombie.pos, lying(DEFENSE_RULES.spikes, device.turned)), (zombie) => {
          horde.chill(zombie, DEFENSE_RULES.spikes.slow);
          horde.hit(zombie, DEFENSE_RULES.spikes.damage * device.strength * DEFENSE_RULES.tick, null, 0, true);
        });
        break;

      case "blades":
        if (device.top) {
          device.top.rotation += BLADE_SPIN * seconds;
        }

        this.#shred(device, horde, zombie => distance(zombie.pos, device.at) <= DEFENSE_RULES.blades.radius, (zombie) => {
          const away = sub(zombie.pos, device.at);

          horde.hit(zombie, DEFENSE_RULES.blades.damage * device.strength * DEFENSE_RULES.tick, normalize(away), DEFENSE_RULES.blades.push);
        });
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
   * Draws a defense as it looks now: as worn as it is, and a vent burning while lit.
   *
   * @param device The defense
   */
  #dress(device: TDevice): void {
    const [base, top] = looksOf(device.id, device.turned);

    device.base.graphics.use(defenseSprite(device.id === "vent" && device.lit > 0 ? "ventLit" : base, device.stage));

    if (device.top && top) {
      device.top.graphics.use(defenseSprite(top, device.stage));
    }
  }

  /**
   * Fires a turret at the nearest zombie it can see, turning its gun that way.
   *
   * @param device The turret
   * @param horde The horde
   */
  #shoot(device: TDevice, horde: Horde): void {
    const { range, interval, damage, speed, life, knockback } = DEFENSE_RULES.turret;

    if (device.cooldown > 0) {
      return;
    }

    const from = { x: device.at.x, y: device.at.y - GUN.lift };
    const sees = (zombie: Zombie): boolean => {
      const path = new ShotPath(from, device.at, position => this.#level.solidToShots(position));

      return !traceShot(null, from, normalize(sub(zombie.bodyCenter, from)), distance(from, zombie.bodyCenter), SIGHT_STEP, () => null, position => path.reach(position)).blocked;
    };
    const target = pickTarget(from, horde.bodiesWithin(from, range), sees);

    if (!target) {
      return;
    }

    const direction = normalize(sub(target.bodyCenter, from));
    const muzzle = { x: from.x + direction.x * GUN.muzzle, y: from.y + direction.y * GUN.muzzle };

    if (device.top) {
      device.top.rotation = Math.atan2(direction.y, direction.x);
    }

    device.cooldown = interval;
    device.wear -= 1;
    this.#on.fire(muzzle, direction, {
      damage: damage * device.strength,
      speed,
      life,
      pierce: 0,
      knockback,
      color: TRACER,
      kind: "bullet",
      bounces: 0,
      burn: null,
      gun: "smg",
      blast: null,
      split: 0,
      chain: null,
      chill: null,
      refund: false,
      sentry: true,
    }, device.at);
  }

  /**
   * Bursts a flame vent when a zombie steps on it, setting alight everything around, then lets it
   * cool off.
   *
   * @param device The vent
   * @param horde The horde
   * @param seconds The frame time
   */
  #vent(device: TDevice, horde: Horde, seconds: number): void {
    const { trigger, radius, cooldown, burn } = DEFENSE_RULES.vent;

    if (device.lit > 0) {
      device.lit -= seconds;

      if (device.lit <= 0) {
        this.#dress(device);
      }
    }

    if (device.cooldown > 0 || horde.bodiesWithin(device.at, trigger + 12).every(zombie => distance(zombie.pos, device.at) > trigger)) {
      return;
    }

    for (const zombie of horde.bodiesWithin(device.at, radius)) {
      horde.ignite(zombie, { seconds: burn.seconds, perSecond: burn.perSecond * device.strength });
    }

    device.cooldown = cooldown;
    device.lit = LIT_SECONDS;
    device.wear -= 1;
    this.#dress(device);
    this.#on.vent(device.at, radius);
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

    const caught = horde.bodiesWithin(device.at, DEFENSE_RULES.spikes.width).filter(reaches);

    device.cooldown = DEFENSE_RULES.tick;

    if (caught.length === 0) {
      return;
    }

    for (const zombie of caught) {
      bite(zombie);
    }

    device.wear -= DEFENSE_RULES.tick * caught.length;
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

    return this.#level.groundClear(ground, others) && !this.#devices.some(device => boxesOverlap(ground, footprint(device.at, lying(FOOTPRINTS[device.id], device.turned))));
  }

  /**
   * Builds what's drawn for a defense, in the scene.
   *
   * @param id Which
   * @param stage How worn it looks
   * @param opacity How opaque it's drawn
   * @param turned Whether it's turned a quarter turn
   * @returns Its base, and what moves on top
   */
  #parts(id: TDefenseId, stage: number, opacity: number, turned: boolean): TParts {
    const [baseLook, topLook] = looksOf(id, turned);
    const base = new Actor({ rotation: turned ? (TURNED[id]?.rotation ?? 0) : 0 });
    const top = topLook ? new Actor() : null;

    base.graphics.use(defenseSprite(baseLook, stage));
    base.graphics.opacity = opacity;
    this.#scene.add(base);

    if (top && topLook) {
      top.graphics.use(defenseSprite(topLook, stage));
      top.graphics.opacity = opacity;
      this.#scene.add(top);
    }

    return { base, top };
  }

  /**
   * Lets go of the defense in the player's hands, taking it out of the scene.
   */
  #letGo(): void {
    if (this.#held) {
      this.#remove(this.#held.view);
      this.#remove(this.#held.ghost);
      this.#held = null;
    }
  }

  /**
   * Takes what's drawn for a defense out of the scene.
   *
   * @param parts What's drawn
   */
  #remove(parts: TParts): void {
    parts.base.kill();
    parts.top?.kill();
  }
}

/**
 * Gets how a defense looks, turned or not: its base, and what moves on top.
 *
 * @param id Which
 * @param turned Whether it's turned a quarter turn
 * @returns Its looks
 */
function looksOf(id: TDefenseId, turned: boolean): readonly [TDefenseLook, TNullable<TDefenseLook>] {
  const [base, top] = LOOKS[id];

  return [turned ? (TURNED[id]?.look ?? base) : base, top];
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
 * Draws a defense standing at a spot: its base there, and what moves on top raised over it.
 *
 * @param parts What's drawn
 * @param at Where its base goes
 * @param depth How far forward its base is drawn
 */
function show(parts: TParts, at: TVec, depth: number): void {
  parts.base.pos = vec(at.x, at.y);
  parts.base.z = depth;

  if (parts.top) {
    parts.top.pos = vec(at.x, at.y - GUN.lift);
    parts.top.z = depth + 0.001;
  }
}

/**
 * Shows or hides what's drawn for a defense.
 *
 * @param parts What's drawn
 * @param shown Whether it shows
 */
function visible(parts: TParts, shown: boolean): void {
  parts.base.graphics.isVisible = shown;

  if (parts.top) {
    parts.top.graphics.isVisible = shown;
  }
}

/**
 * Finds how far forward a defense standing at a spot is drawn: flat ones on the ground under
 * everyone, the rest among them.
 *
 * @param id Which
 * @param at Where it stands
 * @returns Its depth
 */
function standingDepth(id: TDefenseId, at: TVec): number {
  return DEFENSES[id].flat ? -0.3 : depthAt(at.y);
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
