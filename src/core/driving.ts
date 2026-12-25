import type { TNullable } from "@eoussama/core";
import type { TCarBody } from "../content/vehicles";
import type { TBox, TVec } from "./vec";

import { fromGround, SLANT, toGround, UPRIGHT } from "./slant";
import { add, boxAround, closestInBox, cross, dot, length, rotate, scale, shortestTurn, sub, wayOf, ZERO } from "./vec";



/**
 * How a make of car drives. All of it is over the ground, in world units: how long and wide it is, how fast it goes
 * forward and back, how hard it pulls and brakes, how fast it turns, in radians a second, how well its tires hold, as
 * the share of a sideways slide they stop in a second, how heavy it is next to a pickup, and how much of its tank it
 * burns in a second with the gas all the way down.
 */
export interface TCarBuild {
  readonly size: { readonly length: number; readonly width: number };
  readonly top: number;
  readonly reverse: number;
  readonly pull: number;
  readonly brake: number;
  readonly turn: number;
  readonly grip: number;
  readonly heft: number;
  readonly thirst: number;
}

/**
 * How a car stands: where the middle of its base is, in the world, and the way it points over the ground, in radians.
 */
export interface TCarPose {
  readonly at: TVec;
  readonly heading: number;
}

/**
 * How a car moves: where it is, and over the ground, how fast it goes, whichever way that is, how fast it turns, in
 * radians, and how much gas it has left to go on, as a share of a full tank. It's all that its next step depends on.
 */
export interface TMotion extends TCarPose {
  readonly velocity: TVec;
  readonly spin: number;
  readonly fuel: number;
}

/**
 * What a driver asks of a car, at most of length 1, and whether the handbrake is on. With a stick, it's the way to go,
 * in the world. With keys, which always do the same whichever way the car points, it's the pedals and the wheel: up is
 * the gas, down brakes and then backs up, and left and right turn the wheel as whoever sits behind it sees them.
 */
export interface TDriverAsks {
  readonly move: TVec;
  readonly keys: boolean;
  readonly handbrake: boolean;
}

/**
 * Something in a car's way that gives when it's run into, rather than stopping it like a wall.
 */
export interface TGiving {
  /** The thing itself, for a car that ran into it to know it by */
  readonly what: object;
  /** The ground it stands on, in the world */
  readonly box: TBox;
  /** How fast a car as heavy as a pickup must go into it, over the ground, for it to give: any touch does it at none */
  readonly holds: number;
  /** What share of its speed that costs the car, less for a heavier one */
  readonly costs: number;
  /** Has it give to a car: how it's sent flying, in the world, and the car's map object */
  readonly give: (sent: TVec, car: number) => void;
}

/**
 * Another car in a car's way, which is shoved off rather than stopping it like a wall: its map object, how it moves, and
 * how large and heavy it is.
 */
export interface TOtherCar {
  readonly id: number;
  readonly motion: TMotion;
  readonly build: Pick<TCarBuild, "heft" | "size">;
}

/**
 * What a car drives over and into: how well the ground holds, as a share of dry asphalt, all that stops it, and all
 * that gives.
 */
export interface TRoad {
  readonly hold: number;
  /** Lists what's in the way in some ground, in the world */
  readonly around: (area: TBox) => TObstacles;
}

/**
 * What's in a car's way: the ground that stops it, and apart from that, what gives, and other cars.
 */
export interface TObstacles {
  readonly blocks: readonly TBox[];
  readonly gives: readonly TGiving[];
  readonly cars: readonly TOtherCar[];
}

/**
 * A knock a car took: where, in the world, and how fast it went into what it hit, over the ground.
 */
export interface TKnock {
  readonly at: TVec;
  readonly speed: number;
}

/**
 * Something a car ran into that gave: where they met and how it's sent flying, in the world, and how much of its
 * speed the car lost over it.
 */
export interface TRammed {
  readonly thing: TGiving;
  readonly at: TVec;
  readonly sent: TVec;
  readonly lost: number;
}

