import type { TNullable } from "@eoussama/core";
import type { Zombie } from "../actors/characters/zombie";
import type { TSoundId } from "../content/sounds";
import type { TZombieKind } from "../content/zombies";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { Fx } from "../fx/fx";
import type { Synth } from "./synth";

import { voiceOf } from "../content/attacks";
import { isBoss, ZOMBIES } from "../content/zombies";
import { OUT } from "../core/digging";
import { offset } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * What the special attacks are shown and heard with.
 */
export interface TAttackStage {
  readonly fx: Fx;
  /** The synthesized voices, or `null` while nothing can be heard */
  readonly synth: () => TNullable<Synth>;
  /** Plays a recording: how loud, and how fast */
  readonly play: (id: TSoundId, volume: number, rate: number) => void;
  /** How loud something somewhere in the world is where the player stands, from 0 to 1, by how far it carries */
  readonly heard: (at: TVec, reach: number) => number;
  readonly shake: (trauma: number) => void;
  readonly random: TRandom;
}

/**
 * How near something must be to be worth showing or playing at all, as how loud it is.
 */
const FAINTEST = 0.03;

/**
 * How far special attacks are heard, in world units: farther than a groan, as they reach farther, and a boss's
 * wherever it could strike from.
 */
const CARRIES = { boss: 560, other: 360 } as const;

/**
 * How often what builds up before a move shows, a second: dust pawed up, stones shaken loose, acid dripping,
 * earth stirring, the screamer's shivers, and what comes off a glob or a rock in flight.
 */
const RATES = { dust: 14, stones: 9, drips: 16, motes: 20, shivers: 5, sparks: 24, glow: 14, shed: 30 } as const;

/**
 * How often a charging zombie's feet come down, in seconds, how hard they do, and how much they shake the
 * screen up close.
 */
const STOMP = { every: 0.19, strength: 0.42, shape: { from: 98, to: 36, seconds: 0.17 }, trauma: 0.07 } as const;

/**
 * How much what they do shakes the screen up close: a charge setting off and ending against something, a boss's
 * throw or call, and the dead coming up.
 */
const TRAUMA = { charged: 0.16, crashed: 0.42, hurled: 0.28, raised: 0.12 } as const;

/**
 * How far around a gravecaller the earth stirs, and how far a scream's rings race.
 */
const REACH = { summon: 46, scream: 220 } as const;

/**
 * The least time between two of a sound that several can make at once, in seconds, so a crowd doesn't drown the
 * street.
 */
const GAPS = { ready: 0.12, raised: 0.25, heave: 0.12 } as const;

/**
 * What the horde's special attacks look and sound like, from the first sign of one to what it leaves behind.
 * Only for show: what an attack does is up to the horde.
 */
export class Attacks {
  readonly #stage: TAttackStage;
  /** Those that were readying a move last they were seen */
  readonly #readying = new Set<Zombie>();
  /** When each sound played last, by the attacks' own clock */
  readonly #played = new Map<keyof typeof GAPS, number>();
  #clock = 0;

  /**
   * Starts with nothing going on.
   *
   * @param stage What it's shown and heard with
   */
  constructor(stage: TAttackStage) {
    this.#stage = stage;
  }

