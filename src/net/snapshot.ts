import type { TNullable } from "@eoussama/core";
import type { TPose } from "../art/skin";
import type { TEliteKind } from "../content/elites";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TPowerMove } from "../core/powers";
import type { TVec } from "../core/vec";
import type { TBodyLook, TCarCore, TPetLook, TPlayerCore, TPlayerLook, TPlayerSpent, TRideLook } from "../systems/looks";
import type { Reader } from "./bytes";

import { isDefined } from "@eoussama/core";

import { ELITES } from "../content/elites";
import { LARGEST_PACK } from "../content/perks";
import { GUNS, MELEE } from "../content/weapons";
import { ZOMBIES } from "../content/zombies";
import { Writer } from "./bytes";



/**
 * All a guest is shown of one moment of the host's game.
 */
export interface TSnapshot {
  /** The host's time, in milliseconds */
  readonly time: number;
  /** The last of the guest's orders it had carried out */
  readonly ack: number;
  /** How fast the world goes, which bullet time slows */
  readonly speed: number;
  /** How many zombies are about, near the guest or not */
  readonly alive: number;
  /** Where the guest looks, which is where they are unless they're out and watch someone else */
  readonly near: TVec;
  readonly core: TPlayerCore;
  /** The car the guest is in, or `null` on foot */
  readonly aboard: TNullable<TCarCore>;
  readonly spent: TPlayerSpent;
  readonly players: readonly TPlayerLook[];
  /** The cars on the go, wherever they are */
  readonly cars: readonly TRideLook[];
  readonly bodies: readonly TBodyLook[];
}

/**
 * One piece of a snapshot, as few as fit in one packet each. Any of them may be lost: the first tells of the
 * players, and each of some of the zombies.
 */
export interface TSnapshotPiece {
  readonly time: number;
  readonly index: number;
  readonly count: number;
  readonly head: TNullable<Omit<TSnapshot, "time" | "near" | "bodies">>;
  readonly bodies: readonly TBodyLook[];
}

/**
 * What both ends count the same way.
 */
const KINDS = Object.keys(ZOMBIES) as readonly TZombieKind[];
const GUN_LIST = Object.keys(GUNS) as readonly TGunId[];
const MELEE_LIST = Object.keys(MELEE) as readonly TMeleeId[];
const ELITE_LIST = Object.keys(ELITES) as readonly TEliteKind[];
const POSES = ["idle", "move", "rush", "attack", "hit", "death"] as const satisfies readonly TPose[];
const MOVES = ["charge", "leap", "slam", "spit", "volley", "scream", "summon"] as const satisfies readonly TPowerMove[];
const STANDINGS = ["up", "down", "out"] as const;

/**
 * What else a zombie's bytes tell of.
 */
const TELLS = { elite: 1, rage: 2, chill: 4, hop: 8, rising: 16, winds: 32, health: 64, burning: 128 } as const;

/**
 * What a player's bytes tell of.
 */
const SHOWS = { evolved: 1, sawing: 2, carrying: 4, guarded: 8, pets: 16, burning: 32, loud: 64, due: 128 } as const;

/**
 * How many poses fit in a byte beside the kind, and how fine places, angles, shares and seconds are kept.
 */
const POSE_ROOM = 8;
const SLOT_ROOM = 16;
const FINE = 8;
const TURN = 256;
const SHARE = 255;
const CENTI = 100;

/**
 * How fast a car goes and turns at the very most, whoever tells of it, how fine the ways cars point are kept, and how
 * many of them are told of.
 */
const CARS = { speed: 4000, spin: 20, turn: 0x10000, spinFine: 1000, most: 16 } as const;

/**
 * What else a car's driver asks of it, in one byte: the handbrake, and whether they drive with keys.
 */
const HANDS = { handbrake: 1, keys: 2 } as const;

/**
 * The most bytes a piece takes, which goes through any network in one packet, and what one starts with.
 */
export const PIECE_SIZE = 1100;

/**
 * Turns an angle into a whole number, which fits in one byte unless it's kept finer.
 *
 * @param angle The angle
 * @param steps How many steps all the way round is kept to
 * @returns The number
 */
function turnOf(angle: number, steps = TURN): number {
  return ((Math.round((angle / (Math.PI * 2)) * steps) % steps) + steps) % steps;
}