/**
 * Another car a car ran into, or that ran into it: how that one moves since, how hard the two met, and how much of that
 * was the other one's own doing, from 0 to 1.
 */
export interface TShoved {
  readonly car: number;
  readonly motion: TMotion;
  readonly knock: TKnock;
  readonly theirs: number;
}

/**
 * What came of a step: how the car moves now, the hardest knock it took from what doesn't give, what gave, and the
 * other cars it shoved.
 */
export interface TDriven {
  readonly motion: TMotion;
  readonly knock: TNullable<TKnock>;
  readonly rammed: readonly TRammed[];
  readonly shoved: readonly TShoved[];
}

/**
 * The longest a car goes at once, in seconds and in world units: far less than anything that stops it is thick with
 * the car's own body on top.
 */
const STEP = { seconds: 1 / 60, far: 6 } as const;

/**
 * A push of the stick shorter than this is none, and slower than this, in world units a second, a car stands.
 */
const DEAD = 0.15;
const STILL = 12;

/**
 * How far off the way the car points the stick is pulled, in radians, for it to back up, less for one that's backing
 * up already. Straight back, there's no telling which way to turn meanwhile.
 */
const BACK = { from: 2.2, keep: 1.4, straight: 2.7 } as const;

/**
 * How a car turns: how eagerly toward the stick, how fast it takes the turn up, how fast it must go to turn as it
 * can, and how much of that it does barely moving, enough to swing its nose off what it ran into; how much less it
 * does at top speed, and how much more with the handbrake on.
 */
const TURN = { eager: 7, response: 11, way: 120, least: 0.42, stiff: 0.32, handbrake: 1.45, most: 5 } as const;

/**
 * How a car takes the wheel turned by keys, which are all or nothing: how fast it turns in, a little at a time so that
 * a tap only nudges it, and how much faster it straightens out once they're let go of.
 */
const WHEEL = { turns: 7, straightens: 14 } as const;

/**
 * How fast a car loses its speed: rolling on its own, and with the handbrake on.
 */
const DRAG = { rolling: 0.9, handbrake: 1.1 } as const;

/**
 * What's left of the tires' hold with the handbrake on, and once they slide faster than this.
 */
const SLIP = { handbrake: 0.24, from: 130, sliding: 0.62 } as const;

/**
 * How a car takes a knock: how much of its speed it bounces back with, how much rubs off along what it hit, as a share
 * of how hard it went in, how much a blow off its middle turns it, how often it's put right in one step, and how deep
 * in something it may still be.
 */
const KNOCK = { bounce: 0.18, rub: 0.3, twist: 0.00012, passes: 6, slack: 0.05 } as const;

/**
 * What a car does to what gives in its way: how fast it sends that off ahead of it, over the ground, and the most of
 * its speed it loses to any one thing.
 */
const RAM = { ahead: 90, most: 0.7 } as const;

/**
 * How two cars that run into each other part: how much of how fast they met they bounce back with, how much they drag
 * along each other's sides, as a share of how hard they push each other off, how much harder they are to turn than a
 * plain block as large and heavy, so that a clip swings one round rather than spinning it like a top, and how fast they
 * must meet for it to be more than standing side by side.
 */
const CRASH = { bounce: 0.2, rub: 0.25, sturdy: 1.7, least: 1 } as const;

/**
 * How a car no one drives slides with its brakes on: how much of its speed it loses in a second, over the ground in
 * world units a second, and of its turning, in radians a second, on dry asphalt.
 */
const SKID = { slows: 230, steadies: 5 } as const;

/**
 * How far apart the circles are that stand in for a car's outline, as a share of their own radius.
 */
const HULL_GAP = 1.6;

/**
 * How near to the same way out of something two of them must point for the car to lie flat against it there.
 */
const FLAT = 0.98;

/**
 * How high each slice of the ground a car takes up is, and how near to straight it stands to need no slices.
 */
const SLICE = { height: 6, straight: 0.02 } as const;

/**
 * Fades something toward where it's headed, the same however the time is cut up.
 *
 * @param from Where it is
 * @param to Where it's headed
 * @param rate How fast it gets there
 * @param seconds How long
 * @returns Where it is then
 */