  /**
   * Shows the moves being readied and the charges under way for a frame. Every device tells them by the zombies
   * it shows, so none has to be told.
   *
   * @param zombies The zombies
   * @param seconds The frame time
   */
  update(zombies: readonly Zombie[], seconds: number): void {
    const stride = Math.floor(this.#clock / STOMP.every);

    this.#clock += seconds;

    const stomps = Math.floor(this.#clock / STOMP.every) !== stride;

    for (const zombie of zombies) {
      if (zombie.powers.phase === "windup") {
        const near = this.#near(zombie.pos, zombie.kind);

        if (!this.#readying.has(zombie)) {
          this.#readying.add(zombie);
          this.#ready(zombie, near);
        }

        if (near > FAINTEST) {
          this.#brew(zombie, seconds);
        }

        continue;
      }

      if (this.#readying.size > 0) {
        this.#readying.delete(zombie);
      }

      if (zombie.rushing && ZOMBIES[zombie.kind].moves.charge) {
        this.#pound(zombie, stomps, seconds);
      }
    }
  }

  /**
   * Forgets what was going on, for a fresh run.
   */
  reset(): void {
    this.#readying.clear();
  }

  /**
   * Sounds the warning of a move: a growl, a saw revved up, acid gurgling up a throat, or the earth stirring.
   *
   * @param zombie Who readies it
   * @param near How loud it is
   */
  #ready(zombie: Zombie, near: number): void {
    const { kind, powers: { move, timer } } = zombie;
    const { growl, rate, revs } = voiceOf(kind);
    const { projectile, calls } = ZOMBIES[kind];
    const boss = isBoss(kind);
    const synth = this.#stage.synth();

    // A boss is never drowned out by the rest.
    if (near <= FAINTEST || !synth || !(this.#due("ready") || boss)) {
      return;
    }

    switch (move) {
      case "charge":

      case "leap":
        if (revs) {
          synth.rev(near, timer);
        }
        else {
          synth.growl(near * (boss ? 1 : 0.7), growl, growl * 1.35, timer);
          this.#stage.play("growl", near, rate);
        }
        break;

      case "slam":
        synth.growl(near, growl * 1.2, growl * 0.85, timer);
        synth.rumble(near * 0.8, timer);
        this.#stage.play("growl", near, rate * 0.9);
        break;

      case "spit":
        synth.gurgle(near * 0.7, timer, 1.25);
        break;

      case "volley":
        if (projectile === "acid") {
          synth.gurgle(near, timer, 0.7);
          break;
        }

        synth.growl(near, growl, growl * 1.2, timer);
        synth.rumble(near, timer);
        break;

      case "scream":
        synth.dread(near, timer);
        break;

      case "summon":
        if (calls === "bloater") {
          synth.gurgle(near, timer, 0.55);
        }
        else {
          synth.dirge(near, timer);
        }

        synth.rumble(near * 0.7, timer);
        break;
    }
  }

  /**
   * Shows a move building up for a frame, thicker the closer it gets.
   *
   * @param zombie Who readies it
   * @param seconds The frame time
   */
  #brew(zombie: Zombie, seconds: number): void {
    const { fx, random } = this.#stage;
    const { kind, pos, powers: { move, timer, direction } } = zombie;
    const { projectile, calls, radius, moves } = ZOMBIES[kind];
    const share = 1 - Math.min(1, timer / (moves[move]?.windup ?? 1));
    const back = Math.atan2(-direction.y, -direction.x);
    const now = (rate: number): boolean => random() < rate * (0.4 + 0.6 * share) * seconds;
    const around = (reach: number): TVec => offset(pos, random() * Math.PI * 2, reach * Math.sqrt(random()));

    switch (move) {
      case "charge":

      case "leap":
        // It paws at the ground, throwing dust out behind it.
        if (now(RATES.dust)) {
          fx.kickUp(pos, back, isBoss(kind) ? 4 : 2);
        }

        if (voiceOf(kind).revs && now(RATES.sparks)) {
          fx.grind(offset(pos, back + Math.PI, radius), back);
        }
        break;

      case "slam":
        // The ground shivers all over where it will land.
        if (now(RATES.dust)) {
          fx.kickUp(around(SETTINGS.powers.slamRadius), -Math.PI / 2, 2);
        }

        if (now(RATES.stones)) {
          fx.pebble(around(SETTINGS.powers.slamRadius * 0.8));
        }
        break;

      case "spit":

      case "volley":
        if (projectile === "acid") {
          this.#drool(zombie, share, seconds);
        }
        // What it's about to throw comes loose at its feet.
        else if (now(RATES.stones * 2)) {
          fx.pebble(around(radius * 1.4));
          fx.kickUp(pos, back, 2);
        }
        break;

      case "scream":
        if (now(RATES.shivers)) {
          fx.shiver(zombie.bodyCenter, 20 + 26 * share);
        }
        break;

      case "summon":
        if (calls === "bloater") {
          this.#drool(zombie, share, seconds);
        }
        else if (now(RATES.motes)) {
          fx.stir(pos, REACH.summon, share);
        }

        if (now(RATES.stones)) {
          fx.pebble(around(REACH.summon));
        }
        break;
    }
  }

  /**
   * Has acid well up in a mouth, dripping and glowing brighter the closer it is to coming out.
   *
   * @param zombie Whose
   * @param share How close it is, from 0 to 1
   * @param seconds The frame time
   */
  #drool(zombie: Zombie, share: number, seconds: number): void {
    const { fx, random } = this.#stage;
    const boss = isBoss(zombie.kind);
    const mouth = mouthOf(zombie);

    if (random() < RATES.drips * (boss ? 2 : 1) * (0.3 + 0.7 * share) * seconds) {
      fx.drool(mouth, boss ? 3 : 1);
    }

    if (random() < RATES.glow * seconds) {
      fx.simmer(mouth, (boss ? 26 : 13) * (0.4 + 0.6 * share));
    }
  }

  /**
   * Shows a charge under way for a frame: dust in its wake, and its feet pounding the ground.
   *
   * @param zombie Who charges
   * @param stomps Whether feet come down this frame
   * @param seconds The frame time
   */
  #pound(zombie: Zombie, stomps: boolean, seconds: number): void {
    const { fx, shake, synth, random } = this.#stage;
    const near = this.#near(zombie.pos, zombie.kind);