/**
 * Turns a byte back into an angle.
 *
 * @param reader What to read from
 * @returns The angle
 */
function readAngle(reader: Reader): number {
  return (reader.u8() / TURN) * Math.PI * 2;
}

/**
 * Turns a share into one byte, a little of anything still showing as some.
 *
 * @param share The share, from 0 to 1
 * @returns The byte
 */
function shareOf(share: number): number {
  return Math.min(SHARE, Math.max(0, Math.ceil(share * SHARE)));
}

/**
 * Turns a byte back into how fast the world goes, which is never next to nothing unless it stands still.
 *
 * @param byte The byte
 * @returns The speed
 */
function speedOf(byte: number): number {
  return byte === 0 ? 0 : Math.max(0.05, byte / SHARE);
}

/**
 * Finds one of a list both ends share.
 *
 * @param list The list
 * @param index Where it is
 * @returns It, or the list's first if there's no such thing
 */
function listed<T>(list: readonly [T, ...T[]] | readonly T[], index: number): T {
  const found = list[index] ?? list[0];

  if (found === undefined) {
    throw new RangeError("The message holds something nobody knows");
  }

  return found;
}

/**
 * Writes where something is, from a spot near it.
 *
 * @param writer What to write with
 * @param at Where it is
 * @param from The spot
 */
function writeSpot(writer: Writer, at: TVec, from: TVec): void {
  writer.i16((at.x - from.x) * FINE);
  writer.i16((at.y - from.y) * FINE);
}

/**
 * Reads where something is.
 *
 * @param reader What to read from
 * @param from The spot it was told from
 * @returns Where it is
 */
function readSpot(reader: Reader, from: TVec): TVec {
  return { x: from.x + reader.i16() / FINE, y: from.y + reader.i16() / FINE };
}

/**
 * Writes a zombie: 9 bytes, and a few more for one that's up to something.
 *
 * @param writer What to write with
 * @param body The zombie
 * @param from The spot places are told from
 */
function writeBody(writer: Writer, body: TBodyLook, from: TVec): void {
  const { id, kind, at, facing, pose, elite, glow, burning, hop, shown, winds, health } = body;

  writer.u16(id % 0x10000);
  writer.u8(KINDS.indexOf(kind) * POSE_ROOM + POSES.indexOf(pose));
  writer.u8(
    (elite ? TELLS.elite : 0)
    + (glow === "rage" ? TELLS.rage : 0)
    + (glow === "chill" ? TELLS.chill : 0)
    + (hop > 0 ? TELLS.hop : 0)
    + (shown < 1 ? TELLS.rising : 0)
    + (winds ? TELLS.winds : 0)
    + (isDefined(health) ? TELLS.health : 0)
    + (burning ? TELLS.burning : 0),
  );
  writeSpot(writer, at, from);
  writer.u8(turnOf(facing));

  if (elite) {
    writer.u8(ELITE_LIST.indexOf(elite));
  }

  if (hop > 0) {
    writer.u8(Math.min(SHARE, Math.round(hop)));
  }

  if (shown < 1) {
    writer.u8(shareOf(shown));
  }

  if (winds) {
    writer.u8(MOVES.indexOf(winds.move));
    writer.u8(turnOf(winds.angle));
    writer.u8(Math.min(SHARE, Math.round(winds.left * CENTI)));
    writer.u8(Math.min(SHARE, Math.round(winds.pace)));
  }

  if (isDefined(health)) {
    writer.u8(shareOf(health));
  }
}

/**
 * Reads a zombie.
 *
 * @param reader What to read from
 * @param from The spot places are told from
 * @returns The zombie
 */
function readBody(reader: Reader, from: TVec): TBodyLook {
  const id = reader.u16();
  const look = reader.u8();
  const tells = reader.u8();
  const has = (what: number): boolean => (tells & what) !== 0;

  return {
    id,
    kind: listed(KINDS, Math.floor(look / POSE_ROOM)),
    pose: listed(POSES, look % POSE_ROOM),
    glow: has(TELLS.rage) ? "rage" : has(TELLS.chill) ? "chill" : null,
    burning: has(TELLS.burning),
    at: readSpot(reader, from),
    facing: readAngle(reader),
    elite: has(TELLS.elite) ? listed(ELITE_LIST, reader.u8()) : null,
    hop: has(TELLS.hop) ? reader.u8() : 0,
    shown: has(TELLS.rising) ? reader.u8() / SHARE : 1,
    winds: has(TELLS.winds) ? { move: listed(MOVES, reader.u8()), angle: readAngle(reader), left: reader.u8() / CENTI, pace: reader.u8() } : null,
    health: has(TELLS.health) ? reader.u8() / SHARE : null,
  };
}