export function fade(from: number, to: number, rate: number, seconds: number): number {
  return to + (from - to) * Math.exp(-rate * seconds);
}

/**
 * What a car is to do for its driver: how far down the gas is, from 0 to 1, or below nothing to brake and then back up,
 * and how fast to turn, in radians a second, though it may not be able to, and how eagerly it takes that up.
 */
interface THandling {
  readonly gas: number;
  readonly turn: number;
  readonly response: number;
}

/**
 * Finds what a car is to do for a stick that points where to go.
 *
 * @param move Which way, in the world, and how far it's pushed
 * @param heading The way the car points
 * @param speed How fast it goes the way it points
 * @returns What it's to do
 */
function byStick(move: TVec, heading: number, speed: number): THandling {
  const push = Math.min(1, length(move));

  if (push <= DEAD) {
    return { gas: 0, turn: 0, response: TURN.response };
  }

  const stick = toGround(move);
  const off = shortestTurn(Math.atan2(stick.y, stick.x) - heading);
  const back = Math.abs(off) > (speed < -STILL ? BACK.keep : BACK.from);
  // Backing up, its tail goes where the stick points.
  const turn = !back ? off : speed > STILL ? (Math.abs(off) > BACK.straight ? 0 : off) : shortestTurn(off + Math.PI);

  return { gas: back ? -push : push, turn: turn * TURN.eager, response: TURN.response };
}

/**
 * Finds what a car is to do for its pedals and its wheel. Each key is all or nothing, two at once too. Backing up, it
 * goes round the way the wheel is turned, as any car does, so its nose swings the other way.
 *
 * @param move The pedals, up and down, and the wheel, left and right
 * @param speed How fast it goes the way it points
 * @returns What it's to do
 */
function byKeys(move: TVec, speed: number): THandling {
  const pressed = (way: number): number => Math.abs(way) > DEAD ? Math.sign(way) : 0;
  const [wheel, gas] = [pressed(move.x), pressed(-move.y)];
  // Hardly moving, it's about to go the way its pedals say, or rolls to a stop the way it goes.
  const backs = Math.abs(speed) > STILL || gas === 0 ? speed < 0 : gas < 0;

  return { gas, turn: (backs ? -wheel : wheel) * TURN.most, response: wheel === 0 ? WHEEL.straightens : WHEEL.turns };
}

/**
 * Finds what a car is to do for its driver.
 *
 * @param asked What they ask
 * @param heading The way it points
 * @param speed How fast it goes that way
 * @returns What it's to do
 */
export function handling(asked: TDriverAsks, heading: number, speed: number): THandling {
  const { move, keys } = asked;

  return keys ? byKeys(move, speed) : byStick(move, heading, speed);
}

/**
 * Takes a car on for a moment by its engine, wheels and tires alone, braking before it backs up. Out of gas, it still
 * steers and brakes, but nothing gets it going.
 *
 * @param motion How it moves
 * @param asked What its driver asks
 * @param build How it drives
 * @param hold How well the ground holds
 * @param seconds How long
 * @returns How it moves then
 */
