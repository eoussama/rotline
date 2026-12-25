import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TBulletKind, TShot } from "../actors/bullet";
import type { Zombie } from "../actors/characters/zombie";
import type { TBlast, TGunId, TShatter } from "../content/weapons";
import type { TBulletIn } from "../core/car-marks";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Carrying } from "./carrying";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { Rivals } from "./rivals";

import { isDefined } from "@eoussama/core";

import { Bullet } from "../actors/bullet";
import { Player } from "../actors/characters/player";
import { RIVAL_HARM } from "../content/versus";
import { isBoss } from "../content/zombies";
import { rollCrit } from "../core/crit";
import { pickTarget } from "../core/defenses";
import { bendToward, bounceDirection, rocketSpeed, ShotPath, traceBeam, traceShot } from "../core/shot";
import { closest, distance, dot, normalize, rotate, scale, sub } from "../core/vec";
import { shotHarm } from "../core/versus";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";
import { asSeen } from "./rivals";



/**
 * The longest distance a bullet moves between hit checks, so fast bullets cannot skip past
 * a zombie between frames.
 */
const MAX_STEP = 6;

/**
 * What a splinter keeps of the shot it split from: a share of its damage and of its flight, and
 * the angle between splinters, fanned out across its path.
 */
const SPLINTER = { damage: 0.7, life: 0.5, gap: 0.7 } as const;

/**
 * How far off a seeking shot sees a zombie, and how far to either side of its path, as the cosine of
 * the angle.
 */
const SEEK = { reach: 150, ahead: 0.4 } as const;

/**
 * How nearly the same way two directions point to count as one, as the cosine of the angle between.
 */
const STRAIGHT = 0.9999;

/**
 * How much of its reach lightning that finds nothing crackles out to.
 */
const FIZZLE = 0.55;

/**
 * The breakable things bullets strike: props lying about and those the player set down.
 */
export type TShootables = Pick<Carrying, "bodyAt" | "hit" | "near">;

/**
 * What the bullet system reports as bullets fly.
 */
export interface TBulletListeners {
  /** A shot set off: from where, which way, what it carries, and where whoever fired it stands and what they ride */
  readonly fired: (from: TVec, direction: TVec, shot: TShot, feet: TVec, ridden: TNullable<number>) => void;
  /** A bullet struck a wall: where, just inside it, and the way it flew */
  readonly wall: (position: TVec, direction: TVec) => void;
  /** A shot of any kind, a beam or a lick of flame too, was stopped by a bigger prop: which, what it carries, how hard it hit, and where, on the ground, and the way it flew */
  readonly stopped: (prop: number, shot: TShot, damage: number, into: TBulletIn) => void;
  /**
   * A bullet struck a zombie: whether that killed it, what the shot carried, whether it was a critical hit, and
   * the zombie, or `null` for a rival in a match
   */
  readonly struck: (killed: boolean, shot: TShot, critical: boolean, zombie: TNullable<Zombie>) => void;
  /** A frozen zombie burst into shards as it died: where, how its shards fly, and how hard the hit was */
  readonly shattered: (at: TVec, shatter: TShatter, damage: number) => void;
  /** A bullet stopped, for any reason: where it was fired from and each point it turned at, and where it ended */
  readonly ended: (path: readonly TVec[], end: TVec) => void;
  /** A shot that bursts went off: where, its blast, and what flew */
  readonly burst: (at: TVec, blast: TBlast, kind: TBulletKind) => void;
  /** A rocket flew on: where it is, and the way it flies, in radians */
  readonly rocket: (at: TVec, angle: number) => void;
  /** A hit arced on to another zombie: from where, to where */
  readonly arc: (from: TVec, to: TVec) => void;
  /** A shot slowed a zombie with cold, at its body */
  readonly chilled: (at: TVec) => void;
  /** A kill gave a round back to the gun that fired it */
  readonly refund: (gun: TGunId) => void;
}

/**
 * Fires, moves and recycles bullets, and applies their hits to the horde.
 */
export class Bullets {
  /** The players that shots strike besides the horde, in a match against each other */
  rivals: TNullable<Rivals> = null;

  readonly #level: Level;
  readonly #turn: Turn;
  readonly #on: TBulletListeners;
  readonly #bullets: ActorPool<Bullet>;
  readonly #things: () => TShootables;