    if (near <= FAINTEST) {
      return;
    }

    const back = Math.atan2(-zombie.facingTo.y, -zombie.facingTo.x);
    const boss = isBoss(zombie.kind);

    if (random() < RATES.dust * 2 * seconds) {
      fx.kickUp(zombie.pos, back, boss ? 4 : 2);
    }

    if (voiceOf(zombie.kind).revs && random() < RATES.sparks * seconds) {
      fx.grind(offset(zombie.pos, back + Math.PI, ZOMBIES[zombie.kind].radius), back);
    }

    if (stomps) {
      synth()?.thump(STOMP.strength * near * (boss ? 1 : 0.7), STOMP.shape);
      fx.kickUp(zombie.pos, back, 3);
      shake(STOMP.trauma * near * (boss ? 1 : 0.5));
    }
  }

  /**
   * A zombie set off on its charge: it bellows, or its saw screams, and dust bursts out behind it.
   *
   * @param zombie Who
   */
  charged(zombie: Zombie): void {
    const { fx, play, shake, synth } = this.#stage;
    const { kind, pos, facingTo } = zombie;
    const { rate, revs } = voiceOf(kind);
    const near = this.#near(pos, kind);

    if (revs) {
      synth()?.rev(near, ZOMBIES[kind].moves.charge?.duration ?? 1, true);
    }

    play("bellow", near * (isBoss(kind) ? 1 : 0.65), rate);
    synth()?.whoosh(true, 0.4, 0.7 * near);
    fx.setOff(pos, Math.atan2(facingTo.y, facingTo.x), isBoss(kind));
    shake(TRAUMA.charged * near);
  }

  /**
   * A charge ended against a wall or a body: a crash, with dust and broken stone thrown out.
   *
   * @param zombie Who charged
   */
  crashed(zombie: Zombie): void {
    const { fx, play, shake, synth } = this.#stage;
    const near = this.#near(zombie.pos, zombie.kind);
    const { radius } = ZOMBIES[zombie.kind];

    play("bodySlam", near, 0.8);
    synth()?.crumble(near * (isBoss(zombie.kind) ? 0.9 : 0.6));
    fx.crash(offset(zombie.pos, Math.atan2(zombie.facingTo.y, zombie.facingTo.x), radius), radius);
    shake(TRAUMA.crashed * near);
  }

  /**
   * Something heavy hit the ground, such as a boss's slam: a deep boom, and the stone breaking under it.
   *
   * @param at Where
   */
  slammed(at: TVec): void {
    const near = this.#stage.heard(at, CARRIES.boss);

    this.#stage.play("bodySlam", near, 0.55);
    this.#stage.synth()?.boom(0.65 * near);
    this.#stage.synth()?.crumble(near);
  }

  /**
   * A zombie spat or threw: acid bursts out of its mouth, or rubble torn out of the ground.
   *
   * @param kind What threw
   * @param from Where from
   * @param to Where the middle of it lands
   */
  hurl(kind: TZombieKind, from: TVec, to: TVec): void {
    const { fx, play, shake, synth } = this.#stage;
    const { projectile = "acid", radius } = ZOMBIES[kind];
    const { rate } = voiceOf(kind);
    const near = this.#near(from, kind);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const boss = isBoss(kind);

    if (projectile === "acid") {
      play("spit", near, boss ? 0.65 : 1);
      fx.spew(offset({ x: from.x, y: from.y - radius }, angle, radius), angle, boss);
    }
    else {
      play("swing", near, 0.5);
      synth()?.crumble(near * 0.8);
      fx.uproot(from, angle, radius);
    }

    if (boss) {
      play("bellow", near * 0.8, rate);
      synth()?.whoosh(true, 0.3, 0.6 * near);
      shake(TRAUMA.hurled * near);
    }
  }

  /**
   * Shows what a zombie threw in flight for a frame: acid drips off it, and grit off a rock.
   *
   * @param acid Whether it's acid
   * @param at Where it is
   * @param seconds The frame time
   */
  flying(acid: boolean, at: TVec, seconds: number): void {
    if (this.#stage.random() < RATES.shed * seconds) {
      this.#stage.fx.shed(acid, at);
    }
  }

  /**
   * A rock came down and broke apart.
   *
   * @param at Where
   */
  shattered(at: TVec): void {
    const near = this.#stage.heard(at, CARRIES.boss);

    this.#stage.play("bodySlam", near, 0.75);
    this.#stage.synth()?.crumble(0.6 * near);
  }

  /**
   * A screamer screamed: a shriek, and pale rings racing out over the zombies it rouses.
   *
   * @param at Its body
   */
  scream(at: TVec): void {
    this.#stage.play("scream", this.#stage.heard(at, CARRIES.other), 1);
    this.#stage.fx.wail(at, REACH.scream);
  }

  /**
   * A boss called others to it: a bellow, and the ground shakes.
   *
   * @param zombie Who
   */
  bellow(zombie: Zombie): void {
    const near = this.#near(zombie.pos, zombie.kind);

    this.#stage.play("bellow", near, voiceOf(zombie.kind).rate);
    this.#stage.synth()?.boom(0.5 * near);
    this.#stage.shake(TRAUMA.hurled * near);
  }

  /**
   * One of the dead was called up: the ground breaks open where it comes up, or acid wells up for a bloater.
   *
   * @param at Where
   * @param kind What comes
   */
  raised(at: TVec, kind: TZombieKind): void {
    const { fx, heard, play, shake, synth } = this.#stage;
    const near = heard(at, CARRIES.other);

    fx.unearth(at, kind === "bloater");

    if (this.#due("raised")) {
      play("growl", near, 1.3);
      synth()?.crumble(0.7 * near);
      shake(TRAUMA.raised * near);
    }
  }

  /**
   * A zombie heaved itself up out of the ground: it growls as it breaks through, and earth falls off it.
   *
   * @param zombie Who
   * @param heave Which heave it was, from 0, and {@link OUT} as it's out
   */
  heaved(zombie: Zombie, heave: number): void {
    const { fx, play, synth } = this.#stage;
    const near = this.#near(zombie.pos, zombie.kind);

    fx.heave(zombie, heave);

    if (near <= FAINTEST || heave === OUT || !this.#due(heave === 0 ? "raised" : "heave")) {
      return;
    }

    synth()?.crumble((heave === 0 ? 0.5 : 0.26) * near);

    if (heave === 0) {
      play(zombie.kind === "hound" ? "houndBark" : "growl", 0.55 * near, zombie.kind === "hound" ? 0.8 : 1.15);
    }
  }

  /**
   * A zombie sprang into the air.
   *
   * @param zombie Who
   */
  leapt(zombie: Zombie): void {
    const { fx, play, synth } = this.#stage;
    const { kind, pos } = zombie;
    const { rate, revs } = voiceOf(kind);
    const near = this.#near(pos, kind);
    const boss = isBoss(kind);

    play("swing", near, boss ? 0.5 : 0.75);
    play("houndBite", near, boss ? 0.5 : 0.7);
    fx.setOff(pos, Math.atan2(zombie.facingTo.y, zombie.facingTo.x), boss);

    if (boss) {
      play("bellow", near, rate);
    }

    if (revs) {
      synth()?.rev(near, ZOMBIES[kind].moves.leap?.duration ?? 0.6, true);
    }
  }

  /**
   * A zombie came down from its leap.
   *
   * @param zombie Who
   */
  landed(zombie: Zombie): void {
    const { fx, play, synth } = this.#stage;
    const near = this.#near(zombie.pos, zombie.kind);

    play("bodySlam", near, 0.9);
    synth()?.thump(0.4 * near, STOMP.shape);
    fx.touchDown(zombie.pos);
  }

  /**
   * A zombie's blow landed on a player: a hound snarls as it bites, and the big ones land like a sack of bricks.
   *
   * @param zombie Who
   */
  struck(zombie: Zombie): void {
    const { play, synth } = this.#stage;
    const near = this.#near(zombie.pos, zombie.kind);

    if (zombie.kind === "hound") {
      play("houndBite", near, 1);
    }
    else if (zombie.kind === "brute" || isBoss(zombie.kind)) {
      play("bodySlam", near * 0.8, 0.85);
      synth()?.thump(0.5 * near, STOMP.shape);
    }
  }

  /**
   * Works out how loud what a zombie does is where the player stands.
   *
   * @param at Where it does it
   * @param kind Which zombie
   * @returns How loud, from 0 to 1
   */
  #near(at: TVec, kind: TZombieKind): number {
    return this.#stage.heard(at, CARRIES[isBoss(kind) ? "boss" : "other"]);
  }

  /**
   * Checks whether a sound several can make at once can play again, and counts it as played if so.
   *
   * @param sound Which
   * @returns Whether it can
   */
  #due(sound: keyof typeof GAPS): boolean {
    if (this.#clock - (this.#played.get(sound) ?? -Infinity) < GAPS[sound]) {
      return false;
    }

    this.#played.set(sound, this.#clock);

    return true;
  }
}

/**
 * Finds where a zombie's mouth is, near enough: ahead of its middle, at the height of its head.
 *
 * @param zombie The zombie
 * @returns Its mouth
 */
function mouthOf(zombie: Zombie): TVec {
  const { bodyCenter: { x, y }, facingTo } = zombie;
  const { radius } = ZOMBIES[zombie.kind];

  return { x: x + facingTo.x * radius * 0.8, y: y - radius * 0.6 + facingTo.y * radius * 0.5 };
}