function drive(motion: TMotion, asked: TDriverAsks, build: TCarBuild, hold: number, seconds: number): TMotion {
  const { heading, velocity, fuel } = motion;
  const { top, reverse, pull, brake, grip, thirst } = build;
  const ahead = wayOf(heading);
  const aside = { x: -ahead.y, y: ahead.x };
  const speed = dot(velocity, ahead);
  const { gas, turn, response } = handling(asked, heading, speed);
  // Out of gas, it's no use stepping on it.
  const driven = fuel > 0 ? Math.abs(gas) : 0;
  let along = speed;
  let burned = 0;

  if (gas < 0 && speed > STILL) {
    along = Math.max(0, speed - brake * seconds);
  }
  else if (gas > 0 && speed < -STILL) {
    along = Math.min(0, speed + brake * seconds);
  }
  else if (driven > 0) {
    const most = gas < 0 ? reverse : top;

    along = fade(speed, most * gas, pull / most, seconds);
    burned = driven * thirst * seconds;
  }
  else {
    along = fade(speed, 0, DRAG.rolling, seconds);
  }

  if (asked.handbrake) {
    along = fade(along, 0, DRAG.handbrake, seconds);
  }

  const pace = Math.abs(speed);
  const most = build.turn * Math.max(TURN.least * driven, Math.min(1, pace / TURN.way)) * (1 - TURN.stiff * Math.min(1, pace / top)) * (asked.handbrake ? TURN.handbrake : 1);
  const spin = fade(motion.spin, Math.max(-most, Math.min(most, turn)), response, seconds);
  const slide = dot(velocity, aside);
  const holds = grip * hold * (asked.handbrake ? SLIP.handbrake : Math.abs(slide) > SLIP.from ? SLIP.sliding : 1);
  const across = fade(slide, 0, holds, seconds);
  const going = add(scale(ahead, along), scale(aside, across));

  return { at: add(motion.at, scale(fromGround(going), seconds)), heading: shortestTurn(heading + spin * seconds), velocity: going, spin, fuel: Math.max(0, fuel - burned) };
}

/**
 * Has a car no one drives slide on for a moment, with its brakes on, which slow it the same whichever way it goes.
 *
 * @param motion How it moves
 * @param hold How well the ground holds
 * @param seconds How long
 * @returns How it moves then
 */
function skid(motion: TMotion, hold: number, seconds: number): TMotion {
  const { at, heading, velocity, spin } = motion;
  const speed = length(velocity);
  const going = scale(velocity, Math.max(0, speed - SKID.slows * hold * seconds) / Math.max(speed, 1));
  const turning = Math.sign(spin) * Math.max(0, Math.abs(spin) - SKID.steadies * hold * seconds);

  return { ...motion, at: add(at, scale(fromGround(going), seconds)), heading: shortestTurn(heading + turning * seconds), velocity: going, spin: turning };
}

/**
 * The circles that stand in for a car's outline, over the ground, from its middle: a row down either side, and one
 * between those at its nose and its tail, or a post would sink into its bumper. They glance off corners and along rows
 * of tiles where its own corners would catch.
 *
 * @param size How long and wide it is
 * @returns Their middles, and how wide each is
 */
function hullOf(size: TCarBuild["size"]): { readonly radius: number; readonly middles: readonly TVec[] } {
  const radius = size.width / 4;
  const reach = size.length / 2 - radius;
  const count = Math.ceil((reach * 2) / (radius * HULL_GAP));

  const sides = Array.from({ length: count + 1 }, (_, index) => -reach + (index / count) * reach * 2).flatMap(x => [{ x, y: -radius }, { x, y: radius }]);

  return { radius, middles: [...sides, { x: -reach, y: 0 }, { x: reach, y: 0 }] };
}

/**
 * How a car stands in something: how deep, the way out, and where they touch, all over the ground.
 */
interface TMet {
  readonly depth: number;
  readonly out: TVec;
  readonly touch: TVec;
}

/**
 * Finds the middle of where a car touches something: with all of its nose flat against a wall, that's in front of it,
 * not at one end.
 *
 * @param worst Where it's deepest
 * @param met Everywhere it touches something
 * @returns The spot, over the ground
 */
function touching(worst: TMet, met: readonly TMet[]): TVec {
  const flat = met.filter(({ out }) => dot(out, worst.out) > FLAT);
  const deep = flat.reduce((sum, { depth }) => sum + depth, 0);

  return flat.reduce((sum, { depth, touch }) => add(sum, scale(touch, depth / deep)), ZERO);
}

/**
 * Finds where a car is deepest in something.
 *
 * @param motion Where it is
 * @param size How long and wide it is
 * @param boxes What stops it, over the ground
 * @returns How, touching in the middle of all of it that's in there the same way, or `null` when it's clear of everything
 */