/**
 * Writes where a player or their animal is, however far off: someone on the other side of town is farther than
 * two bytes tell.
 *
 * @param writer What to write with
 * @param at Where they are
 * @param from The spot it's told from
 */
function writeFar(writer: Writer, at: TVec, from: TVec): void {
  writer.whole(Math.round((at.x - from.x) * FINE));
  writer.whole(Math.round((at.y - from.y) * FINE));
}

/**
 * Writes one of a player's animals.
 *
 * @param writer What to write with
 * @param pet The animal
 * @param from The spot places are told from
 */
function writePet(writer: Writer, pet: TPetLook, from: TVec): void {
  const { slot, inside, pose, at, facing, health } = pet;

  writer.u8(slot * SLOT_ROOM + (inside ? POSE_ROOM : 0) + POSES.indexOf(pose));
  writeFar(writer, at, from);
  writer.u8(turnOf(facing));
  // Never none while there's a little left.
  writer.u8(Math.ceil(health * SHARE));
}

/**
 * Reads one of a player's animals.
 *
 * @param reader What to read from
 * @param from The spot it was told from
 * @returns The animal
 */
function readPet(reader: Reader, from: TVec): TPetLook {
  const tells = reader.u8();

  return {
    slot: Math.min(Math.floor(tells / SLOT_ROOM), LARGEST_PACK - 1),
    inside: (tells & POSE_ROOM) !== 0,
    pose: listed(POSES, tells % POSE_ROOM),
    at: readFar(reader, from),
    facing: readAngle(reader),
    health: reader.u8() / SHARE,
  };
}

/**
 * Writes a player's look.
 *
 * @param writer What to write with
 * @param player The player
 * @param from The spot places are told from
 */
function writePlayer(writer: Writer, player: TPlayerLook, from: TVec): void {
  const { seat, at, facing, pose, health, gun, level, evolved, melee, sawing, carrying, guarded, burning, loud, standing, due, bleed, helped, pets } = player;

  writer.u8(seat * POSE_ROOM + POSES.indexOf(pose));
  writer.u8((evolved ? SHOWS.evolved : 0) + (sawing ? SHOWS.sawing : 0) + (carrying ? SHOWS.carrying : 0) + (guarded ? SHOWS.guarded : 0) + (pets.length > 0 ? SHOWS.pets : 0) + (burning ? SHOWS.burning : 0) + (loud ? SHOWS.loud : 0) + (due ? SHOWS.due : 0));
  writeFar(writer, at, from);
  writer.u8(turnOf(facing));
  writer.u8(shareOf(health));
  writer.u8(GUN_LIST.indexOf(gun));
  writer.u8(level);
  writer.u8(MELEE_LIST.indexOf(melee));
  writer.u8(STANDINGS.indexOf(standing));

  if (standing === "down") {
    writer.u16(Math.round(bleed * CENTI));
    writer.u8(shareOf(helped));
  }

  if (pets.length > 0) {
    writer.u8(pets.length);
    pets.forEach(pet => writePet(writer, pet, from));
  }
}

/**
 * Reads where a player or their animal is, however far off.
 *
 * @param reader What to read from
 * @param from The spot it was told from
 * @returns Where
 */
function readFar(reader: Reader, from: TVec): TVec {
  return { x: from.x + reader.whole() / FINE, y: from.y + reader.whole() / FINE };
}

/**
 * Reads a player's look.
 *
 * @param reader What to read from
 * @param from The spot places are told from
 * @returns The player
 */
