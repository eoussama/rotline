import type { TNullable } from "@eoussama/core";
import type { Material, Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TZombieGlow } from "../actors/characters/zombie";
import type { TCompanionBite } from "../content/companions";
import type { TEliteKind } from "../content/elites";
import type { TFeatureId } from "../content/features";
import type { TBlast, TChill } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TBurn } from "../core/burn";
import type { TFlowField, TTolls } from "../core/flow-field";
import type { TGrid, TTile } from "../core/grid";
import type { TWindow } from "../core/level";
import type { TPowerMove, TPowerTarget } from "../core/powers";
import type { TBody } from "../core/run-over";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Defenses, TDevice } from "./defenses";
import type { Level } from "./level";
import type { TBodyLook } from "./looks";

import { isDefined } from "@eoussama/core";
import { Color } from "excalibur";

import { Zombie } from "../actors/characters/zombie";
import { zombieSkin } from "../art/wardrobe";
import { DEFENSES } from "../content/defenses";
import { ELITE_BLAST, ELITE_SPLIT, ELITES } from "../content/elites";
import { isBoss, ZOMBIES } from "../content/zombies";
import { breakDown } from "../core/breakdown";
import { ignite, stepBurn, UNBURNT } from "../core/burn";
import { blockingAhead } from "../core/carry";
import { hitsWall, keepAway, resolveCircle, slideCircle } from "../core/collision";
import { findDetour } from "../core/detour";
import { heavesBetween } from "../core/digging";
import { staysAway } from "../core/features";
import { litShare } from "../core/feel";
import { computeFlowField, flowDirection, flowDistance, stillFlows } from "../core/flow-field";
import { nearestTiles, tileAt, tileCenter } from "../core/grid";
import { afterHit } from "../core/health";
import { addPush, addThrow, haltPush, shove, stepPush } from "../core/knockback";
import { boardedWindowAhead, inWindow } from "../core/level";
import { strides } from "../core/mix";
import { Past } from "../core/past";
import { createPowers, endCharge, stepPowers } from "../core/powers";
import { pickOne } from "../core/random";
import { armoredDamage } from "../core/roster";
import { chainTargets, traceShot } from "../core/shot";
import { SpatialHash } from "../core/spatial-hash";
import { add, boxMiddle, circleTouchesBox, closest, distance, distanceSquared, dot, inBox, length, normalize, rotate, scale, sub, wayOf, ZERO } from "../core/vec";
import { shaderMaterial } from "../fx/materials";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Within this many tiles of the player, zombies walk straight at them instead of following tiles.
 */
const DIRECT_CHASE_TILES = 1.5;

/**
 * How far past touching a zombie's blow still lands.
 */
const STRIKE_REACH = 2;

/**
 * How much farther a zombie reaches for a player up against a prop, such as a car, that it can't get
 * any nearer to: about a barrel's width.
 */
const PROP_REACH = 16;

/**
 * How strongly overlapping zombies push each other apart.
 */
const SEPARATION = 0.6;

/**
 * The farthest a skin draws a body from where the character stands, in world units, with room for
 * the boss. Zombies are indexed by their feet, so body lookups search this much farther.
 */
const BODY_REACH = SETTINGS.tileSize * 2;

/**
 * The biggest zombie's body radius, for neighbor lookups.
 */
const LARGEST_RADIUS = Math.max(...Object.values(ZOMBIES).map(spec => spec.radius));

/**
 * The step a big zombie's sight line is traced in, and how much of a charge's dash must be lost
 * to a wall for the charge to stop.
 */
const SIGHT_STEP = 8;

/**
 * How close a zombie's body must come to a window, past touching it, to tear at its boards.
 */
const TEAR_REACH = 4;

/**
 * Something the player put in the way: a prop set down, or a wall or gate they built.
 */
export interface TBreakable {
  /** Where its base lies, and the ground it blocks */
  readonly base: TBox;
  readonly blocks: TBox;
  /** Lands a zombie's blow on it: how much it takes, in a walker's blows */
  readonly struck: (amount: number) => void;
  /** What it's only a part of, such as a car, which a charge runs into once and not part by part */
  readonly whole?: object;
}

/**
 * What the player put in the way, which zombies break through when they're held up against it.
 */
export interface TBreakables {
  /** Lists what stands around a point, and how far off */
  readonly near: (point: TVec, reach: number) => readonly TBreakable[];
}

/**
 * The machines the player set down, which zombies strike and charges run over.
 */
export type TMachines = Pick<Defenses, "near" | "strike" | "stands">;

/**
 * How far a machine's body reaches from its middle, for a zombie walking up to strike it.
 */
const MACHINE_RADIUS = 9;

/**
 * How far off a zombie turns on an animal that comes by it, past what it can strike, and how many turn on one at once.
 */
const PET_REACH = 10;
const PET_ATTACKERS = 3;

/**
 * How far a zombie must walk to be getting anywhere: less, back and forth, is being held up.
 */
const FOOTHOLD = 6;

/**
 * How many tiles nearer the player a way round a prop must bring a zombie, so its route never leads
 * it back to where it was held up.
 */
const DETOUR_GAIN = 2;

/**
 * How much tighter than its body a way round may be, which it slides past, so a gap that just fits
 * it isn't missed between two cells.
 */
const DETOUR_SLIP = 1;

/**
 * How far over the edge of some ground a zombie must be to stand on it, in world units: one held off by a
 * wall touches it all along.
 */
const LEANING = 1;

/**
 * How far past a charging zombie's body a barrel's base middle can be and still be run into: about
 * half a barrel's width.
 */
const RAM_REACH = 10;
const STALLED = 0.5;

/**
 * Finds what someone put in a walker's way, to break through: whatever is nearest ahead of it.
 *
 * @param position The walker's middle
 * @param heading The way it heads, a unit vector
 * @param reach How far from its middle a thing can be, to its nearest edge
 * @param breakables What it can break through
 * @returns The thing, or `null`
 */
function inTheWay(position: TVec, heading: TVec, reach: number, breakables: TBreakables): TNullable<TBreakable> {
  return blockingAhead(position, heading, reach, breakables.near(position, reach), ({ blocks }) => blocks);
}

/**
 * How a hit landed: the damage it did, whether it killed, the way it went, or `null` for one with
 * no way to it such as a burn, how hard it was against the health left, whether it was critical, and
 * whether armor in front took most of it.
 */
export interface THit {
  readonly dealt: number;
  readonly killed: boolean;
  readonly travel: TNullable<TVec>;
  readonly force: number;
  readonly critical: boolean;
  readonly armored: boolean;
}

/**
 * What a hit is like: critical, or steady, such as a burn's, which makes nothing reel.
 */
export interface THitManner {
  readonly critical?: boolean;
  readonly steady?: boolean;
}

/**
 * A zombie in a car's way.
 */
export interface TWalker extends TBody {
  readonly who: Zombie;
}

/**
 * What the horde reports as it fights.
 */
export interface THordeListeners {
  /** A zombie took damage, and how */
  readonly hit: (zombie: Zombie, hit: THit) => void;
  /** A zombie died. It's already gone from the horde, but its state is intact */
  readonly kill: (zombie: Zombie) => void;
  /** A boss slammed the ground */
  readonly slam: (position: TVec) => void;
  /** A zombie spat or threw what it throws: from where, and where each lands */
  readonly hurl: (zombie: Zombie, targets: readonly TVec[]) => void;
  /** A screamer screamed, sending the zombies around into a frenzy */
  readonly scream: (zombie: Zombie) => void;
  /** A zombie set off on a charge */
  readonly charged: (zombie: Zombie) => void;
  /** A charge ended against something that didn't give, or someone */
  readonly crashed: (zombie: Zombie) => void;
  /** A zombie sprang into the air */
  readonly leapt: (zombie: Zombie) => void;
  /** A zombie came down from its leap */
  readonly landed: (zombie: Zombie) => void;
  /** A zombie called others up from the ground: how many */
  readonly summon: (zombie: Zombie, count: number) => void;
  /** An explosive elite burst as it died: where, and its burst */
  readonly erupt: (at: TVec, blast: TBlast) => void;
  /** A zombie tore a board off a window, pulling it the way it faces */
  readonly tear: (window: TWindow, zombie: Zombie) => void;
  /** A zombie took a step */
  readonly step: (zombie: Zombie) => void;
  /** A zombie digging itself out of the ground heaved itself up: which heave it was, as {@link heavesBetween} counts them */
  readonly heaved: (zombie: Zombie, heave: number) => void;
  /** A zombie broke down under its wounds into another kind, which took its place */
  readonly broke: (zombie: Zombie, into: TZombieKind) => void;
  /** A charging zombie ran into a standing barrel */
  readonly rammed: (barrel: number) => void;
  /** A burning zombie took its fire's damage, for flames */
  readonly burning: (zombie: Zombie) => void;
  /** A zombie's blow landed on the player */
  readonly struck: (zombie: Zombie) => void;
}

/**
 * A road the horde comes at players down, from ahead of them, rather than out of the spawns about town.
 */
export interface THordeRoad {
  /** Finds where one turns up in a player's way, out of everyone's sight, if there's anywhere right now */
  readonly ahead: (seat: number, views: readonly TBox[]) => TNullable<TVec>;
  /** Whether a player has left one behind them for good */
  readonly behind: (seat: number, at: TVec) => boolean;
}

/**
 * How often one out of sight is looked at to see whether a player has left it behind on such a road, in seconds.
 */
const LEFT_BEHIND = 0.5;

/**
 * A zombie that's to come: its kind, its health, in pistol hits, its speed, and what makes it an elite, if it is one.
 */
interface TWaiting {
  readonly kind: TZombieKind;
  readonly health: number;
  readonly speed: number;
  readonly elite: TNullable<TEliteKind>;
}

/**
 * A player the horde is after: whose seat they have, and them.
 */
export interface TPrey {
  readonly id: number;
  readonly player: Player;
}

/**
 * An animal that came along with a player. Zombies strike one that gets under their claws, and go after one that bit
 * them for a moment, but none comes for them.
 */
export interface TPet {
  readonly pos: TVec;
  /** How far around where it stands its body reaches */
  readonly girth: number;
  readonly hurt: (amount: number) => void;
  readonly shove: (direction: TVec, speed: number) => void;
}

/**
 * The way to one of the players the horde is after, shared by every zombie that chases them.
 */
interface TChase extends TPrey {
  /** The ground nearest them that zombies can walk: where they stand, unless up against a prop such as a car */
  ground: TVec;
  field: TNullable<TFlowField>;
  /** The grid and the tolls the field was worked out from: the level has others once any of it changed */
  path: TNullable<TGrid>;
  tolls: TNullable<TTolls>;
  /** The spawns out of every player's sight that lead to them, worked out as they're first needed each frame */
  hidden: TNullable<readonly TTile[]>;
}

/**
 * How many tiles nearer than whoever a zombie is after another player has to be for it to turn on them instead,
 * so one halfway between two doesn't dither.
 */
const TURN_COAT = 2;

/**
 * Seconds between a burning zombie's ticks of damage: often enough to read as steady, seldom
 * enough not to flood the screen with numbers.
 */
const BURN_TICK = 0.25;

/**
 * How far a zombie burning with wildfire passes its flames as it falls.
 */
const WILDFIRE_REACH = 60;

/**
 * How far a scream carries, and the frenzy it sends zombies into: how many seconds, and how much
 * faster they go.
 */
const SCREAM = { reach: 220, seconds: 5, haste: 1.5 } as const;

/**
 * The outlines of the frenzied and of the chilled.
 */
const GLOWS = { rage: Color.fromHex("#ff3b2a"), chill: Color.fromHex("#9fe4ff") } as const;