function deepest(motion: TCarPose, size: TCarBuild["size"], boxes: readonly TBox[]): TNullable<TMet> {
  const at = toGround(motion.at);
  const reach = Math.hypot(size.length, size.width) / 2;
  // Most of what's around is out of reach however the car is turned.
  const close = boxes.filter(box => length(sub(at, closestInBox(at, box))) <= reach);

  if (close.length === 0) {
    return null;
  }

  const { radius, middles } = hullOf(size);
  const spots = middles.map(middle => add(at, rotate(middle, motion.heading)));
  const met: TMet[] = [];
  let worst: TNullable<TMet> = null;

  for (const box of close) {
    for (const spot of spots) {
      const touch = closestInBox(spot, box);
      const gap = sub(spot, touch);
      const far = length(gap);

      if (far >= radius) {
        continue;
      }

      // With its middle in there, it goes out the way the car's own is.
      const away = far > 0 ? gap : sub(at, touch);
      const long = length(away);
      const one: TMet = { depth: radius - far, out: long > 0 ? scale(away, 1 / long) : { x: 0, y: 1 }, touch };

      met.push(one);

      if (!worst || one.depth > worst.depth) {
        worst = one;
      }
    }
  }

  return worst && { ...worst, touch: touching(worst, met) };
}

/**
 * Finds a spot on a car in the world.
 *
 * @param pose Where it is and the way it points
 * @param spot The spot, over the ground from its middle, with its front along x
 * @returns Where that is
 */
export function onCar(pose: TCarPose, spot: TVec): TVec {
  return add(pose.at, fromGround(rotate(spot, pose.heading)));
}

/**
 * Finds where on a car a point in the world is.
 *
 * @param pose Where it is and the way it points
 * @param point The point
 * @returns The spot, over the ground from its middle, with its front along x
 */
export function offCar(pose: TCarPose, point: TVec): TVec {
  return rotate(toGround(sub(point, pose.at)), -pose.heading);
}

/**
 * Keeps how fast a car turns to what one ever does.
 *
 * @param spin How fast it would turn
 * @returns How fast it does
 */
function turningAt(spin: number): number {
  return Math.max(-TURN.most, Math.min(TURN.most, spin));
}

/**
 * Puts a car that ran into something back out of it, glancing off.
 *
 * @param before Where it was, which it goes back to if there's no room for it anywhere near
 * @param motion Where it's got to
 * @param size How long and wide it is
 * @param boxes What stops it, over the ground
 * @returns How it moves now, and the hardest knock it took
 */
function glance(before: TMotion, motion: TMotion, size: TCarBuild["size"], boxes: readonly TBox[]): Pick<TDriven, "motion" | "knock"> {
  let { at, velocity, spin } = motion;
  let knock: TNullable<TKnock> = null;
  let stuck = deepest(motion, size, boxes);

  for (let pass = 0; pass < KNOCK.passes && stuck && stuck.depth > KNOCK.slack; pass++) {
    const { depth, out, touch } = stuck;
    const into = -dot(velocity, out);

    at = add(at, fromGround(scale(out, depth)));

    if (into > 0) {
      const arm = sub(touch, toGround(at));
      const along = add(velocity, scale(out, into));
      const kept = Math.max(0, 1 - (into * KNOCK.rub) / Math.max(length(along), 1));

      velocity = add(scale(along, kept), scale(out, into * KNOCK.bounce));
      spin = turningAt(spin + cross(arm, out) * into * KNOCK.twist);

      if (!knock || into >= knock.speed) {
        knock = { at: fromGround(touch), speed: into };
      }
    }

    stuck = deepest({ at, heading: motion.heading }, size, boxes);
  }

  if (stuck && stuck.depth > KNOCK.slack) {
    const [was, now] = [before, motion].map(pose => deepest(pose, size, boxes)?.depth ?? 0) as [number, number];

    // With no room for it, it stays where it was. In something already, as when that was put down on it, it may still
    // go wherever it's in no deeper.
    return was > KNOCK.slack && now <= was + KNOCK.slack ? { motion, knock: null } : { motion: { ...before, velocity: { x: 0, y: 0 }, spin: 0, fuel: motion.fuel }, knock };
  }

  return { motion: { ...motion, at, velocity, spin }, knock };
}