function readPlayer(reader: Reader, from: TVec): TPlayerLook {
  const who = reader.u8();
  const shows = reader.u8();
  const has = (what: number): boolean => (shows & what) !== 0;
  const look = {
    seat: Math.floor(who / POSE_ROOM),
    pose: listed(POSES, who % POSE_ROOM),
    evolved: has(SHOWS.evolved),
    sawing: has(SHOWS.sawing),
    carrying: has(SHOWS.carrying),
    guarded: has(SHOWS.guarded),
    burning: has(SHOWS.burning),
    loud: has(SHOWS.loud),
    due: has(SHOWS.due),
    at: readFar(reader, from),
    facing: readAngle(reader),
    health: reader.u8() / SHARE,
    gun: listed(GUN_LIST, reader.u8()),
    level: reader.u8(),
    melee: listed(MELEE_LIST, reader.u8()),
    standing: listed(STANDINGS, reader.u8()),
  };
  const down = look.standing === "down" ? { bleed: reader.u16() / CENTI, helped: reader.u8() / SHARE } : { bleed: 0, helped: 0 };

  return { ...look, ...down, pets: Array.from({ length: has(SHOWS.pets) ? Math.min(reader.u8(), LARGEST_PACK) : 0 }, () => readPet(reader, from)) };
}

/**
 * Writes a car on the go.
 *
 * @param writer What to write with
 * @param car The car
 * @param from The spot places are told from
 */
function writeCar(writer: Writer, car: TRideLook, from: TVec): void {
  const { id, motion: { at, heading, velocity, spin, fuel }, asked: { move, keys, handbrake } } = car;

  writer.count(id);
  writeFar(writer, at, from);
  writer.u16(turnOf(heading, CARS.turn));
  writer.i16(velocity.x * FINE);
  writer.i16(velocity.y * FINE);
  writer.i16(spin * CARS.spinFine);
  // Never none while there's a drop left.
  writer.u8(Math.ceil(fuel * SHARE));
  writer.stick(move);
  writer.u8((handbrake ? HANDS.handbrake : 0) + (keys ? HANDS.keys : 0));
}

/**
 * Reads a car on the go.
 *
 * @param reader What to read from
 * @param from The spot places are told from
 * @returns The car
 */
function readCar(reader: Reader, from: TVec): TRideLook {
  const id = reader.count();
  const motion = {
    at: readFar(reader, from),
    heading: (reader.u16() / CARS.turn) * Math.PI * 2,
    velocity: { x: reader.i16() / FINE, y: reader.i16() / FINE },
    spin: reader.i16() / CARS.spinFine,
    fuel: reader.u8() / SHARE,
  };
  const move = reader.stick();
  const hands = reader.u8();

  return { id, motion, asked: { move, keys: (hands & HANDS.keys) !== 0, handbrake: (hands & HANDS.handbrake) !== 0 } };
}

/**
 * Writes the car a player is in after their last order.
 *
 * @param writer What to write with
 * @param aboard It, or `null` on foot
 */
function writeAboard(writer: Writer, aboard: TNullable<TCarCore>): void {
  writer.u8(!aboard ? 0 : aboard.motion ? 2 : 1);

  if (aboard) {
    writer.count(aboard.car);
  }

  if (aboard?.motion) {
    const { at, heading, velocity, spin, fuel } = aboard.motion;

    [at.x, at.y, heading, velocity.x, velocity.y, spin, fuel].forEach(value => writer.f32(value));
  }
}

/**
 * Reads the car a player is in after their last order.
 *
 * @param reader What to read from
 * @returns It, or `null` on foot
 */
function readAboard(reader: Reader): TNullable<TCarCore> {
  const as = reader.u8();
  const within = (most: number): number => Math.max(-most, Math.min(most, reader.f32()));

  if (as === 0) {
    return null;
  }

  return {
    car: reader.count(),
    motion: as === 2 ? { at: { x: reader.f32(), y: reader.f32() }, heading: within(Math.PI * 2), velocity: { x: within(CARS.speed), y: within(CARS.speed) }, spin: within(CARS.spin), fuel: Math.max(0, within(1)) } : null,
  };
}

/**
 * The most things a player's counts are of: the guns' come last, two each.
 */
const MOST_COUNTS = 32;

/**
 * Writes an amount that's never below nothing, but may never run out.
 *
 * @param writer What to write with
 * @param amount The amount
 */
function writeAmount(writer: Writer, amount: number): void {
  writer.f32(Number.isFinite(amount) ? Math.max(0, amount) : -1);
}

/**
 * Reads an amount.
 *
 * @param reader What to read from
 * @returns The amount
 */
function readAmount(reader: Reader): number {
  const amount = reader.f32();

  return amount < 0 ? Infinity : amount;
}

