import type { TShot } from "../actors/bullet";
import type { TModifierId, TModifierSpec } from "../content/modifiers";
import type { TThing, TTongue } from "./values";

import { Color } from "excalibur";
import { PLAIN_SHOT } from "../actors/bullet";
import { Player } from "../actors/characters/player";
import { Zombie } from "../actors/characters/zombie";
import { ABILITIES } from "../content/abilities";
import { BARRELS } from "../content/barrels";
import { WALLS } from "../content/building";
import { COMPANIONS } from "../content/companions";
import { CONTRACTS } from "../content/contracts";
import { DEFENSES } from "../content/defenses";
import { ELITES } from "../content/elites";
import { EVOLUTIONS } from "../content/evolutions";
import { EXPLOSIVES } from "../content/explosives";
import { PARTS } from "../content/getaway";
import { MODES } from "../content/modes";
import { MODIFIERS } from "../content/modifiers";
import { MODS } from "../content/mods";
import { PERKS } from "../content/perks";
import { POWER_UPS } from "../content/power-ups";
import { SOUNDS } from "../content/sounds";
import { SURVIVORS } from "../content/survivors";
import { TRAPS } from "../content/traps";
import { GUNS, MELEE, UPGRADES } from "../content/weapons";
import { PROJECTILES, ZOMBIES } from "../content/zombies";
import { createStats } from "../core/run-stats";
import { CUES } from "../systems/cues";
import { tongueOf } from "./values";



/**
 * The game's own things that cross as something shorter.
 */
const KINDS = { zombie: 0, color: 1, shot: 2, modifier: 3, player: 4 } as const;

/**
 * How a color's parts are told, each in a byte, and what an empty shade reads as.
 */
const SHADE = 255;

/**
 * What the messages say often: the parts of the run, and what's told about each. A word that isn't here is
 * only longer to tell.
 */
const PHRASES = [
  // The parts of the ledger.
  "growth doors boards props barrels chests box traps pieces hammers defenses hands pools mines pickups powers boat run crew perks loadout score goal bench stats",
  // What's told about the town and what's in it.
  "node reached as down held air gone at placed by prop health tile gate owner lasting tier turned edges open paid worn spot phase payer prize usesLeft gun melee explosive upgrades kind amount fetched life hop position radius wild age armed chained blast damage playerDamage id strength stage flashes aim fitted minded riders from warmth sailed waited on",
  // How something flies.
  "x y z vx vy vz spin angle ground gravity bounce friction drag rest settled turn",
  // How the run goes.
  "round first cast cleared outcome modifier bounty lost over beat seconds timer toSpawn fought titled endless break fighting earned kills off on cooling idle parts ready warming boarding sailing",
  // What a player carries, picks and is after.
  "rev fittings guns active explosives ammo magazine reserve reloading magazineSize maxReserve reloadTime level evolved mod mods rank perks boons score best bestCombo combo comboTimer lent skipped contract inRow target done state open met missed choices hand pickPrice rerolls name description color rarity survivor locked fresh",
  // How players do against each other.
  "match duelists phase winner final alone side deaths assists dealt wins settled beat means seat helped place even pairing players",
  // How a hit lands.
  "fired lobbed reacted success fail dealt killed travel force critical armored",
].flatMap(phrase => phrase.split(" "));

/**
 * What of a shot tells how it looks and flies. How hard it hits is its host's to know.
 */
type TShotLook = Pick<TShot, "gun" | "kind" | "speed" | "life" | "color" | "pierce" | "bounces" | "homing" | "sentry">;

/**
 * A zombie as it's told of: by its tag, which is found among those here only once it's needed, as by then it
 * may have come or gone.
 */
export class FarZombie {
  readonly tag: number;

  /**
   * Keeps its tag.
   *
   * @param tag The tag
   */
  constructor(tag: number) {
    this.tag = tag;
  }
}

/**
 * A player as they're told of: by their seat.
 */