/**
 * A leap: how high it goes for how far it carries, the least and the most it hits on landing past
 * its own body, how hard it throws the player, and how much of a blow it lands with.
 */
const LEAP = { arc: 0.28, highest: 46, reach: 8, shove: 260, damage: 1.35 } as const;

/**
 * What a shock does to a boss, which nothing can stun: it slows down.
 */
const BOSS_SHOCK = 0.55;

/**
 * How little a boss is dragged by what drags the rest.
 */
const BOSS_DRAG = 0.12;

/**
 * How far apart the zombies a splitting elite splits into appear.
 */
const SPLIT_GAP = 10;

/**
 * How hard what an elite splits into bursts out of it, in world units per second, and how much of its shape that
 * squashes.
 */
const SPLIT_FLING = 190;
const SPLIT_SQUASH = 0.34;

/**
 * How far out of view a zombie still shows, in world units, which is as far out as those that only walk in turn up.
 */
const IN_SIGHT = SETTINGS.zombie.hiddenMargin * SETTINGS.tileSize;

/**
 * A fire that only shows, on a zombie someone else's device burns.
 */
const ALIGHT: TBurn = { ...UNBURNT, seconds: 1 };

/**
 * Spawns zombies of every kind at the level's active spawns, walks each to the nearest player along a
 * flow field shared by all who chase them, keeps them from stacking up and lets them attack. Big ones
 * also charge and slam, after a warning.
 */
export class Horde {
  /** Whether hits kill outright, from the instakill power-up */
  instakill = false;
  /** The round being fought, from 1: later rounds break zombies down more often */
  round = 1;
  /** What's left out of what's played, so no zombie breaks down into a kind that stays away */
  off: readonly TFeatureId[] = [];
  /** Multiplies how hard zombies' blows land on the player, but not their charges, which hit hard already */
  might = 1;
  /** The road they come down in a race, or `null` while they come out of the spawns about town */
  road: TNullable<THordeRoad> = null;
  /**
   * In the dark, whose light zombies are seen by, and how far from it they start fading from sight and
   * are gone by, in world units, or `null` when the town is lit
   */
  sight: TNullable<{ readonly eyes: TVec; readonly from: number; readonly to: number }> = null;
  readonly #scene: Scene;
  /** One white-out shared by every zombie flashing from a hit, or nothing without WebGL */
  readonly #flash: TNullable<Material>;
  readonly #level: Level;
  readonly #turn: Turn;
  readonly #pools = new Map<TZombieKind, ActorPool<Zombie>>();
  readonly #hash = new SpatialHash<Zombie>(SETTINGS.tileSize);
  readonly #on: THordeListeners;
  /** The way to each player they're after, never empty once the horde has moved */
  #chases: readonly TChase[] = [];
  /** How many came in through spawns so far, which has them come for each player in turn */
  #sent = 0;
  #zombies: readonly Zombie[] = [];
  /** Zombies sent but not yet appeared, waiting for a spawn out of the player's sight */
  #waiting: TWaiting[] = [];
  /** Zombies to appear at a given spot on the next frame, such as those a splitting elite splits into */
  #arrivals: { readonly kind: TZombieKind; readonly health: number; readonly speed: number; readonly at: TVec; readonly raised: boolean; readonly flung: TNullable<TVec> }[] = [];
  /** Whether a zombie looked for a way round this frame: one does at a time, so a crowd held up at once never slows a frame */
  #sought = false;
  /** How many zombies turned on each machine and each animal this frame */
  readonly #attackers = new Map<TDevice | TPet, number>();
  /** The animals about, for this frame */
  #pets: readonly TPet[] = [];
  /** Where the zombies stood over the last moments, while anyone sees them late */
  readonly #past = new Past();
  /** How many zombies there are in all, told by whoever runs the game, as only those near are shown */
  #told = 0;
  /** The outlines elites and the frenzied glow in, made once each, by color and the sprite's tint */
  readonly #looks = new Map<string, TNullable<Material>>();

  /**
   * Creates the horde.
   *
   * @param scene The scene zombies are added to
   * @param level The level, whose grids route and stop zombies and whose spawns they come from
   * @param turn Whose turn it is
   * @param on What to call as the horde fights
   */
  constructor(scene: Scene, level: Level, turn: Turn, on: THordeListeners) {
    this.#scene = scene;
    this.#flash = shaderMaterial(scene, "hitFlash");
    this.#level = level;
    this.#turn = turn;
    this.#on = on;
  }

  /**
   * The zombies alive right now.
   *
   * @returns The active zombies
   */
  get zombies(): readonly Zombie[] {
    return this.#zombies;
  }

  /**
   * How many zombies are in play: those walking, and those about to appear.
   *
   * @returns The count
   */
  get count(): number {
    return this.#turn.follows ? this.#told : this.#zombies.length + this.#waiting.length + this.#arrivals.length;
  }

  /**
   * Gets the pool for a kind of zombie, creating it the first time.
   *
   * @param kind The kind
   * @returns The pool
   */
  #pool(kind: TZombieKind): ActorPool<Zombie> {
    let pool = this.#pools.get(kind);

    if (!pool) {
      pool = new ActorPool<Zombie>(this.#scene, () => new Zombie(kind, zombieSkin(kind)));
      this.#pools.set(kind, pool);
    }

    return pool;
  }