  /**
   * Creates the bullet system.
   *
   * @param scene The scene bullets are added to
   * @param level The level, whose walls and closed doors stop bullets
   * @param turn Whose turn it is
   * @param on What to call as bullets strike walls and stop, in the turn of whoever fired them
   * @param things Gets the breakable things bullets strike, in the town as it is now
   */
  constructor(scene: Scene, level: Level, turn: Turn, on: TBulletListeners, things: () => TShootables) {
    this.#level = level;
    this.#turn = turn;
    this.#on = on;
    this.#things = things;
    this.#bullets = new ActorPool<Bullet>(scene, () => new Bullet());
  }

  /**
   * Fires a bullet.
   *
   * @param position Where it starts
   * @param direction Its unit direction
   * @param shot What it carries
   * @param feet Where whoever fires it stands
   * @param ridden The big prop they ride, such as a car, which it flies past, or `null`
   * @param skip Zombies it passes without striking
   */
  fire(position: TVec, direction: TVec, shot: TShot, feet: TVec = below(position), ridden: TNullable<number> = null, skip: Iterable<unknown> = []): void {
    // One standing right at breakable things, such as a wall of them, shoots over them.
    const over = [position, below(position)].flatMap(point => this.#things().near(point, SETTINGS.carry.shootOver));

    const bullet = this.#bullets.acquire();

    bullet.owner = this.#turn.seat;
    bullet.foretold = this.#turn.foretold;
    bullet.launch(position, direction, shot, this.#path(position, feet, ridden), over, skip);
    this.#on.fired(position, direction, shot, feet, ridden);
  }

  /**
   * Fires a beam: an instant line through everyone along it, stopped only by walls.
   *
   * @param from Where it starts
   * @param direction Its unit direction
   * @param reach How far it reaches
   * @param shot What it carries
   * @param horde The horde it strikes
   * @param feet Where whoever fires it stands
   * @param ridden The big prop they ride, which it passes, or `null`
   * @returns Where it ended
   */
  beam(from: TVec, direction: TVec, reach: number, shot: TShot, horde: Horde, feet: TVec, ridden: TNullable<number>): TVec {
    const path = new ShotPath(from, feet, position => this.#level.solidToShots(position, ridden), undefined, ridden);
    const { end, stop, hits } = traceBeam(from, direction, reach, MAX_STEP, position => this.#bodiesAt(position, horde), position => path.reach(position));

    for (const body of hits) {
      this.#strike(body, shot, direction, horde);
    }

    this.#on.ended([from], end);

    if (stop) {
      this.#stopped(stop, direction, path, shot, shot.damage);
    }

    return end;
  }

  /**
   * Strikes with lightning: it leaps to the nearest body ahead in sight, whatever the exact aim,
   * and on from there as the shot chains. With none ahead it crackles out in the air.
   *
   * @param from Where it leaves the gun
   * @param direction The way it's aimed, a unit vector
   * @param reach How far off the first zombie can be
   * @param cone How far to either side of the aim it can be, in radians
   * @param shot What it carries
   * @param horde The horde it strikes
   * @param feet Where whoever fires it stands
   * @param ridden The big prop they ride, which it passes, or `null`
   */
  bolt(from: TVec, direction: TVec, reach: number, cone: number, shot: TShot, horde: Horde, feet: TVec, ridden: TNullable<number>): void {
    // Aimed from the shooter's body, not the end of the barrel, which reaches past a zombie up close.
    const hip = sub(from, scale(direction, distance(from, feet)));
    const far = reach + distance(from, feet);
    const ahead = [...horde.bodiesWithin(hip, far), ...this.rivals?.bodiesWithin(hip, far) ?? []].filter(({ bodyCenter }) => dot(normalize(sub(bodyCenter, hip)), direction) >= Math.cos(cone));
    const target = pickTarget(from, ahead, ({ bodyCenter }) => this.#level.clearShot(from, feet, bodyCenter, ridden));

    if (!target) {
      const path = new ShotPath(from, feet, position => this.#level.solidToShots(position, ridden));

      this.#on.arc(from, traceShot(null, from, rotate(direction, (Math.random() - 0.5) * cone), reach * FIZZLE, MAX_STEP, () => null, position => path.reach(position)).position);

      return;
    }

    this.#on.arc(from, target.bodyCenter);
    this.#strike(target, shot, normalize(sub(target.bodyCenter, hip)), horde);
  }

  /**
   * Tells which of the bigger props stopped a shot, if one did.
   *
   * @param at Where it was stopped, as drawn
   * @param direction The way it flew
   * @param path Its path
   * @param shot What it carries
   * @param damage How hard it hit
   */
  #stopped(at: TVec, direction: TVec, path: ShotPath, shot: TShot, damage: number): void {
    const ground = path.ground(at);
    const prop = this.#level.stoppedBy(ground, path.past, path.ridden);

    if (isDefined(prop)) {
      this.#on.stopped(prop, shot, damage, { at: ground, way: direction });
    }
  }

  /**
   * Removes every bullet.
   */
  reset(): void {
    this.#bullets.reset();
  }

  /**
   * Moves every bullet, stopping it at walls, and at the first zombie it touches once its piercing
   * runs out.
   *
   * @param horde The horde bullets can hit
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    if (this.#turn.lags.length === 0) {
      this.#bullets.sweep(bullet => this.#turn.as(bullet.owner, () => this.#step(bullet, horde, seconds)));

      return;
    }

    // The shots of someone far away strike what they saw them strike.
    for (const owner of new Set(this.#bullets.active.map(bullet => bullet.owner))) {
      const act = (): void => this.#bullets.sweep(bullet => bullet.owner !== owner || this.#step(bullet, horde, seconds));

      this.#turn.as(owner, () => asSeen(horde, this.rivals, act));
    }
  }

  /**
   * Finds everyone a beam strikes at a point.
   *
   * @param position The point
   * @param horde The horde
   * @returns The zombies, and in a match the rivals
   */
  #bodiesAt(position: TVec, horde: Horde): (Zombie | Player)[] {
    const zombies = horde.bodiesAt(position);

    return this.rivals ? [...zombies, ...this.rivals.bodiesAt(position)] : zombies;
  }

  /**
   * Moves a bullet on for a frame, and shows its trail once it's done.
   *
   * @param bullet The bullet
   * @param horde The zombies it can hit
   * @param seconds The frame time
   * @returns Whether it's still flying
   */
  #step(bullet: Bullet, horde: Horde, seconds: number): boolean {
    const flying = this.#turn.foretell(() => this.#fly(bullet, horde, seconds), bullet.foretold);

    if (!flying && bullet.kind !== "rocket") {
      this.#on.ended(bullet.path, bullet.pos);
    }

    return flying;
  }

  /**
   * The bullets in flight.
   *
   * @returns The bullets
   */
  get flying(): readonly Bullet[] {
    return this.#bullets.active;
  }

  /**
   * Works out what a bullet flies into: walls, bigger props, and the ground a tall prop hides, which
   * is out of sight, so out of reach. One fired from behind a tall prop, from the muzzle or from the
   * ground below it, flies past that prop, and one fired from something ridden, such as a car, past it.
   *
   * @param from Where it's fired from
   * @param feet Where whoever fires it stands
   * @param ridden The big prop they ride, or `null`
   * @returns Its path
   */
  #path(from: TVec, feet: TVec, ridden: TNullable<number>): ShotPath {
    const behind = new Set([from, below(from), feet].flatMap(point => this.#level.coversAt(point)));

    if (isDefined(ridden)) {
      behind.add(ridden);
    }

    return new ShotPath(from, feet, position => this.#level.solidToShots(position, ridden) || this.#level.coversAt(position).some(index => !behind.has(index)), behind, ridden);
  }

  /**
   * Moves one bullet in small steps, checking for hits along the way: a breakable thing it flies
   * into takes its damage and stops it.
   *
   * @param bullet The bullet
   * @param horde The horde it can hit
   * @param seconds The frame time
   * @returns Whether the bullet is still flying
   */
  #fly(bullet: Bullet, horde: Horde, seconds: number): boolean {
    bullet.life -= seconds;

    const rocket = bullet.kind === "rocket";

    if (bullet.life <= 0) {
      if (rocket) {
        this.#burst(bullet.pos, bullet.shot);
      }

      return false;
    }

    if (rocket) {
      bullet.speed = rocketSpeed(bullet.speed, bullet.shot.speed, seconds);
      this.#on.rocket({ x: bullet.pos.x, y: bullet.pos.y }, Math.atan2(bullet.direction.y, bullet.direction.x));
    }

    if (isDefined(bullet.shot.homing)) {
      this.#seek(bullet, horde, bullet.shot.homing * seconds);
    }

    const things = this.#things();
    const stream = bullet.kind === "flame" || bullet.kind === "frost";
    // Streams lick past breakable things rather than wearing them down.
    const strikes = (position: TVec): boolean => !stream && isDefined(things.bodyAt(position, bullet.over));
    // Small props stop bullets too, unless they're low.
    const struckAt = (position: TVec): boolean => this.#level.stopsShots(position)
      || isDefined(this.#level.barrelAt(position))
      || strikes(position);
    const stops = (position: TVec): boolean => bullet.flight?.reach(position) === true || struckAt(position);
    const result = traceShot(null, bullet.pos, bullet.direction, bullet.speed * seconds, MAX_STEP, position => horde.bodyAt(position, zombie => bullet.hits.has(zombie)) ?? this.rivals?.bodyAt(position, player => bullet.hits.has(player)) ?? null, stops);

    bullet.pos.setTo(result.position.x, result.position.y);

    const thing = result.blocked && strikes(result.position) ? things.bodyAt(result.position, bullet.over) : null;

    if (thing) {
      things.hit(thing, bullet.damage);
      this.#burst(result.position, bullet.shot);

      return false;
    }

    if (result.blocked) {
      // Something small in front of a bigger prop takes the shot for it.
      if (bullet.flight && !struckAt(result.position)) {
        this.#stopped(result.position, bullet.direction, bullet.flight, bullet.shot, bullet.damage);
      }

      if (stream) {
        return false;
      }

      // A bouncing bullet glances off a wall and flies on, able to strike the same zombies again. It
      // turns sharply where it struck, its sparks flying off the way it glances.
      if (bullet.bounces > 0 && !isDefined(this.#level.barrelAt(result.position))) {
        const back = { x: result.position.x - bullet.direction.x * MAX_STEP, y: result.position.y - bullet.direction.y * MAX_STEP };
        const glance = bounceDirection(bullet.direction, back, result.position, point => bullet.flight?.blockedAt(point) === true || struckAt(point));

        this.#on.wall(result.position, { x: -glance.x, y: -glance.y });
        bullet.turn(back, glance);
        bullet.bounces--;
        bullet.hits.clear();

        return true;
      }

      // Where it struck: the first point along its path inside what stopped it.
      this.#on.wall(result.position, bullet.direction);
      this.#burst(result.position, bullet.shot);

      return false;
    }

    if (!isDefined(result.hit)) {
      return true;
    }

    const struck = result.hit;
    // One that gathers speed hits harder the farther it has flown.
    const flown = 1 - bullet.life / Math.max(bullet.span, bullet.life);
    const damage = bullet.damage * (1 + ((bullet.shot.slipstream ?? 1) - 1) * flown);
    const killed = this.#strike(struck, { ...bullet.shot, damage, burn: bullet.burn }, bullet.direction, horde);

    bullet.hits.add(struck);

    // A shot that kills splits in two, flying on either side of its path from the body.
    if (killed && bullet.shot.split > 0) {
      this.#splinter(bullet, result.position, struck);
    }

    return bullet.pierce-- > 0;
  }

  /**
   * Bends a seeking shot toward the zombie nearest ahead of it that it hasn't struck yet.
   *
   * @param bullet The shot
   * @param horde The horde
   * @param most The most it can turn this frame, in radians
   */
  #seek(bullet: Bullet, horde: Horde, most: number): void {
    const ahead = horde.bodiesWithin(bullet.pos, SEEK.reach).filter(zombie => !bullet.hits.has(zombie) && dot(normalize(sub(zombie.bodyCenter, bullet.pos)), bullet.direction) >= SEEK.ahead);
    const target = closest(ahead, zombie => distance(zombie.bodyCenter, bullet.pos), Infinity)?.item;

    const way = target ? bendToward(bullet.direction, normalize(sub(target.bodyCenter, bullet.pos)), most) : bullet.direction;

    // Flying straight at it already, it has no turn to make, nor to draw.
    if (dot(way, bullet.direction) < STRAIGHT) {
      bullet.turn(bullet.pos, way);
    }
  }

  /**
   * Lands a shot on a zombie: sets it burning or chilled, hits it, critically at times, arcs on to
   * zombies nearby and bursts. It can finish off one nearly dead, and a kill can give a round back
   * to the gun or burst a frozen body.
   *
   * @param zombie The zombie, or a rival
   * @param shot What the shot carries
   * @param direction The way it flew
   * @param horde The horde
   * @returns Whether it killed the zombie
   */
  #strike(zombie: Zombie | Player, shot: TShot, direction: TVec, horde: Horde): boolean {
    if (zombie instanceof Player) {
      return this.#wound(zombie, shot, direction);
    }

    const body = { x: zombie.bodyCenter.x, y: zombie.bodyCenter.y };
    const feet = { x: zombie.pos.x, y: zombie.pos.y };

    if (shot.burn) {
      horde.ignite(zombie, shot.burn);
    }

    if (shot.chill) {
      horde.chill(zombie, shot.chill);
      this.#on.chilled(body);
    }

    const times = rollCrit(shot.crit, Math.random);
    const critical = times > 1;
    let killed = horde.hit(zombie, shot.damage * times, direction, shot.knockback, { critical });

    if (!killed && isDefined(shot.execute) && !isBoss(zombie.kind) && zombie.health > 0 && zombie.health <= zombie.maxHealth * shot.execute) {
      killed = horde.hit(zombie, zombie.maxHealth, null, 0, { critical: true });
    }

    this.#on.struck(killed, shot, critical, zombie);

    if (shot.chain) {
      const { share } = shot.chain;

      horde.chain(body, shot.chain, [zombie], (next, from, to) => {
        const felled = horde.hit(next, shot.damage * share, null);

        this.#on.arc(from, to);
        this.#on.struck(felled, shot, false, next);

        if (felled && shot.refund) {
          this.#on.refund(shot.gun);
        }
      });
    }

    this.#burst(feet, shot);

    if (killed && shot.shatter && zombie.chill > 0) {
      this.#on.shattered(feet, shot.shatter, shot.damage);
    }

    if (killed && shot.refund) {
      this.#on.refund(shot.gun);
    }

    return killed;
  }

  /**
   * Lands a shot on a rival: hits them, critically at times, sets them burning or chilled, and bursts.
   *
   * @param player The rival
   * @param shot What the shot carries
   * @param direction The way it flew
   * @returns Whether it felled them
   */
  #wound(player: Player, shot: TShot, direction: TVec): boolean {
    const body = player.bodyCenter;
    const feet = { x: player.pos.x, y: player.pos.y };
    const critical = rollCrit(shot.crit, Math.random) > 1;
    const killed = this.rivals?.hit(player, shotHarm(shot.gun, shot.damage, critical), { means: shot.gun, travel: direction, shove: shot.knockback * RIVAL_HARM.shove.shot, critical }) === true;

    if (shot.burn) {
      this.rivals?.ignite(player);
    }

    if (shot.chill) {
      this.rivals?.chill(player);
      this.#on.chilled(body);
    }

    this.#on.struck(killed, shot, critical, null);
    this.#burst(feet, shot);

    if (killed && shot.refund) {
      this.#on.refund(shot.gun);
    }

    return killed;
  }

  /**
   * Sets off a shot's burst where it struck, if it bursts.
   *
   * @param at Where
   * @param shot What the shot carries
   */
  #burst(at: TVec, shot: TShot): void {
    if (shot.blast) {
      this.#on.burst({ x: at.x, y: at.y }, shot.blast, shot.kind);
    }
  }

  /**
   * Splits a bullet that killed into splinters, fanned out across its path, weaker and
   * shorter-lived, which split no further.
   *
   * @param bullet The bullet
   * @param at Where it killed
   * @param body Whom it killed, whose body the splinters pass by
   */
  #splinter(bullet: Bullet, at: TVec, body: Zombie | Player): void {
    const { split } = bullet.shot;
    const shot = { ...bullet.shot, damage: bullet.damage * SPLINTER.damage, life: bullet.shot.life * SPLINTER.life, pierce: 0, split: 0 };

    for (let index = 0; index < split; index++) {
      this.fire(at, rotate(bullet.direction, (index - (split - 1) / 2) * SPLINTER.gap), shot, undefined, bullet.flight?.ridden, [body]);
    }
  }
}

/**
 * Finds the ground about under a point a shot is fired from.
 *
 * @param position The point
 * @returns The ground, half a tile down
 */
function below(position: TVec): TVec {
  return { x: position.x, y: position.y + SETTINGS.tileSize / 2 };
}