/**
 * Lays some ground in the world out flat, as a car drives over it.
 *
 * @param box The ground
 * @returns It, over the ground
 */
function flat(box: TBox): TBox {
  return { ...box, top: box.top / SLANT, bottom: box.bottom / SLANT };
}

/**
 * Finds how fast a spot on a car goes, over the ground: as fast as the car, and as its turning swings it.
 *
 * @param motion How the car moves
 * @param arm The way there from the car's middle, over the ground
 * @returns The speed
 */
export function goingAt(motion: TMotion, arm: TVec): TVec {
  const { velocity, spin } = motion;

  return add(velocity, { x: -arm.y * spin, y: arm.x * spin });
}

/**
 * Has something a car went into take some of its speed, its turning too.
 *
 * @param motion How it moves
 * @param share The share of its speed that takes
 * @returns How it moves then
 */
export function slowDown(motion: TMotion, share: number): TMotion {
  return { ...motion, velocity: scale(motion.velocity, 1 - share), spin: motion.spin * (1 - share) };
}

/**
 * Has a car knock aside whatever it touches that gives at the speed it goes, or its tail swings, losing some of its
 * speed to each.
 *
 * @param motion How it moves
 * @param build How it drives
 * @param things What gives, where each stands over the ground
 * @returns How it moves then, and what gave
 */
function ram(motion: TMotion, build: TCarBuild, things: readonly TGiving[]): Pick<TDriven, "motion" | "rammed"> {
  const rammed: TRammed[] = [];
  let slowed = motion;

  for (const thing of things) {
    const met = deepest(motion, build.size, [thing.box]);

    if (met) {
      const going = goingAt(slowed, sub(met.touch, toGround(motion.at)));

      if (thing.holds === 0 || -dot(going, met.out) * build.heft >= thing.holds) {
        const cost = Math.min(RAM.most, thing.costs / build.heft);

        rammed.push({ thing, at: fromGround(met.touch), sent: fromGround(sub(going, scale(met.out, RAM.ahead))), lost: length(slowed.velocity) * cost });
        slowed = slowDown(slowed, cost);
      }
    }
  }

  return { motion: slowed, rammed };
}

/**
 * Finds how hard a car is to turn, next to how heavy it is.
 *
 * @param size How long and wide it is
 * @returns How hard
 */
function swingOf(size: TCarBuild["size"]): number {
  return (CRASH.sturdy * (size.length ** 2 + size.width ** 2)) / 12;
}

/**
 * Finds how much a car gives to a push at a spot on it: all the more the lighter it is, and the farther off its middle
 * it's pushed, as that turns it too.
 *
 * @param build How large and heavy it is
 * @param arm The way there from its middle, over the ground
 * @param way Which way it's pushed
 * @returns How much
 */
function yielding(build: TOtherCar["build"], arm: TVec, way: TVec): number {
  return (1 + cross(arm, way) ** 2 / swingOf(build.size)) / build.heft;
}

/**
 * Pushes a car at a spot on it.
 *
 * @param motion How it moves
 * @param build How large and heavy it is
 * @param arm The way there from its middle, over the ground
 * @param push How hard, for a car as heavy as a pickup, and which way
 * @returns How it moves then
 */
function pushed(motion: TMotion, build: TOtherCar["build"], arm: TVec, push: TVec): TMotion {
  const { heft, size } = build;

  return { ...motion, velocity: add(motion.velocity, scale(push, 1 / heft)), spin: turningAt(motion.spin + cross(arm, push) / (heft * swingOf(size))) };
}

/**
 * Has a car run into the others it touches. Each two part by how heavy they are, how fast they met and where: one that
 * stood is sent off, turning if it's struck off its middle, and the one that struck it loses what that took.
 *
 * @param motion How it moves
 * @param build How it drives
 * @param cars The others around it
 * @returns How it moves then, and those that it shoved
 */