  /**
   * Refreshes the list of living zombies after spawns and deaths.
   */
  #gather(): void {
    this.#zombies = [...this.#pools.values()].flatMap(pool => pool.active);
  }

  /**
   * Removes every zombie.
   */
  reset(): void {
    for (const pool of this.#pools.values()) {
      pool.reset();
    }

    this.#gather();
    this.#waiting = [];
    this.#arrivals = [];
    this.#past.forget();
    this.#told = 0;
    this.#hash.clear();

    for (const chase of this.#chases) {
      chase.field = null;
    }
  }

  /**
   * Visits the zombies near a position, for hit checks. Uses the positions from the start
   * of the frame.
   *
   * @param position The position
   * @param radius How far to look, beyond each zombie's own radius
   * @param visit Called with each nearby zombie
   */
  near(position: TVec, radius: number, visit: (zombie: Zombie) => void): void {
    this.#hash.query(position.x, position.y, radius + LARGEST_RADIUS, visit);
  }

  /**
   * Checks whether any of them stands on some ground, more than leaning on what's built there.
   *
   * @param box The ground
   * @returns Whether one does
   */
  treads(box: TBox): boolean {
    return this.zombies.some(zombie => circleTouchesBox(zombie.pos, girth(zombie.kind) - LEANING, box));
  }

  /**
   * Finds the way to the player whose turn it is round what's in the way, as the horde would walk it.
   *
   * @param from Where from
   * @returns The direction, or zero where no way is known
   */
  wayToPlayer(from: TVec): TVec {
    const field = this.#chases.find(({ id }) => id === this.#turn.seat)?.field;

    return field ? flowDirection(this.#level.grid("path"), field, this.#level.wayTile(from)) : ZERO;
  }

  /**
   * Finds a living zombie whose drawn body covers a position, by each kind's own size.
   *
   * @param position The position
   * @param skip Zombies to pass over, such as those a piercing bullet already hit
   * @returns The zombie, or `null`
   */
  bodyAt(position: TVec, skip: (zombie: Zombie) => boolean = () => false): TNullable<Zombie> {
    let found: TNullable<Zombie> = null;

    this.near(position, BODY_REACH, (zombie) => {
      if (!found && zombie.health > 0 && !skip(zombie) && distance(zombie.bodyCenter, position) <= ZOMBIES[zombie.kind].hitRadius) {
        found = zombie;
      }
    });

    return found;
  }

  /**
   * Finds every living zombie whose body covers a point, by each kind's own size, such as for a
   * beam that strikes everything along it.
   *
   * @param position The point
   * @returns The zombies
   */
  bodiesAt(position: TVec): Zombie[] {
    const found: Zombie[] = [];

    this.near(position, BODY_REACH, (zombie) => {
      if (zombie.health > 0 && distance(zombie.bodyCenter, position) <= ZOMBIES[zombie.kind].hitRadius) {
        found.push(zombie);
      }
    });

    return found;
  }

  /**
   * Sets a zombie burning, or feeds the fire it's already in.
   *
   * @param zombie The zombie
   * @param burn How long and how hard the new flames burn
   */
  ignite(zombie: Zombie, burn: TBurn): void {
    if (ZOMBIES[zombie.kind].fiery || this.#turn.follows) {
      return;
    }

    zombie.burn = ignite(zombie.burn, burn.seconds, burn.perSecond, burn.spreads);
    zombie.burner = this.#turn.seat;
  }

  /**
   * Drives a zombie away from something, such as the water of a burst hydrant, the heavier the less.
   *
   * @param zombie The zombie
   * @param from What drives it off
   * @param speed How much faster it's driven, for one of mass 1
   */
  drive(zombie: Zombie, from: TVec, speed: number): void {
    const away = sub(zombie.pos, from);

    this.#knock(zombie, length(away) > 0 ? away : { x: 0, y: 1 }, speed);
  }

  /**
   * Chills a zombie, slowing it a while, or keeps an old chill going: the longer and the colder of
   * the two hold.
   *
   * @param zombie The zombie
   * @param chill How long and how much it slows, and how brittle it freezes
   */
  chill(zombie: Zombie, chill: TChill): void {
    if (this.#turn.follows) {
      return;
    }

    const going = zombie.chill > 0;
    const { slow, brittle = 1 } = chill;

    // Nothing freezes a boss still.
    const least = isBoss(zombie.kind) ? Math.max(slow, BOSS_SHOCK) : slow;

    zombie.slow = going ? Math.min(zombie.slow, least) : least;
    zombie.brittle = going ? Math.max(zombie.brittle, brittle) : brittle;
    zombie.chill = Math.max(zombie.chill, chill.seconds);
    this.#dress(zombie);

    // Frozen solid, it doesn't so much as bite.
    if (least === 0) {
      this.stun(zombie, chill.seconds);
    }
  }

  /**
   * Stuns a zombie, which stands where it is and does nothing a while, losing whatever move it was
   * about to make. A boss only slows down, and one in the air comes down first.
   *
   * @param zombie The zombie
   * @param seconds How long
   */
  stun(zombie: Zombie, seconds: number): void {
    if (this.#turn.follows) {
      return;
    }

    if (isBoss(zombie.kind)) {
      this.chill(zombie, { seconds, slow: BOSS_SHOCK });

      return;
    }

    zombie.stun = Math.max(zombie.stun, seconds);

    if (zombie.powers.phase === "windup") {
      zombie.powers = createPowers(SETTINGS.powers.firstCooldown);
    }
  }

  /**
   * Calls every zombie that hears a boombox over to it, for as long as until its next beat or so:
   * those with a clear way to it, unless one nearer has them already. Bosses and those that fight
   * from afar pay it no mind.
   *
   * @param device The boombox
   * @param reach How far off it's heard
   * @param seconds How long they head for it
   */
  lure(device: TDevice, reach: number, seconds: number): void {
    if (this.#turn.follows) {
      return;
    }

    for (const zombie of this.bodiesWithin(device.at, reach)) {
      const { lure, kind, pos } = zombie;
      const taken = lure !== null && lure.device !== device && distance(lure.device.at, pos) < distance(device.at, pos);

      if (taken || singleMinded(kind)) {
        continue;
      }

      zombie.lure = this.#level.clearBetween(pos, device.at) && this.#openTo(pos, device.at) ? { device, left: seconds } : null;
    }
  }

  /**
   * Sets every zombie around a point burning.
   *
   * @param center The point
   * @param radius How far around it
   * @param burn How long and how hard they burn
   */
  igniteAround(center: TVec, radius: number, burn: TBurn): void {
    for (const zombie of this.bodiesWithin(center, radius)) {
      this.ignite(zombie, burn);
    }
  }

  /**
   * Leaps lightning from a zombie struck through those around it, each leap to the nearest one it
   * hasn't been to.
   *
   * @param from The body it leaps from
   * @param leaps How many zombies it leaps to, and how far each leap reaches
   * @param leaps.count How many
   * @param leaps.reach How far
   * @param struck The zombies it has been to already
   * @param land Called with each zombie it leaps to, and where the leap starts and ends
   */
  chain(from: TVec, { count, reach }: { readonly count: number; readonly reach: number }, struck: readonly Zombie[], land: (zombie: Zombie, from: TVec, to: TVec) => void): void {
    let last = { x: from.x, y: from.y };

    for (const zombie of chainTargets(last, this.bodiesWithin(last, reach * count).filter(near => !struck.includes(near)), count, reach)) {
      const to = { x: zombie.bodyCenter.x, y: zombie.bodyCenter.y };

      land(zombie, last, to);
      last = to;
    }
  }

  /**
   * Drags the zombies around a point toward it, the faster the nearer and the lighter they are, but for those still in
   * the ground.
   *
   * @param center The point
   * @param radius How far it reaches
   * @param speed How fast it drags a zombie of mass 1 at its edge, in world units per second
   * @param seconds The frame time
   */
  drag(center: TVec, radius: number, speed: number, seconds: number): void {
    if (this.#turn.follows) {
      return;
    }

    this.near(center, radius, (zombie) => {
      const gap = sub(center, zombie.pos);
      const span = length(gap);

      if (zombie.health <= 0 || zombie.dug < 1 || span > radius || span < 1) {
        return;
      }

      const pace = speed * (isBoss(zombie.kind) ? BOSS_DRAG : 1 / Math.sqrt(ZOMBIES[zombie.kind].mass));
      const next = this.#slide(zombie, add(zombie.pos, scale(gap, Math.min(1, (pace * seconds) / span))));

      zombie.pos.setTo(next.x, next.y);
    });
  }

  /**
   * Burns every zombie on fire for a frame: the damage gathers and lands a tick at a time,
   * without making them reel, so they keep coming as they burn.
   *
   * @param seconds The frame time
   */
  #burnAll(seconds: number): void {
    // A copy, since a zombie burnt to death leaves the horde.
    for (const zombie of this.#zombies.filter(found => found.burn.seconds > 0 || found.scorch > 0)) {
      const step = stepBurn(zombie.burn, seconds);

      zombie.burn = step.burn;
      zombie.scorch += step.damage;
      zombie.sinceScorch += seconds;

      if (zombie.sinceScorch >= BURN_TICK || zombie.burn.seconds <= 0) {
        const scorch = zombie.scorch;

        zombie.scorch = 0;
        zombie.sinceScorch = 0;
        this.#on.burning(zombie);
        this.#turn.as(zombie.burner, () => this.hit(zombie, scorch, null, 0, { steady: true }));
      }
    }
  }

  /**
   * Lists the living zombies on their feet around a point, for a car to run into: not those in the air over it.
   *
   * @param at The point
   * @param reach How far around it to look
   * @returns The zombies, some a little farther
   */
  walkers(at: TVec, reach: number): TWalker[] {
    const found: TWalker[] = [];

    this.near(at, reach, (zombie) => {
      if (zombie.health > 0 && !zombie.leap) {
        const { radius, mass } = ZOMBIES[zombie.kind];

        found.push({ who: zombie, at: zombie.pos, radius, mass });
      }
    });

    return found;
  }

  /**
   * Finds a living zombie standing within reach of a point on the ground, by each kind's own
   * size, such as for something thrown low enough to strike it.
   *
   * @param position The point on the ground
   * @param reach How far beyond each zombie's own size still counts
   * @param skip Zombies to pass over, such as those already struck
   * @returns The zombie, or `null`
   */
  standingAt(position: TVec, reach: number, skip: (zombie: Zombie) => boolean = () => false): TNullable<Zombie> {
    let found: TNullable<Zombie> = null;

    this.near(position, reach, (zombie) => {
      if (!found && zombie.health > 0 && !skip(zombie) && distance(zombie.pos, position) <= ZOMBIES[zombie.kind].radius + reach) {
        found = zombie;
      }
    });

    return found;
  }

  /**
   * Lists the living zombies whose drawn bodies are within reach of a position, such as for a
   * melee swing.
   *
   * @param position The position
   * @param reach How far from a body's center still counts
   * @returns The zombies
   */
  bodiesWithin(position: TVec, reach: number): Zombie[] {
    const found: Zombie[] = [];

    this.near(position, reach + BODY_REACH, (zombie) => {
      if (zombie.health > 0 && distance(zombie.bodyCenter, position) <= reach) {
        found.push(zombie);
      }
    });

    return found;
  }

  /**
   * Damages a zombie, killing it when its health runs out. Armored zombies take less from hits
   * to their front.
   *
   * @param zombie The zombie
   * @param amount The damage
   * @param travel The way the hit travels, for armor and knockback, or `null` to ignore both
   * @param knockback How hard the hit shoves a zombie of mass 1
   * @param manner Whether it's critical, or steady
   * @returns Whether the zombie died
   */
  hit(zombie: Zombie, amount: number, travel: TNullable<TVec> = null, knockback = 0, manner: THitManner = {}): boolean {
    if (zombie.health <= 0) {
      return false;
    }

    // Instakill fells anything but a boss in one hit.
    const felling = this.instakill && !isBoss(zombie.kind);
    // What's frozen brittle takes every hit harder.
    const dealt = amount * (zombie.chill > 0 ? zombie.brittle : 1);
    const through = isDefined(travel) ? armoredDamage(zombie.kind, zombie.facingTo, travel, dealt) : dealt;
    const before = zombie.health;
    // An armored elite takes less from every hit.
    const landed = felling ? Math.max(before, dealt) : through * (isDefined(zombie.elite) ? ELITES[zombie.elite].armor : 1);

    // Whoever runs the game says what becomes of it: all a player sees at once is their own shot landing.
    if (this.#turn.follows) {
      if (this.#turn.foretold && this.#turn.mine) {
        const hit: THit = { dealt: landed, killed: false, travel, force: Math.min(1, landed / before), critical: manner.critical === true, armored: !felling && through < dealt };

        this.#on.hit(zombie, hit);
        this.dent(zombie, hit);
      }

      return false;
    }

    zombie.health = afterHit(zombie.health, landed);

    const killed = zombie.health <= 0;

    this.#on.hit(zombie, { dealt: before - zombie.health, killed, travel, force: landed / before, critical: manner.critical === true, armored: !felling && through < dealt });

    if (!killed) {
      // An elite holds together, or what makes it one would be lost.
      const into = isDefined(zombie.elite) ? null : breakDown(zombie.kind, before, zombie.health, zombie.maxHealth, this.round, SETTINGS.zombie.breakdown, Math.random);

      if (isDefined(into) && !staysAway(this.off, into)) {
        this.#breakInto(zombie, into);

        return false;
      }

      zombie.blink = SETTINGS.zombie.hitFlash;
      zombie.graphics.material = this.#flash;
      if (!manner.steady) {
        this.#reel(zombie, travel, knockback);
      }

      return false;
    }

    // The killing blow throws the body along its way, the lighter the farther.
    if (isDefined(travel) && knockback > 0) {
      this.#knock(zombie, travel, knockback);
    }

    // A zombie burning with wildfire passes its flames to those around it as it falls.
    if (zombie.burn.seconds > 0 && zombie.burn.spreads) {
      this.igniteAround(zombie.bodyCenter, WILDFIRE_REACH, zombie.burn);
    }

    this.#fallElite(zombie);

    this.#pool(zombie.kind).release(zombie);
    this.#gather();
    this.#on.kill(zombie);

    return true;
  }

  /**
   * Fells every zombie a test picks, at once and without a fight: no hits or kills are reported,
   * so nothing bursts, bleeds or drops.
   *
   * @param pick Returns whether to fell a zombie
   * @returns The zombies felled, their state intact
   */
  cull(pick: (zombie: Zombie) => boolean): readonly Zombie[] {
    const felled = this.#zombies.filter(pick);

    for (const zombie of felled) {
      zombie.health = 0;
      this.#pool(zombie.kind).release(zombie);
    }

    this.#gather();

    return felled;
  }

  /**
   * Sends a zombie of a kind: it appears at one of the active spawns nearest a player, so a
   * sprawling town never sends them from far away, but out of every player's sight, as soon as one is.
   *
   * @param kind The kind
   * @param health Its health, in pistol hits
   * @param speedFactor Multiplies its walking speed
   * @param elite What makes it an elite, if it is one, which toughens and speeds it as it says
   */
  spawn(kind: TZombieKind, health: number, speedFactor: number, elite: TNullable<TEliteKind> = null): void {
    const boost = isDefined(elite) ? ELITES[elite] : { health: 1, speed: 1 };

    this.#waiting.push({ kind, health: health * boost.health, speed: this.#pace(kind, speedFactor) * boost.speed, elite });
  }

  /**
   * Sends a zombie of a kind to a spot on the next frame, such as one a boss calls to it.
   *
   * @param kind The kind
   * @param health Its health, in pistol hits
   * @param speedFactor Multiplies its walking speed
   * @param at Where it appears
   * @param raised Whether it's called up from the ground, worth little and carrying nothing
   */
  spawnAt(kind: TZombieKind, health: number, speedFactor: number, at: TVec, raised = false): void {
    this.#arrivals.push({ kind, health, speed: this.#pace(kind, speedFactor), at: { x: at.x, y: at.y }, raised, flung: null });
  }

  /**
   * Finds where one can come up beside another: at a spot, or as near it as whatever's in the way lets it.
   *
   * @param zombie Who it comes up beside
   * @param spot The spot
   * @param kind Which kind comes up
   * @returns Where it has room to stand
   */
  beside(zombie: Zombie, spot: TVec, kind: TZombieKind): TVec {
    return this.#slide(zombie, spot, kind);
  }

  /**
   * Gets a new zombie's walking speed: the round's, a little faster or slower than the rest.
   *
   * @param kind The kind
   * @param speedFactor Multiplies its walking speed
   * @returns The speed
   */
  #pace(kind: TZombieKind, speedFactor: number): number {
    const walking = SETTINGS.zombie.speed + (Math.random() - 0.5) * 2 * SETTINGS.zombie.speedVariance;
    const { regular, hound } = SETTINGS.zombie.fastest;

    // Never so fast the player can't get clear: every kind walks slower than they do, and a hound,
    // made to run them down, only a little faster.
    return Math.min(walking * speedFactor * ZOMBIES[kind].speed, SETTINGS.player.speed * (kind === "hound" ? hound : regular));
  }

  /**
   * Brings in the zombies sent to a spot: each digs itself out of the ground there, or bursts out of what it was part of.
   *
   * @param views What each player's camera shows, in world units
   */
  #arrive(views: readonly TBox[]): void {
    for (const { kind, health, speed, at, raised, flung } of this.#arrivals.splice(0)) {
      const zombie = this.#pool(kind).acquire();

      zombie.revive(at, speed, health);
      zombie.raised = raised;

      if (flung) {
        addThrow(zombie.push, flung, SPLIT_FLING);
        zombie.flinch = SETTINGS.zombie.flinch;
        zombie.squash(SPLIT_SQUASH);
      }
      else {
        this.#surface(zombie, views);
      }
    }

    this.#gather();
  }

  /**
   * Has a zombie that just turned up dig itself out of the ground, if anyone's there to see it: out of sight it's just
   * there.
   *
   * @param zombie The zombie
   * @param views What each player's camera shows, in world units
   */
  #surface(zombie: Zombie, views: readonly TBox[]): void {
    if (views.some(view => circleTouchesBox(zombie.pos, IN_SIGHT, view))) {
      zombie.dig();
    }
  }

  /**
   * Makes a zombie an elite: it glows in its elite's color.
   *
   * @param zombie The zombie
   * @param elite Its elite, or `null` for a plain zombie
   */
  #crown(zombie: Zombie, elite: TNullable<TEliteKind>): void {
    zombie.elite = elite;
    this.#dress(zombie);
  }

  /**
   * Outlines a zombie by what it is or what's come over it: an elite in its own color, always,
   * then a frenzy in red, then a chill in ice. One still in the ground gets none yet, which would run along the ground too.
   *
   * @param zombie The zombie
   */
  #dress(zombie: Zombie): void {
    const glow: TNullable<TZombieGlow> = zombie.dug < 1 ? null : isDefined(zombie.elite) ? "elite" : zombie.rage > 0 ? "rage" : zombie.chill > 0 ? "chill" : null;

    if (glow === zombie.glow) {
      return;
    }

    zombie.glow = glow;
    zombie.look = glow === null ? null : this.#outline(glow === "elite" && zombie.elite ? Color.fromHex(ELITES[zombie.elite].color) : GLOWS[glow === "rage" ? "rage" : "chill"], zombie);

    // Mid-flash, it takes its new look as the flash ends.
    if (zombie.blink <= 0) {
      zombie.graphics.material = zombie.look;
    }
  }

  /**
   * Gets the glowing outline in a color, for a zombie's sprite, made the first time it's needed.
   *
   * @param color Its color
   * @param zombie The zombie, whose sprite's tint it keeps
   * @returns The material, or `null` without WebGL
   */
  #outline(color: Color, zombie: Zombie): TNullable<Material> {
    const tint = zombie.graphics.current?.tint ?? Color.White;
    const key = `${color.toHex()}|${tint.toHex()}`;

    if (!this.#looks.has(key)) {
      this.#looks.set(key, shaderMaterial(this.#scene, "outline", { u_tone: color, u_strength: 1, u_tint: tint }));
    }

    return this.#looks.get(key) ?? null;
  }

  /**
   * Lists the active spawns out of every player's sight, past their screens' edges by a margin, that
   * zombies find their way to a player from.
   *
   * @param chase The way to the player
   * @param views What each player's camera shows, in world units
   * @returns The spawns
   */
  #hiddenSpawns(chase: TChase, views: readonly TBox[]): readonly TTile[] {
    const { field } = chase;

    if (!chase.hidden) {
      const seen = views.map(view => ({ left: view.left - IN_SIGHT, top: view.top - IN_SIGHT, right: view.right + IN_SIGHT, bottom: view.bottom + IN_SIGHT }));
      const grid = this.#level.grid("path");

      chase.hidden = field
        ? this.#level.spawns.filter((tile) => {
            const center = tileCenter(grid, tile);

            return !seen.some(view => inBox(center, view)) && flowDistance(grid, field, tile) < Infinity;
          })
        : [];
    }

    return chase.hidden;
  }

  /**
   * Picks where a zombie appears: one of the spawns out of sight nearest the player.
   *
   * @param near Where the player is
   * @param hidden The spawns out of sight
   * @returns Where it appears, or `null` while every spawn is in sight
   */
  #spotNear(near: TVec, hidden: readonly TTile[]): TNullable<TVec> {
    const tile = pickOne(nearestTiles(hidden, tileAt(this.#level.grid("path"), near), SETTINGS.zombie.nearestSpawns), Math.random);

    return tile ? this.#spotAt(tile) : null;
  }

  /**
   * Finds the spot at the spawn farthest from the player, for when they see every one there is.
   *
   * @param near Where the player is
   * @returns Where a zombie appears, or `null` with no spawn at all
   */
  #spotAfar(near: TVec): TNullable<TVec> {
    const { spawns } = this.#level;
    const tile = nearestTiles(spawns, tileAt(this.#level.grid("path"), near), spawns.length).at(-1);

    return tile ? this.#spotAt(tile) : null;
  }

  /**
   * Picks a spot at a spawn, a little off its middle so a crowd doesn't stack.
   *
   * @param tile The spawn
   * @returns The spot
   */
  #spotAt(tile: TTile): TVec {
    const center = tileCenter(this.#level.grid("path"), tile);
    const jitter = SETTINGS.tileSize * 0.25;

    return { x: center.x + (Math.random() - 0.5) * jitter, y: center.y + (Math.random() - 0.5) * jitter };
  }

  /**
   * Brings in the zombies waiting to come down the road, each ahead of one of the players, who take turns. One there's
   * nowhere for right now waits for another's turn.
   *
   * @param road The road
   * @param views What each player's camera shows, in world units
   */
  #march(road: THordeRoad, views: readonly TBox[]): void {
    let appeared = false;

    for (let left = Math.min(this.#waiting.length, this.#chases.length); left > 0; left--) {
      const { 0: next } = this.#waiting;
      const chase = this.#chases[this.#sent % this.#chases.length];
      const spot = chase && road.ahead(chase.id, views);

      this.#sent += 1;

      if (next && chase && spot) {
        this.#bringIn(next, spot, chase);
        this.#waiting.shift();
        appeared = true;
      }
    }

    if (appeared) {
      this.#gather();
    }
  }

  /**
   * Has the zombies a player has left behind turn up ahead of them again, out of everyone's sight.
   *
   * @param road The road they come down
   * @param views What each player's camera shows, in world units
   * @param seconds The frame time
   */
  #overtake(road: THordeRoad, views: readonly TBox[], seconds: number): void {
    for (const zombie of this.#zombies) {
      const chase = this.#outOfSight(zombie, views, seconds, LEFT_BEHIND) ? this.#chaseOf(zombie) : null;
      const spot = chase && road.behind(chase.id, zombie.pos) ? road.ahead(chase.id, views) : null;

      if (spot) {
        zombie.relocate(spot);
      }
    }
  }

  /**
   * Brings in the zombies waiting, each at a spawn out of sight near one of the players, who take turns, or
   * while every spawn is in sight, in a room behind a window, where it digs itself out of the ground.
   * With no such room either, they step out as far from the player as can be, so a wave always comes.
   *
   * @param views What each player's camera shows, in world units
   */
  #appear(views: readonly TBox[]): void {
    let appeared = false;

    for (let next = this.#waiting[0]; next; next = this.#waiting[0]) {
      const chase = this.#chases[this.#sent % this.#chases.length];

      if (!chase) {
        break;
      }

      const near = chase.player.pos;
      const unseen = this.#spotNear(near, this.#hiddenSpawns(chase, views));
      const spot = unseen ?? this.#spotNear(near, this.#level.spawnsBehind) ?? this.#spotAfar(near);

      if (!spot) {
        break;
      }

      const zombie = this.#bringIn(next, spot, chase);

      if (!unseen) {
        this.#surface(zombie, views);
      }

      this.#waiting.shift();
      this.#sent += 1;
      appeared = true;
    }

    if (appeared) {
      this.#gather();
    }
  }

  /**
   * Brings in one of the zombies waiting, after one of the players.
   *
   * @param waiting What it is
   * @param spot Where it appears
   * @param chase Who it's after
   * @returns It
   */
  #bringIn(waiting: TWaiting, spot: TVec, chase: TChase): Zombie {
    const { kind, speed, health, elite } = waiting;
    const zombie = this.#pool(kind).acquire();

    zombie.revive(spot, speed, health);
    zombie.prey = chase.id;
    this.#crown(zombie, elite);

    return zombie;
  }

  /**
   * Counts how long a zombie has been out of every player's sight, over and over.
   *
   * @param zombie The zombie
   * @param views What each player's camera shows, in world units
   * @param seconds The frame time
   * @param after The seconds to count up to
   * @returns Whether it's been that long just now
   */
  #outOfSight(zombie: Zombie, views: readonly TBox[], seconds: number, after: number): boolean {
    const unseen = views.some(view => inBox(zombie.pos, view)) ? 0 : zombie.unseen + seconds;
    const due = unseen >= after;

    zombie.unseen = due ? 0 : unseen;

    return due;
  }

  /**
   * Moves zombies long out of every player's sight and a long walk away to a spawn nearer whoever they're
   * after, still out of sight, so stragglers left behind across the town come back into the fight.
   *
   * @param views What each player's camera shows, in world units
   * @param seconds The frame time
   */
  #regroup(views: readonly TBox[], seconds: number): void {
    const grid = this.#level.grid("path");
    const { seconds: after, tiles: far } = SETTINGS.zombie.regroup;

    for (const zombie of this.#zombies) {
      const chase = this.#outOfSight(zombie, views, seconds, after) ? this.#chaseOf(zombie) : null;

      if (!chase?.field) {
        continue;
      }

      const { field, player: { pos: near } } = chase;
      const walk = flowDistance(grid, field, tileAt(grid, zombie.pos));
      const spot = walk > far ? this.#spotNear(near, this.#hiddenSpawns(chase, views)) : null;

      // Only ever nearer: half the way at least.
      if (spot && flowDistance(grid, field, tileAt(grid, spot)) < walk / 2) {
        zombie.relocate(spot);
        continue;
      }

      // One with no way to the player would hold the round up for good, so with every spawn near them in
      // sight, it comes in behind a window instead, as a new one would.
      const behind = walk === Infinity ? this.#spotNear(near, this.#level.spawnsBehind) : null;

      if (behind) {
        zombie.relocate(behind);
        this.#surface(zombie, views);
      }
    }
  }

  /**
   * Finds the way to each player the horde is after. Their fields are worked out anew when they step onto
   * another tile, a door opens, or a wall goes up or comes down, but not as the town grows somewhere the way
   * doesn't lead: with several players, one a frame, so they never all fall on the same one.
   *
   * @param prey The players it's after
   */
  #track(prey: readonly TPrey[]): void {
    const path = this.#level.grid("path");
    const { tolls } = this.#level;
    let worked = false;

    this.#chases = prey.map(({ id, player }) => {
      const former = this.#chases.find(chase => chase.id === id && chase.player === player);

      return former ?? { id, player, ground: this.#level.groundNear(player.pos), field: null, path: null, tolls: null, hidden: null };
    });

    for (const chase of this.#chases) {
      const { player, field, path: was } = chase;

      const { footing, riding } = player;
      const ground = footing && this.#level.groundNear(footing);

      chase.hidden = null;

      // Out at sea, a player is chased as far as where they left the ground, and in a car, as far as it last stood
      // somewhere zombies get to.
      if (ground && !(riding && hitsWall(path, ground))) {
        chase.ground = ground;
      }

      const goal = this.#level.wayTile(chase.ground);
      const holds = field && was && chase.tolls === tolls && field.target.x === goal.x && field.target.y === goal.y && (was === path || stillFlows(field, was, path));

      if (holds) {
        chase.path = path;
      }
      else if (!worked || !field) {
        chase.field = computeFlowField(path, goal, field ?? undefined, SETTINGS.zombie.pathReach, tolls);
        chase.path = path;
        chase.tolls = tolls;
        worked = true;
      }
    }
  }

  /**
   * Gets the way to whoever a zombie is after.
   *
   * @param zombie The zombie
   * @returns The way, or none before the horde has moved
   */
  #chaseOf(zombie: Zombie): TChase | undefined {
    return this.#chases.find(({ id }) => id === zombie.prey) ?? this.#chases[0];
  }

  /**
   * Has every zombie go after the player it has the shortest walk to, sticking with the one it's after
   * unless another is well nearer.
   */
  #choosePrey(): void {
    const [first, ...others] = this.#chases;

    if (!first || others.length === 0) {
      for (const zombie of this.#zombies) {
        zombie.prey = first?.id ?? zombie.prey;
      }

      return;
    }

    const path = this.#level.grid("path");

    for (const zombie of this.#zombies) {
      const tile = this.#level.wayTile(zombie.pos);
      const nearest = closest(this.#chases, ({ id, field }) => (field ? flowDistance(path, field, tile) : Infinity) - (id === zombie.prey ? TURN_COAT : 0), Number.MAX_VALUE);

      // With no way to anyone, it stays after whoever it was, as long as they're still about.
      zombie.prey = nearest?.item.id ?? this.#chaseOf(zombie)?.id ?? zombie.prey;
    }
  }

  /**
   * Shows the zombies whoever runs the game tells of, for one frame, in place of having them live here.
   *
   * @param bodies What each of those near looks like now
   * @param count How many there are in all
   * @param healthOf How much health a zombie of a kind has these days, to guess how hard a hit is on it
   * @param seconds The frame time
   */
  follow(bodies: readonly TBodyLook[], count: number, healthOf: (kind: TZombieKind) => number, seconds: number): void {
    const known = new Map(this.#zombies.map(zombie => [zombie.tag, zombie]));
    let changed = false;

    this.#told = count;

    for (const body of bodies) {
      const had = known.get(body.id);
      const same = had?.kind === body.kind;
      const zombie = same ? had : this.#pool(body.kind).acquire();

      if (!same) {
        zombie.revive(body.at, 0, healthOf(body.kind));
        zombie.tag = body.id;
        changed = true;
      }
      else {
        known.delete(body.id);
      }

      this.#mimic(zombie, body, seconds);
    }

    // Whatever isn't told of anymore fell, or is far off.
    for (const zombie of known.values()) {
      this.#pool(zombie.kind).release(zombie);
      changed = true;
    }

    if (changed) {
      this.#gather();
    }

    this.#rebuildHash();
  }

  /**
   * Has the zombies that were only shown here so far live here from now on, right where they are. No one here was
   * told how hurt or how quick each one is, so they're as their kind is these days, less what was seen to hit them.
   *
   * @param speedFactor How much faster than at first they walk these days
   * @returns How many more there are, too far off to have been shown
   */
  lead(speedFactor: number): number {
    Zombie.after(this.#zombies.map(({ tag }) => tag));

    for (const zombie of this.#zombies) {
      const { kind, elite, powers } = zombie;
      const boost = isDefined(elite) ? ELITES[elite] : { health: 1, speed: 1 };

      zombie.speed = this.#pace(kind, speedFactor) * boost.speed;
      zombie.maxHealth *= boost.health;
      zombie.health *= boost.health;
      zombie.powers = powers.phase === "windup" ? powers : createPowers(SETTINGS.powers.firstCooldown);
      zombie.attackCooldown = SETTINGS.zombie.windUp;
      zombie.hop(0);
    }

    return Math.max(0, this.#told - this.#zombies.length);
  }

  /**
   * Shows one zombie as it's told of.
   *
   * @param zombie The zombie
   * @param body What it looks like now
   * @param seconds The frame time
   */
  #mimic(zombie: Zombie, body: TBodyLook, seconds: number): void {
    const { elite, glow, burning, winds, health } = body;
    const from = { x: zombie.pos.x, y: zombie.pos.y };
    const { dug } = zombie;

    zombie.mimic(body);
    this.#heave(zombie, dug);
    zombie.elite = elite;
    zombie.rage = glow === "rage" ? 1 : 0;
    zombie.chill = glow === "chill" ? 1 : 0;
    zombie.burn = burning ? ALIGHT : UNBURNT;
    zombie.speed = winds?.pace ?? zombie.speed;
    zombie.powers = winds ? { phase: "windup", move: winds.move, timer: winds.left, cooldown: 0, direction: wayOf(winds.angle) } : createPowers(0);
    zombie.health = isDefined(health) ? zombie.maxHealth * health : zombie.health;

    this.#light(zombie);
    this.#dress(zombie);
    this.#fadeFlash(zombie, seconds);
    this.#smolder(zombie, seconds, burning);

    const walked = strides(zombie.stride, body.pose === "move" ? distance(from, zombie.pos) : 0, SETTINGS.audio.zombieStride);

    zombie.stride = walked.carry;

    if (walked.steps > 0) {
      this.#on.step(zombie);
    }
  }

  /**
   * Tells of the heaves a zombie took on its way out of the ground since a moment ago. Of one that turns up partway, only
   * the last.
   *
   * @param zombie The zombie
   * @param before How far along it was then, which is all the way for one that only turned up
   */
  #heave(zombie: Zombie, before: number): void {
    const { dug } = zombie;

    if (before === dug) {
      return;
    }

    for (const heave of before > dug ? heavesBetween(0, dug).slice(-1) : heavesBetween(before, dug)) {
      this.#on.heaved(zombie, heave);
    }
  }

  /**
   * Shows that a zombie was hit, by whoever runs the game's word or ahead of it: it flashes, and is that much
   * nearer its end, as far as anyone here can tell.
   *
   * @param zombie The zombie
   * @param hit What the hit did
   */
  dent(zombie: Zombie, hit: THit): void {
    zombie.health = Math.max(1, zombie.health - hit.dealt);
    zombie.blink = SETTINGS.zombie.hitFlash;
    zombie.graphics.material = this.#flash;
  }

  /**
   * Takes one zombie away, as word came that it fell.
   *
   * @param zombie The zombie
   */
  bury(zombie: Zombie): void {
    if (this.#zombies.includes(zombie)) {
      zombie.health = 0;
      this.#pool(zombie.kind).release(zombie);
      this.#gather();
    }
  }

  /**
   * Finds a zombie by the number everyone knows it by.
   *
   * @param id The number
   * @returns It, or `null` if it isn't about
   */
  byId(id: number): TNullable<Zombie> {
    return this.#zombies.find(zombie => zombie.tag === id) ?? null;
  }

  /**
   * Lists what the zombies near someone look like, to tell those who follow this game.
   *
   * @param near Where they are
   * @param reach How far off a zombie still counts
   * @returns Each, the nearest first
   */
  looks(near: TVec, reach: number): TBodyLook[] {
    return this.#zombies
      .map(zombie => ({ zombie, gap: distance(zombie.pos, near) }))
      .filter(({ zombie, gap }) => gap <= reach || isBoss(zombie.kind))
      .sort((a, b) => a.gap - b.gap)
      .map(({ zombie }) => {
        const { phase, move, direction, timer } = zombie.powers;

        return {
          ...zombie.seen,
          glow: zombie.glow === "elite" ? null : zombie.glow,
          burning: zombie.burn.seconds > 0,
          winds: phase === "windup" ? { move, angle: Math.atan2(direction.y, direction.x), left: timer, pace: zombie.speed } : null,
          health: ZOMBIES[zombie.kind].boss === true ? zombie.health / zombie.maxHealth : null,
        };
      });
  }

  /**
   * Does something with every zombie back where whoever's turn it is saw it: over a network they see a moment
   * late, and what they hit on their screen has to count.
   *
   * @param act What's done
   */
  rewound(act: () => void): void {
    const undo = this.#past.goBack(this.#turn.lag, this.#zombies);

    if (!undo) {
      act();

      return;
    }

    this.#rebuildHash();

    try {
      act();
    }
    finally {
      undo();
      this.#rebuildHash();
    }
  }

  /**
   * Lights a zombie as far as this device's player sees it, in the dark.
   *
   * @param zombie The zombie
   */
  #light(zombie: Zombie): void {
    const { sight } = this;

    zombie.lit = sight ? litShare(distance(sight.eyes, zombie.bodyCenter), sight.from, sight.to) : 1;
  }

  /**
   * Moves and attacks for one frame, after bringing in the zombies waiting and regrouping those
   * left far behind out of sight.
   *
   * @param prey The players it's after, at least one
   * @param seconds The frame time
   * @param views What each player's camera shows, in world units
   * @param breakables The props and walls zombies break through when they're in the way
   * @param machines The machines zombies turn on when they're near
   * @param pets The animals about, which they strike as those come by them
   */
  update(prey: readonly TPrey[], seconds: number, views: readonly TBox[], breakables: TBreakables, machines: TMachines, pets: readonly TPet[]): void {
    this.#pets = pets;
    this.#track(prey);

    if (this.road) {
      this.#march(this.road, views);
    }
    else {
      this.#appear(views);
    }

    this.#arrive(views);
    this.#choosePrey();

    if (this.road) {
      this.#overtake(this.road, views, seconds);
    }
    else {
      this.#regroup(views, seconds);
    }

    this.#burnAll(seconds);
    this.#rebuildHash();

    this.#sought = false;
    this.#attackers.clear();

    for (const zombie of this.#zombies) {
      this.#light(zombie);
      zombie.flinch = Math.max(0, zombie.flinch - seconds);
      zombie.chill = Math.max(0, zombie.chill - seconds);
      zombie.rage = Math.max(0, zombie.rage - seconds);

      if (zombie.lure) {
        zombie.lure.left -= seconds;
        zombie.lure = zombie.lure.left > 0 ? zombie.lure : null;
      }

      if (zombie.grudge) {
        zombie.grudge.left -= seconds;
        zombie.grudge = zombie.grudge.left > 0 ? zombie.grudge : null;
      }

      zombie.swivel = (ZOMBIES[zombie.kind].turning ?? Infinity) * seconds;
      this.#dress(zombie);
      this.#fadeFlash(zombie, seconds);
      this.#shove(zombie, seconds);
      this.#smolder(zombie, seconds);

      if (zombie.stun > 0 && !zombie.leap) {
        zombie.stun = Math.max(0, zombie.stun - seconds);
        zombie.stagger();

        continue;
      }

      const chase = this.#chaseOf(zombie);

      // Till it's out of the ground it only reaches for whoever it's after.
      if (zombie.dug < 1) {
        const { dug } = zombie;

        zombie.climb(chase ? sub(chase.player.pos, zombie.pos) : ZERO, seconds);
        this.#heave(zombie, dug);

        continue;
      }

      // What it does is the doing of whoever it's after, such as the barrel they had it run into.
      if (chase) {
        this.#turn.as(chase.id, () => this.#act(zombie, chase, seconds, breakables, machines));
      }
    }


    if (this.#turn.lags.length > 0) {
      this.#past.remember(this.#zombies);
    }
  }

  /**
   * Has a zombie do something about whoever it's after: a move of its own, a blow at a machine in its way, or
   * walking up to them to strike.
   *
   * @param zombie The zombie
   * @param chase The way to whoever it's after
   * @param seconds The frame time
   * @param breakables The props and walls it breaks through
   * @param machines The machines it turns on
   */
  #act(zombie: Zombie, chase: TChase, seconds: number, breakables: TBreakables, machines: TMachines): void {
    const { player } = chase;

    if (this.#usePowers(zombie, player, seconds, machines, breakables)) {
      return;
    }

    const machine = this.#machineFor(zombie, player, machines);

    if (machine && this.#batter(zombie, machine, machines, seconds)) {
      return;
    }

    const pet = machine ? null : this.#petFor(zombie, player);

    if (pet && this.#maul(zombie, pet, seconds)) {
      return;
    }

    // One that fights from afar holds its ground once it has the player in its sights.
    if (!this.#holds(zombie, player)) {
      this.#move(zombie, chase, machine?.at ?? pet?.pos ?? null, seconds, breakables);
    }

    this.#attack(zombie, chase, seconds);
  }

  /**
   * Swaps a zombie for the kind it breaks down into, where it stood and the way it faced, with the
   * health it had left and the round's pace.
   *
   * @param zombie The zombie
   * @param kind The kind it becomes
   */
  #breakInto(zombie: Zombie, kind: TZombieKind): void {
    const next = this.#pool(kind).acquire();

    next.revive({ x: zombie.pos.x, y: zombie.pos.y }, (zombie.speed / ZOMBIES[zombie.kind].speed) * ZOMBIES[kind].speed, zombie.health);
    next.walk(zombie.facingTo);
    // What was dug up is still worth next to nothing.
    next.raised = zombie.raised;
    next.dig(zombie.dug);
    this.#heave(next, 1);
    // Whatever else hits it this frame finds nothing left of it.
    zombie.health = 0;
    this.#pool(zombie.kind).release(zombie);
    this.#gather();
    this.#on.broke(zombie, kind);
  }

  /**
   * What an elite does as it dies: an explosive one bursts, and a splitting one splits in two.
   *
   * @param zombie The elite, as it dies
   */
  #fallElite(zombie: Zombie): void {
    if (zombie.elite === "explosive") {
      this.#on.erupt({ x: zombie.pos.x, y: zombie.pos.y }, ELITE_BLAST);
    }

    if (zombie.elite === "splitting") {
      const { count, health } = ELITE_SPLIT;
      const speed = zombie.speed / ELITES.splitting.speed;

      for (let index = 0; index < count; index++) {
        const way = wayOf((index / count) * Math.PI * 2);

        this.#arrivals.push({ kind: zombie.kind, health: Math.max(1, Math.round(zombie.maxHealth * health)), speed, at: add(zombie.pos, scale(way, SPLIT_GAP)), raised: false, flung: way });
      }
    }
  }

  /**
   * Sends the zombies around a screamer into a frenzy: they rush, glowing red, a while.
   *
   * @param screamer The zombie that screamed
   */
  #enrage(screamer: Zombie): void {
    for (const zombie of this.bodiesWithin(screamer.bodyCenter, SCREAM.reach)) {
      if (zombie === screamer) {
        continue;
      }

      zombie.rage = SCREAM.seconds;
      this.#dress(zombie);
    }
  }

  /**
   * Keeps the flames up on a zombie that's always alight.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   * @param alight Whether it burns, if it isn't one that always does
   */
  #smolder(zombie: Zombie, seconds: number, alight = false): void {
    if (!ZOMBIES[zombie.kind].fiery && !alight) {
      return;
    }

    zombie.sinceScorch += seconds;

    if (zombie.sinceScorch >= BURN_TICK) {
      zombie.sinceScorch = 0;
      this.#on.burning(zombie);
    }
  }

  /**
   * Checks whether a zombie that fights from afar holds its ground: it has the player in its
   * sights, near enough, but not too near to spit at them. It faces them as it waits for its next
   * spit.
   *
   * @param zombie The zombie
   * @param player The player
   * @returns Whether it holds
   */
  #holds(zombie: Zombie, player: Player): boolean {
    const { keepAway, moves } = ZOMBIES[zombie.kind];
    const gap = distance(zombie.pos, player.pos);

    if (!isDefined(keepAway) || gap > keepAway || gap < ((moves.spit ?? moves.volley)?.minRange ?? 0)) {
      return false;
    }

    const sight = this.#sight(zombie, player);

    if (sight) {
      zombie.brace(sight.direction);
    }

    return isDefined(sight);
  }

  /**
   * Ends a zombie's hit flash once its time is up.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   */
  #fadeFlash(zombie: Zombie, seconds: number): void {
    if (zombie.blink <= 0) {
      return;
    }

    zombie.blink -= seconds;

    if (zombie.blink <= 0) {
      zombie.graphics.material = zombie.look;
    }
  }

  /**
   * Shoves a zombie that survived a hit back along the hit's way, harder the lighter it is, and
   * makes it reel. A zombie mid-charge, or the boss, shrugs both off.
   *
   * @param zombie The zombie
   * @param travel The way the hit travels, or `null`
   * @param knockback How hard the hit shoves a zombie of mass 1
   */
  #reel(zombie: Zombie, travel: TNullable<TVec>, knockback: number): void {
    if (zombie.powers.phase === "active" || zombie.leap) {
      return;
    }

    if (isDefined(travel) && knockback > 0) {
      this.#knock(zombie, travel, knockback);
    }

    if (!isBoss(zombie.kind)) {
      zombie.flinch = SETTINGS.zombie.flinch;
    }
  }

  /**
   * Knocks a zombie some way, the lighter the harder.
   *
   * @param zombie The zombie
   * @param way The way it goes, of any length
   * @param speed How fast it sends one of mass 1
   */
  #knock(zombie: Zombie, way: TVec, speed: number): void {
    addPush(zombie.push, normalize(way), shove(speed, 1, ZOMBIES[zombie.kind].mass), SETTINGS.knockback.most);
  }

  /**
   * Moves a shoved zombie along its push, stopped by walls like any step.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   */
  #shove(zombie: Zombie, seconds: number): void {
    if (zombie.push.x === 0 && zombie.push.y === 0) {
      return;
    }

    // Nothing budges one that's still in the ground.
    if (zombie.dug < 1) {
      haltPush(zombie.push);

      return;
    }

    const moved = stepPush(zombie.push, seconds, SETTINGS.knockback.fade);
    const shoved = { x: zombie.pos.x + moved.x, y: zombie.pos.y + moved.y };
    const next = this.#slide(zombie, shoved);

    zombie.pos.setTo(next.x, next.y);
  }

  /**
   * Finds where a zombie ends up on its way somewhere, stopped by walls and the bases of props.
   *
   * @param zombie The zombie
   * @param to Where it would end with nothing in the way
   * @param kind Which kind goes there, if it isn't the zombie itself
   * @returns Where it ends
   */
  #slide(zombie: Zombie, to: TVec, kind = zombie.kind): TVec {
    const radius = girth(kind);

    return slideCircle(this.#level.grid("zombie"), zombie.pos, to, radius, this.#level.blockersNear(zombie.pos, radius + distance(zombie.pos, to)));
  }

  /**
   * Indexes the zombies by position for neighbor and hit lookups.
   */
  #rebuildHash(): void {
    this.#hash.clear();

    for (const zombie of this.#zombies) {
      this.#hash.insert(zombie, zombie.pos.x, zombie.pos.y);
    }
  }

  /**
   * Sees the player the way a big zombie does: only along a line it could run, so never through a
   * boarded window or a closed door.
   *
   * @param zombie The zombie
   * @param player The player
   * @returns The player's direction and distance, or `null` when out of sight
   */
  #sight(zombie: Zombie, player: Player): TNullable<TPowerTarget> {
    const gap = sub(player.pos, zombie.pos);
    const span = length(gap);

    if (span === 0) {
      return null;
    }

    const direction = normalize(gap);
    const grid = this.#level.grid("zombie");
    const { blocked, position } = traceShot(grid, zombie.pos, direction, span, SIGHT_STEP, () => null);
    const reached = tileAt(grid, position);
    const own = tileAt(grid, player.pos);

    // Up against a prop, such as a car, the player stands on a tile zombies can't: seeing as far as
    // that tile is seeing them, unless the prop itself is in between.
    const seen = !blocked || (reached.x === own.x && reached.y === own.y && this.#level.clearBetween(zombie.pos, player.pos));

    return seen ? { direction, distance: span } : null;
  }

  /**
   * Picks the machine a zombie turns on: the nearest one standing in its reach, if it's nearer than
   * the player, and not so many are at it already. One that lures them is gone to from afar, by as
   * many as hear it. Bosses, and those that fight from afar, pay machines no mind.
   *
   * @param zombie The zombie
   * @param player The player
   * @param machines The machines
   * @returns The machine, or `null`
   */
  #machineFor(zombie: Zombie, player: Player, machines: TMachines): TNullable<TDevice> {
    const { reach, attackers } = SETTINGS.zombie.batter;

    if (singleMinded(zombie.kind)) {
      return null;
    }

    if (zombie.lure && machines.stands(zombie.lure.device)) {
      return zombie.lure.device;
    }

    const free = machines.near(zombie.pos, Math.min(reach, distance(zombie.pos, player.pos)))
      .filter(device => !DEFENSES[device.id].flat && (this.#attackers.get(device) ?? 0) < attackers);
    const nearest = closest(free, device => distance(device.at, zombie.pos), Infinity)?.item ?? null;

    if (!nearest || !this.#level.clearBetween(zombie.pos, nearest.at)) {
      return null;
    }

    return this.#claim(nearest);
  }

  /**
   * Counts one more zombie at what it turned on, so not too many are at it.
   *
   * @param target The machine or the animal
   * @returns It
   */
  #claim<T extends TDevice | TPet>(target: T): T {
    this.#attackers.set(target, (this.#attackers.get(target) ?? 0) + 1);

    return target;
  }

  /**
   * Has a zombie turn on an animal that bit it, for a moment.
   *
   * @param zombie The zombie
   * @param pet The animal
   * @param grudge For how long, and how far off that may get before it lets it be
   */
  provoke(zombie: Zombie, pet: TPet, grudge: TCompanionBite["grudge"]): void {
    zombie.grudge = { pet, reach: grudge.reach, left: grudge.seconds };
  }

  /**
   * Picks the animal a zombie turns on: the one that bit it, or one that came right by it while the player's no nearer,
   * unless enough are at that already. Bosses, and those that fight from afar, pay them no mind.
   *
   * @param zombie The zombie
   * @param player The player it's after
   * @returns The animal, or `null`
   */
  #petFor(zombie: Zombie, player: Player): TNullable<TPet> {
    if (this.#pets.length === 0 || singleMinded(zombie.kind)) {
      return null;
    }

    const { grudge } = zombie;
    const reach = ZOMBIES[zombie.kind].radius + PET_REACH;
    const free = this.#pets.filter(({ pos, girth }) => grudge !== null || distanceSquared(pos, zombie.pos) <= (reach + girth) ** 2)
      .filter(pet => (this.#attackers.get(pet) ?? 0) < PET_ATTACKERS);
    const nearest = free.length > 0 && closest(free, (pet) => {
      const gap = distance(pet.pos, zombie.pos);

      return grudge && pet === grudge.pet && gap <= grudge.reach ? 0 : gap - pet.girth;
    }, Math.min(reach, distance(zombie.pos, player.pos)))?.item;

    if (!nearest || !this.#level.clearBetween(zombie.pos, nearest.pos)) {
      return null;
    }

    return this.#claim(nearest);
  }

  /**
   * Has a zombie that reached an animal strike it, as it would a player: a wind-up first, then a blow at a time.
   *
   * @param zombie The zombie
   * @param pet The animal
   * @param seconds The frame time
   * @returns Whether it's close enough to
   */
  #maul(zombie: Zombie, pet: TPet, seconds: number): boolean {
    const way = sub(pet.pos, zombie.pos);

    if (length(way) > ZOMBIES[zombie.kind].radius + pet.girth + STRIKE_REACH) {
      return false;
    }

    zombie.stalled = 0;
    pet.hurt(this.#blow(zombie, way, seconds));

    return true;
  }

  /**
   * Has a zombie strike at someone it's close enough to, a blow at a time once it's wound up.
   *
   * @param zombie The zombie
   * @param way The way to them
   * @param seconds The frame time
   * @returns How hard the blow that lands this frame is, or 0 with none
   */
  #blow(zombie: Zombie, way: TVec, seconds: number): number {
    zombie.strike(normalize(way));
    zombie.attackCooldown -= seconds;

    if (zombie.attackCooldown > 0) {
      return 0;
    }

    zombie.attackCooldown = SETTINGS.zombie.attackCooldown;

    return SETTINGS.zombie.damage * ZOMBIES[zombie.kind].damage * this.might;
  }

  /**
   * Has a zombie that reached a machine strike it, a blow at a time for its kind's damage.
   *
   * @param zombie The zombie
   * @param machine The machine it turned on
   * @param machines The machines
   * @param seconds The frame time
   * @returns Whether it's close enough to
   */
  #batter(zombie: Zombie, machine: TDevice, machines: TMachines, seconds: number): boolean {
    const { radius, damage } = ZOMBIES[zombie.kind];

    if (distance(zombie.pos, machine.at) > radius + MACHINE_RADIUS + STRIKE_REACH) {
      return false;
    }

    zombie.stalled = 0;
    zombie.striking += seconds;
    zombie.strike(normalize(sub(machine.at, zombie.pos)));

    if (zombie.striking >= SETTINGS.zombie.batter.blowSeconds) {
      zombie.striking = 0;
      machines.strike(machine, damage);
    }

    return true;
  }

  /**
   * Checks whether no wall stands between two spots.
   *
   * @param from One spot
   * @param to The other
   * @returns Whether the way is open
   */
  #openTo(from: TVec, to: TVec): boolean {
    const gap = sub(to, from);
    const span = length(gap);

    return span === 0 || !traceShot(this.#level.grid("zombie"), from, normalize(gap), span, SIGHT_STEP, () => null).blocked;
  }

  /**
   * Runs a big zombie's charge and slam. While one is warming up, landing or wearing off, the
   * zombie does nothing else.
   *
   * @param zombie The zombie
   * @param player The player
   * @param seconds The frame time
   * @param machines The machines a charge runs over
   * @param breakables The walls a charge rams
   * @returns Whether a move took the zombie's turn
   */
  #usePowers(zombie: Zombie, player: Player, seconds: number, machines: TMachines, breakables: TBreakables): boolean {
    const { moves, damage, radius } = ZOMBIES[zombie.kind];

    if (Object.keys(moves).length === 0) {
      return false;
    }

    const sight = this.#sight(zombie, player);
    // One held by water has its feet full: it starts nothing new.
    const step = stepPowers(zombie.powers, moves, zombie.grip === 0 && zombie.powers.phase === "ready" ? null : sight, seconds);

    if (step.state.move === "leap" && step.state.phase === "active" && zombie.powers.phase === "windup") {
      zombie.leap = { from: { x: zombie.pos.x, y: zombie.pos.y }, to: { x: player.pos.x, y: player.pos.y } };
      this.#on.leapt(zombie);
    }

    const setsOff = step.state.move === "charge" && step.state.phase === "active" && zombie.powers.phase === "windup";

    zombie.powers = step.state;

    if (setsOff) {
      this.#on.charged(zombie);
    }

    if (isDefined(step.lands)) {
      this.#land(zombie, step.lands, player, sight);
    }

    const { phase, move, direction } = zombie.powers;

    if (phase === "ready") {
      return false;
    }

    if (zombie.leap) {
      this.#soar(zombie, zombie.leap, 1 - zombie.powers.timer / (moves.leap?.duration ?? 1), seconds);

      return true;
    }

    if (phase !== "active" || move !== "charge") {
      zombie.trampled.clear();
      zombie.brace(phase === "windup" ? direction : normalize(sub(player.pos, zombie.pos)));

      return true;
    }

    // Charging: a straight dash, stopped by walls or by running into a player.
    const dash = zombie.speed * zombie.grip * SETTINGS.powers.chargeSpeed * seconds;
    const ahead = add(zombie.pos, scale(direction, dash));
    const next = this.#slide(zombie, ahead);
    const moved = distance(next, zombie.pos);

    zombie.pos.setTo(next.x, next.y);
    zombie.rush(direction);

    // Running into a barrel bursts it.
    for (const barrel of this.#level.barrelsWithin(zombie.pos, radius + RAM_REACH)) {
      this.#on.rammed(barrel);
    }

    // A machine in its path is run over, once a charge, whether it stands or lies flat.
    for (const machine of machines.near(zombie.pos, radius + RAM_REACH)) {
      if (!zombie.trampled.has(machine)) {
        zombie.trampled.add(machine);
        machines.strike(machine, damage * SETTINGS.zombie.batter.chargeBlows);
      }
    }

    // So is a wall or a prop set down that it runs into, which stops it unless that breaks it.
    const wall = moved < dash ? inTheWay(zombie.pos, direction, radius + SETTINGS.zombie.smash.reach, breakables) : null;

    if (wall && !zombie.trampled.has(wall.whole ?? wall)) {
      zombie.trampled.add(wall.whole ?? wall);
      wall.struck(damage * SETTINGS.zombie.batter.chargeBlows);

      return true;
    }

    // An animal in its path is thrown aside, once a charge, and doesn't stop it.
    for (const pet of this.#pets) {
      if (distance(zombie.pos, pet.pos) <= radius + pet.girth + SETTINGS.powers.chargeGrace && !zombie.trampled.has(pet)) {
        zombie.trampled.add(pet);
        pet.hurt(SETTINGS.zombie.damage * damage * SETTINGS.powers.chargeDamage);
        pet.shove(direction, SETTINGS.powers.chargeShove);
      }
    }

    const run = this.#chases.filter(other => distance(zombie.pos, other.player.pos) <= radius + SETTINGS.player.radius + SETTINGS.powers.chargeGrace);

    if (run.length > 0) {
      for (const { player: hit } of run) {
        hit.hurt(SETTINGS.zombie.damage * damage * SETTINGS.powers.chargeDamage);
        hit.shove(direction, SETTINGS.powers.chargeShove);
      }
    }

    if (run.length > 0 || moved < dash * STALLED) {
      zombie.powers = endCharge(zombie.powers, moves);
      this.#on.crashed(zombie);
    }

    return true;
  }

  /**
   * Carries a leaping zombie through the air: over the crowd and what lies about, but never through
   * a wall.
   *
   * @param zombie The zombie
   * @param leap Where it started and where it lands
   * @param leap.from Where it started
   * @param leap.to Where it lands
   * @param share How far through its leap it is, from 0 to 1
   * @param seconds The frame time
   */
  #soar(zombie: Zombie, { from, to }: { readonly from: TVec; readonly to: TVec }, share: number, seconds: number): void {
    const way = sub(to, from);
    const at = add(from, scale(way, share));
    const next = slideCircle(this.#level.grid("zombie"), zombie.pos, at, girth(zombie.kind), []);

    zombie.pos.setTo(next.x, next.y);
    zombie.hop(Math.sin(share * Math.PI) * Math.min(LEAP.highest, length(way) * LEAP.arc));
    zombie.swivel = Infinity;
    zombie.rush(normalize(way));
    zombie.unseen = Math.max(0, zombie.unseen - seconds);
  }

  /**
   * Lands a move the moment its warning ends: a slam shakes the ground, a spit or volley flies at
   * the player, a scream rouses the zombies around, and a summons calls more. A leap lands once it's
   * through the air, hard on anyone still there.
   *
   * @param zombie The zombie
   * @param move The move
   * @param player The player
   * @param sight The player, as the zombie sees them, if it does
   */
  #land(zombie: Zombie, move: TPowerMove, player: Player, sight: TNullable<TPowerTarget>): void {
    const rules = ZOMBIES[zombie.kind].moves[move];

    switch (move) {
      case "slam":
        this.#on.slam(zombie.pos.clone());
        break;

      case "spit":
        this.#on.hurl(zombie, [{ x: player.pos.x, y: player.pos.y }]);
        break;

      case "volley": {
        // A fan around the way to the player, as far as the player stands.
        const count = rules?.count ?? 1;
        const spread = rules?.spread ?? 0;
        const way = sight?.direction ?? zombie.facingTo;
        const reach = sight?.distance ?? distance(zombie.pos, player.pos);
        const targets = Array.from({ length: count }, (_, index) => add(zombie.pos, scale(rotate(way, count > 1 ? (index / (count - 1) - 0.5) * spread : 0), reach)));

        this.#on.hurl(zombie, targets);
        break;
      }

      case "scream":
        this.#enrage(zombie);
        this.#on.scream(zombie);
        break;

      case "summon":
        this.#on.summon(zombie, rules?.count ?? 1);
        break;

      case "leap": {
        const { damage, radius } = ZOMBIES[zombie.kind];
        const boss = isBoss(zombie.kind);
        // Where they stand as it comes down, before it throws them. A boss comes down like a slam, which has already
        // hurt whoever's under it, and sees to the animals altogether.
        const under = [
          ...this.#chases.map(({ player: hit }) => ({ hit, away: sub(hit.nearest(zombie.pos), zombie.pos), body: SETTINGS.player.radius })),
          ...(boss ? [] : this.#pets).map(hit => ({ hit, away: sub(hit.pos, zombie.pos), body: hit.girth })),
        ];

        zombie.leap = null;
        zombie.hop(0);
        this.#on.landed(zombie);

        for (const { hit, away, body } of under) {
          if (length(away) > radius + body + LEAP.reach) {
            continue;
          }

          if (!boss) {
            hit.hurt(SETTINGS.zombie.damage * damage * LEAP.damage * this.might);
          }

          hit.shove(length(away) > 0 ? normalize(away) : zombie.facingTo, LEAP.shove);
        }
        break;
      }

      case "charge":
        break;
    }
  }

  /**
   * Walks a zombie toward the player, or what else it turned on, pushed apart from its neighbors
   * and out of walls. A zombie whose path leads into a boarded window stops there and tears the
   * boards off one by one, and one held up against a prop strikes it until it breaks, or finds a way
   * round it.
   *
   * @param zombie The zombie
   * @param chase The way to the player
   * @param quarry Where the machine or the animal it turned on is, or `null`
   * @param seconds The frame time
   * @param breakables The props it can break through
   */
  #move(zombie: Zombie, chase: TChase, quarry: TNullable<TVec>, seconds: number, breakables: TBreakables): void {
    const { field } = chase;

    if (!field) {
      return;
    }

    const position = zombie.pos;
    const path = this.#level.grid("path");
    const tile = this.#level.wayTile(position);
    const route = flowDirection(path, field, tile);
    const window = boardedWindowAhead(this.#level.data, this.#level.state, tile, route);
    const radius = ZOMBIES[zombie.kind].radius;

    // A zombie walks right up to a boarded window before it tears at the boards, swinging.
    if (window && inWindow(this.#level.data.grid, window, position, radius + TEAR_REACH)) {
      zombie.striking += seconds;
      zombie.strike(route);

      if (zombie.striking >= SETTINGS.windows.tearSeconds) {
        zombie.striking = 0;
        this.#level.changeBoards(window, -1);
        this.#on.tear(window, zombie);
      }

      return;
    }

    // A reeling zombie staggers forward slower, a chilled one drags its feet, and a frenzied one
    // rushes.
    const step = zombie.speed * zombie.grip * seconds * (zombie.flinch > 0 ? SETTINGS.zombie.flinchSpeed : 1) * (zombie.chill > 0 ? zombie.slow : 1) * (zombie.rage > 0 ? SCREAM.haste : 1);
    const goal = this.#nextTurn(zombie, step) ?? quarry ?? (flowDistance(path, field, tile) <= DIRECT_CHASE_TILES ? chase.ground : null);
    const heading = goal ? normalize(sub(goal, position)) : route;

    // Held by water, it walks on the spot: nothing else is in its way.
    if (zombie.grip === 0) {
      zombie.stalled = 0;
    }

    if (this.#smash(zombie, heading, chase, quarry, field, breakables, seconds)) {
      return;
    }

    zombie.striking = 0;

    let pushX = 0;
    let pushY = 0;

    this.#hash.query(position.x, position.y, radius + LARGEST_RADIUS, (other) => {
      if (other === zombie) {
        return;
      }

      const dx = position.x - other.pos.x;
      const dy = position.y - other.pos.y;
      const gap = distance(position, other.pos);
      const overlap = radius + ZOMBIES[other.kind].radius - gap;

      if (overlap <= 0) {
        return;
      }

      if (gap === 0) {
        pushX += Math.random() - 0.5;
        pushY += Math.random() - 0.5;

        return;
      }

      pushX += (dx / gap) * overlap * SEPARATION;
      pushY += (dy / gap) * overlap * SEPARATION;
    });

    // One going round something often has to step back first, so the crowd leaning on it from behind
    // doesn't hold it there: neither would ever move again.
    const against = zombie.detour.length > 0 ? Math.min(0, pushX * heading.x + pushY * heading.y) : 0;
    const moved = {
      x: position.x + heading.x * (step - against) + pushX,
      y: position.y + heading.y * (step - against) + pushY,
    };
    const kept = this.#chases.reduce<TVec>((at, { player }) => keepAway(at, player.pos, radius + SETTINGS.player.radius), moved);
    const next = this.#slide(zombie, kept);

    const walked = strides(zombie.stride, distance(position, next), SETTINGS.audio.zombieStride);

    zombie.stride = walked.carry;

    // Held up is getting nowhere the way it heads, however much the crowd jostles it aside, or
    // shuffling back and forth on the spot, as its route turns one way and back at a tile's edge.
    if (dot(sub(next, position), heading) >= step * SETTINGS.zombie.smash.stallShare && distance(next, zombie.foothold) > FOOTHOLD) {
      zombie.stalled = 0;
      zombie.foothold.x = next.x;
      zombie.foothold.y = next.y;
    }
    else {
      zombie.stalled += seconds;
    }

    if (walked.steps > 0) {
      this.#on.step(zombie);
    }

    zombie.pos.setTo(next.x, next.y);
    zombie.walk(heading);
  }

  /**
   * Has a zombie held up a while against a prop the player set down ahead, or a wall they built in its
   * way, strike it, a blow at a time for its kind's damage, until it breaks. Held up by anything else, such
   * as the end of a wall it's walking round, it looks for a way round.
   *
   * @param zombie The zombie
   * @param heading The way it heads, a unit vector
   * @param chase The way to the player
   * @param quarry What it turned on instead, or `null`: no route leads there, so it breaks what's between
   * @param field The flow field toward the player
   * @param breakables The props it can break through
   * @param seconds The frame time
   * @returns Whether it's striking a prop
   */
  #smash(zombie: Zombie, heading: TVec, chase: TChase, quarry: TNullable<TVec>, field: TFlowField, breakables: TBreakables, seconds: number): boolean {
    const { stallSeconds, reach, blowSeconds } = SETTINGS.zombie.smash;

    if (zombie.stalled < stallSeconds) {
      return false;
    }

    const { radius, damage } = ZOMBIES[zombie.kind];
    const prop = inTheWay(zombie.pos, heading, radius + reach, breakables);

    if (!prop || (!quarry && this.#passing(zombie, prop, field))) {
      if (this.#touches(zombie, chase)) {
        zombie.stalled = 0;
      }
      else {
        this.#goRound(zombie, chase.ground, field, breakables);
      }

      return false;
    }

    zombie.striking += seconds;
    zombie.strike(normalize(sub(boxMiddle(prop.base), zombie.pos)));

    if (zombie.striking >= blowSeconds) {
      zombie.striking = 0;
      prop.struck(damage);
    }

    return true;
  }

  /**
   * Checks whether a zombie only brushes a wall the player built or a car as its route leads past, rather than
   * through it. One already on its way round something isn't, so it breaks what still holds it up.
   *
   * @param zombie The zombie
   * @param item What holds it up
   * @param field The flow field toward the player
   * @returns Whether it does
   */
  #passing(zombie: Zombie, item: TBreakable, field: TFlowField): boolean {
    const path = this.#level.grid("path");
    const tile = this.#level.wayTile(zombie.pos);
    const way = flowDirection(path, field, tile);
    const next = { x: tile.x + Math.round(way.x), y: tile.y + Math.round(way.y) };

    if (zombie.detour.length > 0) {
      return false;
    }

    // Routes reckon with what stands there for good. Over a car with someone at its wheel they lead as over open road.
    return this.#level.walled(tileAt(path, boxMiddle(item.base)))
      ? !this.#level.walled(next)
      : isDefined(item.whole) && !inBox(tileCenter(path, next), item.base);
  }

  /**
   * Has a zombie held up look for a way round what's in its way, since routes pass over small props.
   * Shut in by things the player set down, it heads for one to break through instead. Held up by
   * the crowd alone, it waits its turn.
   *
   * @param zombie The zombie
   * @param ground The ground nearest the player
   * @param field The flow field toward the player
   * @param breakables The props it can break through
   */
  #goRound(zombie: Zombie, ground: TVec, field: TFlowField, breakables: TBreakables): void {
    const { looks, retrySeconds } = SETTINGS.zombie.detour;
    const radius = girth(zombie.kind);

    if (this.#level.blockersNear(zombie.pos, radius + SETTINGS.zombie.smash.reach).length === 0) {
      zombie.stalled = 0;
      zombie.detour = [];

      return;
    }

    if (this.#sought) {
      return;
    }

    const reach = Math.max(...looks.map(look => look.reach)) + radius;
    const around = this.#level.blockersNear(zombie.pos, reach);
    const placed = new Set(breakables.near(zombie.pos, reach).map(item => item.blocks));
    const standing = around.filter(box => !placed.has(box));

    this.#sought = true;
    zombie.detour = this.#wayRound(zombie, ground, field, around) ?? (standing.length < around.length ? this.#wayRound(zombie, ground, field, standing) : null) ?? [];
    zombie.stalled = zombie.detour.length > 0 ? 0 : -retrySeconds;
  }

  /**
   * Finds a way for a zombie round the small props about it, on to ground well nearer the player, or
   * right up to them.
   *
   * @param zombie The zombie
   * @param ground The ground nearest the player
   * @param field The flow field toward the player
   * @param boxes The bases it can't walk through
   * @returns Where it turns along the way, or `null` with no way round near
   */
  #wayRound(zombie: Zombie, ground: TVec, field: TFlowField, boxes: readonly TBox[]): TNullable<TVec[]> {
    const { radius } = ZOMBIES[zombie.kind];
    const grid = this.#level.grid("zombie");
    const path = this.#level.grid("path");
    const from = { x: zombie.pos.x, y: zombie.pos.y };
    const walk = (at: TVec): number => flowDistance(path, field, this.#level.wayTile(at));
    const near = walk(from) - DETOUR_GAIN;
    const touching = radius + SETTINGS.player.radius;
    const fits = (at: TVec): boolean => resolveCircle(grid, at, girth(zombie.kind) - DETOUR_SLIP, boxes) === at;

    for (const { cell, reach } of SETTINGS.zombie.detour.looks) {
      const way = findDetour(from, cell, reach, fits, (at) => {
        const left = walk(at);

        // Beside the player, with nothing left to hold it off the last step.
        return (left < Infinity && left <= near)
          || (distance(at, ground) <= touching + cell && fits(add(ground, scale(normalize(sub(at, ground)), touching))) && this.#level.clearBetween(at, ground));
      });

      if (way) {
        return way;
      }
    }

    return null;
  }

  /**
   * Gets where a zombie taking a way round heads next, dropping the turns it has reached.
   *
   * @param zombie The zombie
   * @param step How far it walks this frame
   * @returns The next turn, or `null` when it's on no way round
   */
  #nextTurn(zombie: Zombie, step: number): TNullable<TVec> {
    while (zombie.detour[0] && distance(zombie.detour[0], zombie.pos) <= Math.max(step, STRIKE_REACH)) {
      zombie.detour.shift();
    }

    return zombie.detour[0] ?? null;
  }

  /**
   * Checks whether a zombie is close enough to hit the player: touching them, as near as it can get
   * to a player up against a prop, or reaching past a small one that keeps it from them.
   *
   * @param zombie The zombie
   * @param chase The way to the player
   * @returns Whether it is
   */
  #touches(zombie: Zombie, chase: TChase): boolean {
    const { ground, player: { pos: target, riding } } = chase;
    const { radius } = ZOMBIES[zombie.kind];

    // What they ride takes its blows.
    if (riding) {
      return false;
    }

    const past = distance(target, zombie.pos) - radius - SETTINGS.player.radius - STRIKE_REACH;

    if (past <= 0) {
      return true;
    }

    if (past > PROP_REACH) {
      return false;
    }

    // In a corner, walls either side hold its body off the nearest ground by its radius both ways.
    if (distance(ground, target) > 0 && distance(ground, zombie.pos) <= radius * Math.SQRT2 + STRIKE_REACH) {
      return true;
    }

    // Past the prop in its way, or, with no way round, out of whatever gap it's wedged in, but never through a
    // wall the player built, which has to break first.
    return (zombie.stalled < 0 || isDefined(this.#smallPropAhead(zombie, normalize(sub(target, zombie.pos))))) && this.#level.openBetween(zombie.pos, target);
  }

  /**
   * Finds the small prop a zombie is pressed against the way it heads, such as a barrel or a street
   * light.
   *
   * @param zombie The zombie
   * @param heading The way it heads, a unit vector
   * @returns The prop's base, or `null`
   */
  #smallPropAhead(zombie: Zombie, heading: TVec): TNullable<TBox> {
    const reach = ZOMBIES[zombie.kind].radius + SETTINGS.zombie.smash.reach;

    return blockingAhead(zombie.pos, heading, reach, this.#level.blockersNear(zombie.pos, reach), box => box);
  }

  /**
   * Lets a zombie hit the player while it touches them: a wind-up after first contact, then one
   * hit per cooldown. Losing contact resets the wind-up.
   *
   * @param zombie The zombie
   * @param chase The way to the player
   * @param seconds The frame time
   */
  #attack(zombie: Zombie, chase: TChase, seconds: number): void {
    const { player } = chase;

    if (!this.#touches(zombie, chase)) {
      zombie.attackCooldown = SETTINGS.zombie.windUp;

      return;
    }

    const blow = this.#blow(zombie, sub(player.pos, zombie.pos), seconds);

    if (blow > 0) {
      player.hurt(blow);
      this.#on.struck(zombie);
    }
  }
}

/**
 * Whether a kind of zombie goes after no one but the players: bosses, and those that fight from afar.
 *
 * @param kind The kind
 * @returns Whether it does
 */
function singleMinded(kind: TZombieKind): boolean {
  return isBoss(kind) || isDefined(ZOMBIES[kind].keepAway);
}

/**
 * Gets how far a kind of zombie keeps from walls and props: its body's radius, or for the biggest,
 * just short of half a tile, so it squeezes through every gap its route leads through.
 *
 * @param kind The kind
 * @returns The radius
 */
function girth(kind: TZombieKind): number {
  return Math.min(ZOMBIES[kind].radius, SETTINGS.tileSize / 2 - 0.5);
}