/**
 * Writes how a player is after their last order.
 *
 * @param writer What to write with
 * @param core It
 */
function writeCore(writer: Writer, core: TPlayerCore): void {
  const { at, health, sinceDamage } = core;

  writer.f32(at.x);
  writer.f32(at.y);
  writeAmount(writer, health);
  writeAmount(writer, sinceDamage);
}

/**
 * Reads how a player is after their last order.
 *
 * @param reader What to read from
 * @returns It
 */
function readCore(reader: Reader): TPlayerCore {
  return { at: { x: reader.f32(), y: reader.f32() }, health: readAmount(reader), sinceDamage: readAmount(reader) };
}

/**
 * Writes what a player has left.
 *
 * @param writer What to write with
 * @param spent It
 */
function writeSpent(writer: Writer, spent: TPlayerSpent): void {
  writer.count(spent.rev);
  writer.u8(spent.counts.length);
  spent.counts.forEach(count => writeAmount(writer, count));
}

/**
 * Reads what a player has left.
 *
 * @param reader What to read from
 * @returns It
 */
function readSpent(reader: Reader): TPlayerSpent {
  return { rev: reader.count(), counts: Array.from({ length: Math.min(MOST_COUNTS, reader.u8()) }, () => readAmount(reader)) };
}

/**
 * Writes a snapshot, in as many pieces as it takes for each to fit in one packet.
 *
 * @param first The bytes each piece starts with, which tell it from other messages
 * @param snapshot The snapshot
 * @returns The pieces
 */
export function writeSnapshot(first: readonly number[], snapshot: TSnapshot): Uint8Array<ArrayBuffer>[] {
  const { time, ack, speed, alive, near, core, aboard, spent, players, cars, bodies } = snapshot;
  const from = { x: Math.round(near.x), y: Math.round(near.y) };
  const pieces: { writer: Writer; count: number }[] = [];
  const start = (): { writer: Writer; count: number } => {
    const writer = new Writer();
    const index = pieces.length;

    first.forEach(byte => writer.u8(byte));
    writer.u32(time);
    writer.u8(index);
    writer.whole(from.x);
    writer.whole(from.y);

    if (index === 0) {
      writer.u32(ack);
      writer.u8(shareOf(speed));
      writer.count(alive);
      writeCore(writer, core);
      writeAboard(writer, aboard);
      writeSpent(writer, spent);
      writer.u8(players.length);
      players.forEach(player => writePlayer(writer, player, from));
      writer.u8(Math.min(CARS.most, cars.length));
      cars.slice(0, CARS.most).forEach(car => writeCar(writer, car, from));
    }

    const piece = { writer, count: 0 };

    pieces.push(piece);

    return piece;
  };
  let piece = start();

  for (const body of bodies) {
    // The longest a zombie gets is 17 bytes, and two more end the piece.
    if (piece.writer.length > PIECE_SIZE - 19) {
      piece = start();
    }

    writeBody(piece.writer, body, from);
    piece.count += 1;
  }

  // How many there are of each is only known now, so it ends the piece.
  return pieces.map(({ writer, count }) => {
    writer.u8(count);
    writer.u8(pieces.length);

    return writer.bytes;
  });
}

/**
 * Reads a piece of a snapshot, after its first byte.
 *
 * @param bytes The piece, from its first byte
 * @param reader What to read it from, past the bytes that tell it from other messages
 * @returns The piece
 */
export function readSnapshotPiece(bytes: Uint8Array, reader: Reader): TSnapshotPiece {
  const [zombies = 0, count = 1] = bytes.subarray(-2);
  const time = reader.u32();
  const index = reader.u8();
  const from = { x: reader.whole(), y: reader.whole() };
  const head = index === 0
    ? {
        ack: reader.u32(),
        speed: speedOf(reader.u8()),
        alive: reader.count(),
        core: readCore(reader),
        aboard: readAboard(reader),
        spent: readSpent(reader),
        players: Array.from({ length: Math.min(8, reader.u8()) }, () => readPlayer(reader, from)),
        cars: Array.from({ length: Math.min(CARS.most, reader.u8()) }, () => readCar(reader, from)),
      }
    : null;

  return { time, index, count, head, bodies: Array.from({ length: zombies }, () => readBody(reader, from)) };
}