function shove(motion: TMotion, build: TCarBuild, cars: readonly TOtherCar[]): Pick<TDriven, "motion" | "shoved"> {
  const shoved: TShoved[] = [];
  let going = motion;

  for (const { id, motion: other, build: its } of cars) {
    const [long, wide] = [its.size.length / 2, its.size.width / 2];
    // Seen from the other one, which stands straight then.
    const met = deepest({ at: fromGround(offCar(other, going.at)), heading: going.heading - other.heading }, build.size, [{ left: -long, top: -wide, right: long, bottom: wide }]);

    if (!met) {
      continue;
    }

    const out = rotate(met.out, other.heading);
    const itsArm = rotate(met.touch, other.heading);
    const touch = onCar(other, met.touch);

    if (met.depth > KNOCK.slack) {
      going = { ...going, at: add(going.at, fromGround(scale(out, met.depth))) };
    }

    const arm = toGround(sub(touch, going.at));
    const [mine, theirs] = [-dot(goingAt(going, arm), out), dot(goingAt(other, itsArm), out)];
    const speed = mine + theirs;

    if (speed < CRASH.least) {
      continue;
    }

    const along = { x: -out.y, y: out.x };
    const hard = (speed * (1 + CRASH.bounce)) / (yielding(build, arm, out) + yielding(its, itsArm, out));
    const slip = dot(sub(goingAt(other, itsArm), goingAt(going, arm)), along) / (yielding(build, arm, along) + yielding(its, itsArm, along));
    const push = add(scale(out, hard), scale(along, Math.max(-hard * CRASH.rub, Math.min(hard * CRASH.rub, slip))));

    going = pushed(going, build, arm, push);
    shoved.push({ car: id, motion: pushed(other, its, itsArm, scale(push, -1)), knock: { at: touch, speed }, theirs: Math.max(0, theirs) / (Math.max(0, mine) + Math.max(0, theirs)) });
  }

  return { motion: going, shoved };
}

/**
 * Drives a car on for a while. The same car asked the same on the same ground always ends up the same, so a
 * driver's own device can run ahead of whoever runs the game, and go over it again from what it's told.
 *
 * @param motion How it moves
 * @param asked What its driver asks, or `null` for one left standing with its brakes on
 * @param build How it drives
 * @param road What it drives over and into
 * @param seconds How long
 * @returns How it moves then, what it ran into, what gave, and the cars it shoved
 */
export function driveCar(motion: TMotion, asked: TNullable<TDriverAsks>, build: TCarBuild, road: TRoad, seconds: number): TDriven {
  const { size, top } = build;
  const fastest = Math.max(top, length(motion.velocity));
  const steps = Math.max(1, Math.ceil(seconds / STEP.seconds - 0.001), Math.ceil((fastest * seconds) / STEP.far));
  const reach = Math.hypot(size.length, size.width) / 2 + fastest * seconds;
  const { blocks, gives, cars } = road.around(boxAround(motion.at, reach));
  const boxes = blocks.map(flat);
  const rammed: TRammed[] = [];
  const shoved = new Map<number, TShoved>();
  let standing = gives.map(thing => ({ ...thing, box: flat(thing.box) }));
  let going = motion;
  let hardest: TNullable<TKnock> = null;

  for (let step = 0; step < steps; step++) {
    const rolled = asked ? drive(going, asked, build, road.hold, seconds / steps) : skid(going, road.hold, seconds / steps);
    const { motion: through, rammed: gone } = ram(rolled, build, standing);

    rammed.push(...gone);
    standing = standing.filter(thing => !gone.some(({ thing: given }) => given === thing));

    const { motion: past, shoved: met } = shove(through, build, cars.map(car => ({ ...car, motion: shoved.get(car.id)?.motion ?? car.motion })));

    for (const one of met) {
      const before = shoved.get(one.car);

      shoved.set(one.car, before && before.knock.speed > one.knock.speed ? { ...before, motion: one.motion } : one);
    }

    // Too slow for it, a car stops at it as at anything else.
    const { motion: to, knock } = glance(going, past, size, [...boxes, ...standing.map(({ box }) => box)]);

    going = to;

    if (knock && (!hardest || knock.speed > hardest.speed)) {
      hardest = knock;
    }
  }

  return { motion: going, knock: hardest, rammed, shoved: [...shoved.values()] };
}