export class FarPlayer {
  readonly seat: number;

  /**
   * Keeps their seat.
   *
   * @param seat The seat
   */
  constructor(seat: number) {
    this.seat = seat;
  }
}

/**
 * Says whether something is what a shot carries.
 *
 * @param value It
 * @returns Whether it is
 */
function isShot(value: object): value is TShot {
  return "pierce" in value && "bounces" in value && "gun" in value;
}

/**
 * Says whether something is a round's modifier.
 *
 * @param value It
 * @returns Whether it is
 */
function isModifier(value: object): value is TModifierSpec {
  return "id" in value && MODIFIERS[value.id as TModifierId] === value;
}

/**
 * Shortens one of the game's own things.
 *
 * @param value Anything
 * @returns What tells it, or `null` for what crosses as it is
 */
function pack(value: object): TThing | null {
  if (value instanceof Zombie) {
    return { kind: KINDS.zombie, about: value.tag % 0x10000 };
  }

  if (value instanceof FarZombie) {
    return { kind: KINDS.zombie, about: value.tag };
  }

  if (value instanceof Player || value instanceof FarPlayer) {
    return { kind: KINDS.player, about: value.seat };
  }

  if (value instanceof Color) {
    return { kind: KINDS.color, about: [value.r, value.g, value.b, Math.round(value.a * SHADE)] };
  }

  if (isShot(value)) {
    const { gun, kind, speed, life, color, pierce, bounces, homing = 0, sentry } = value;

    return { kind: KINDS.shot, about: [gun, kind, speed, life, color, pierce, bounces, homing, sentry] };
  }

  return isModifier(value) ? { kind: KINDS.modifier, about: value.id } : null;
}

/**
 * Makes one of the game's own things again from what tells it.
 *
 * @param thing What tells it
 * @returns It
 * @throws {RangeError} For something nobody knows
 */
function unpack(thing: TThing): unknown {
  const { kind, about } = thing;

  switch (kind) {
    case KINDS.zombie:
      return new FarZombie(Number(about));

    case KINDS.player:
      return new FarPlayer(Number(about));

    case KINDS.color: {
      const [r = 0, g = 0, b = 0, a = SHADE] = about as readonly number[];

      return new Color(r, g, b, a / SHADE);
    }

    case KINDS.shot: {
      const [gun, kindOf, speed, life, color, pierce, bounces, homing, sentry] = about as readonly [TShot["gun"], TShot["kind"], number, number, Color, number, number, number, boolean];

      if (!Object.hasOwn(GUNS, gun)) {
        break;
      }

      const look: TShotLook = { gun, kind: kindOf, speed, life, color, pierce, bounces, sentry, ...(homing > 0 && { homing }) };

      return { ...PLAIN_SHOT, ...look };
    }

    case KINDS.modifier:
      if (Object.hasOwn(MODIFIERS, about as string)) {
        return MODIFIERS[about as TModifierId];
      }

      break;

    default:
      break;
  }

  throw new RangeError("The message tells of something nobody knows");
}

/**
 * What the game's messages are written in: every name in the game by a number, the same on every device that
 * runs the same version.
 *
 * @returns It
 */
export function gameTongue(): TTongue {
  const tables = [
    ABILITIES,
    BARRELS,
    COMPANIONS,
    CONTRACTS,
    CUES,
    DEFENSES,
    ELITES,
    EVOLUTIONS,
    EXPLOSIVES,
    GUNS,
    MELEE,
    MODES,
    MODIFIERS,
    MODS,
    PARTS,
    PERKS,
    POWER_UPS,
    PROJECTILES,
    SOUNDS,
    SURVIVORS,
    TRAPS,
    UPGRADES,
    WALLS,
    ZOMBIES,
    createStats(),
  ];

  return tongueOf([...PHRASES, ...tables.flatMap(table => Object.keys(table))], pack, unpack);
}