/**
 * Moves a car and turns it, leaving how fast it goes as it is.
 *
 * @param motion How it moves
 * @param by How far to move and turn it
 * @returns How it moves then
 */
export function shifted(motion: TMotion, by: TCarPose): TMotion {
  return { ...motion, at: add(motion.at, by.at), heading: shortestTurn(motion.heading + by.heading) };
}

/**
 * Finds how far a car is from where it should be, and how far it's turned from it.
 *
 * @param from Where it is
 * @param to Where it should be
 * @returns The way there
 */
export function offBy(from: TCarPose, to: TCarPose): TCarPose {
  return { at: sub(to.at, from.at), heading: shortestTurn(to.heading - from.heading) };
}

/**
 * Takes a share of how far a car is off, and turned.
 *
 * @param off How far
 * @param share The share, 1 for all of it
 * @returns That much of it
 */
export function partOf(off: TCarPose, share: number): TCarPose {
  return { at: scale(off.at, share), heading: off.heading * share };
}

/**
 * Finds how fast a car slides sideways.
 *
 * @param motion How it moves
 * @returns How fast, over the ground, to either side
 */
export function slideOf(motion: TMotion): number {
  const { x, y } = wayOf(motion.heading);

  return Math.abs(dot(motion.velocity, { x: -y, y: x }));
}

/**
 * Finds how far a point is from a car's sides, over the ground.
 *
 * @param pose Where the car is and the way it points
 * @param size How long and wide it is
 * @param point The point, in the world
 * @returns The way from the nearest spot on it, over the ground: none when it's under the car
 */
export function wayFromCar(pose: TCarPose, size: TCarBuild["size"], point: TVec): TVec {
  const own = offCar(pose, point);
  const near = closestInBox(own, { left: -size.length / 2, top: -size.width / 2, right: size.length / 2, bottom: size.width / 2 });

  return rotate(sub(own, near), pose.heading);
}

/**
 * Finds the ground a car takes up, as boxes: one when it stands straight, and otherwise a stack of slices, no part
 * of it twice.
 *
 * @param pose Where it is and the way it points
 * @param size How long and wide it is
 * @returns The boxes, in the world
 */
export function carGround(pose: TCarPose, size: TCarBuild["size"]): TBox[] {
  const [long, wide] = [size.length / 2, size.width / 2];
  const corners = [[long, wide], [-long, wide], [-long, -wide], [long, -wide]].map(([x = 0, y = 0]) => onCar(pose, { x, y }));
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const whole = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };

  if (Math.abs(Math.sin(pose.heading * 2)) < SLICE.straight * 2) {
    return [whole];
  }

  const count = Math.ceil((whole.bottom - whole.top) / SLICE.height);
  const height = (whole.bottom - whole.top) / count;

  return Array.from({ length: count }, (_, index) => {
    const top = whole.top + index * height;
    const middle = top + height / 2;
    // Where its sides cross the middle of the slice.
    const crossed = corners.flatMap((from, at) => {
      const { [(at + 1) % corners.length]: to = from } = corners;

      return (from.y <= middle) === (to.y <= middle) ? [] : [from.x + ((middle - from.y) / (to.y - from.y)) * (to.x - from.x)];
    });

    return { left: Math.min(...crossed), top, right: Math.max(...crossed), bottom: top + height };
  });
}

/**
 * Finds the ground a car is drawn over behind it: above every part of it, as far up the screen as that part reaches.
 *
 * @param pose Where it is and the way it points
 * @param body Its body
 * @returns The ground, as boxes, some of it twice
 */
export function carCovers(pose: TCarPose, body: TCarBody): TBox[] {
  return [body.side, ...body.tops].flatMap(({ from, to, aside, high }) => {
    const { x, y } = onCar(pose, { x: (from + to) / 2, y: 0 });

    return carGround({ at: { x, y }, heading: pose.heading }, { length: to - from, width: aside * 2 })
      .map(({ left, top, right }) => ({ left, top: top - high * UPRIGHT, right, bottom: top }));
  });
}
