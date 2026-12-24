import type { TNullable } from "@eoussama/core";
import type { TPose } from "../art/skin";
import type { TEliteKind } from "../content/elites";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TDash } from "../core/dash";
import type { TPowerMove } from "../core/powers";
import type { TVec } from "../core/vec";
import type { Reader } from "./bytes";

import { isDefined } from "@eoussama/core";

import { ELITES } from "../content/elites";
import { GUNS, MELEE } from "../content/weapons";
import { ZOMBIES } from "../content/zombies";
import { Writer } from "./bytes";



/**
 * What a zombie looks like at one moment.
 */
export interface TBodyLook {
  readonly id: number;
  readonly kind: TZombieKind;
  readonly at: TVec;
  /** The way it faces, as an angle */
  readonly facing: number;
  readonly pose: TPose;
  readonly elite: TNullable<TEliteKind>;
  /** What it glows with, if it's no elite */
  readonly glow: TNullable<"rage" | "chill">;
  /** How high it's leaping */
  readonly hop: number;
  /** How much of it shows as it comes out of the ground, from 0 to 1 */
  readonly shown: number;
  /** The move it's winding up for, which the ground warns of: which way, and how long is left */
  readonly winds: TNullable<{ readonly move: TPowerMove; readonly angle: number; readonly left: number }>;
  /** A boss's health, as a share of all it had, or `null` for others, whose health nobody is shown */
  readonly health: TNullable<number>;
}

/**
 * What a player's animal looks like at one moment.
 */
export interface TPetLook {
  readonly at: TVec;
  readonly facing: number;
  readonly pose: TPose;
}

/**
 * What a player looks like at one moment.
 */
export interface TPlayerLook {
  readonly seat: number;
  readonly at: TVec;
  readonly facing: number;
  readonly pose: TPose;
  /** Their health, as a share of the most they can have */
  readonly health: number;
  readonly gun: TGunId;
  readonly level: number;
  readonly evolved: boolean;
  readonly melee: TMeleeId;
  readonly sawing: boolean;
  readonly carrying: boolean;
  /** Whether nothing can touch them right now, which shows */
  readonly guarded: boolean;
  /** Whether they're up, down with so many seconds left, or out until the next round */
  readonly standing: "up" | "down" | "out";
  readonly bleed: number;
  /** How far along a teammate is helping them up, from 0 to 1 */
  readonly helped: number;
  readonly pet: TNullable<TPetLook>;
}

/**
 * What a player's next step depends on, exactly, so their own device can take it at once and have it come out
 * the same as the host's.
 */
export interface TPlayerCore {
  readonly at: TVec;
  readonly push: TVec;
  readonly dash: TDash;
  readonly guard: number;
  readonly reel: number;
  readonly grip: number;
  readonly health: number;
  readonly sinceDamage: number;
}

/**
 * How much a player has left of what their own orders use up.
 */
export interface TPlayerSpent {
  /** Which of their guns is out */
  readonly active: number;
  /** Each gun's rounds, in it and to spare, and the seconds left of a reload */
  readonly guns: readonly { readonly magazine: number; readonly reserve: number; readonly reloading: number }[];
  readonly grenades: number;
  readonly mines: number;
  /** How charged their ability is, from 0 to 1 */
  readonly charge: number;
}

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
  readonly core: TPlayerCore;
  readonly spent: TPlayerSpent;
  readonly players: readonly TPlayerLook[];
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
  readonly head: TNullable<Omit<TSnapshot, "time" | "bodies">>;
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
const TELLS = { elite: 1, rage: 2, chill: 4, hop: 8, rising: 16, winds: 32, health: 64 } as const;

/**
 * What a player's bytes tell of.
 */
const SHOWS = { evolved: 1, sawing: 2, carrying: 4, guarded: 8, pet: 16 } as const;

/**
 * How many poses fit in a byte beside the kind, and how fine places, angles, shares and seconds are kept.
 */
const POSE_ROOM = 8;
const FINE = 8;
const TURN = 256;
const SHARE = 255;
const CENTI = 100;

/**
 * The most bytes a piece takes, which goes through any network in one packet, and what one starts with.
 */
export const PIECE_SIZE = 1100;

/**
 * Turns an angle into one byte.
 *
 * @param angle The angle
 * @returns The byte
 */
function turnOf(angle: number): number {
  return ((Math.round((angle / (Math.PI * 2)) * TURN) % TURN) + TURN) % TURN;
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
  const { id, kind, at, facing, pose, elite, glow, hop, shown, winds, health } = body;

  writer.u16(id % 0x10000);
  writer.u8(KINDS.indexOf(kind) * POSE_ROOM + POSES.indexOf(pose));
  writer.u8(
    (elite ? TELLS.elite : 0)
    + (glow === "rage" ? TELLS.rage : 0)
    + (glow === "chill" ? TELLS.chill : 0)
    + (hop > 0 ? TELLS.hop : 0)
    + (shown < 1 ? TELLS.rising : 0)
    + (winds ? TELLS.winds : 0)
    + (isDefined(health) ? TELLS.health : 0),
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
    at: readSpot(reader, from),
    facing: readAngle(reader),
    elite: has(TELLS.elite) ? listed(ELITE_LIST, reader.u8()) : null,
    hop: has(TELLS.hop) ? reader.u8() : 0,
    shown: has(TELLS.rising) ? reader.u8() / SHARE : 1,
    winds: has(TELLS.winds) ? { move: listed(MOVES, reader.u8()), angle: readAngle(reader), left: reader.u8() / CENTI } : null,
    health: has(TELLS.health) ? reader.u8() / SHARE : null,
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
  const { seat, at, facing, pose, health, gun, level, evolved, melee, sawing, carrying, guarded, standing, bleed, helped, pet } = player;

  writer.u8(seat * POSE_ROOM + POSES.indexOf(pose));
  writer.u8((evolved ? SHOWS.evolved : 0) + (sawing ? SHOWS.sawing : 0) + (carrying ? SHOWS.carrying : 0) + (guarded ? SHOWS.guarded : 0) + (pet ? SHOWS.pet : 0));
  // Someone on the other side of town is farther than two bytes tell.
  writer.whole(Math.round((at.x - from.x) * FINE));
  writer.whole(Math.round((at.y - from.y) * FINE));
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

  if (pet) {
    writer.whole(Math.round((pet.at.x - from.x) * FINE));
    writer.whole(Math.round((pet.at.y - from.y) * FINE));
    writer.u8(turnOf(pet.facing));
    writer.u8(POSES.indexOf(pet.pose));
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
    at: readFar(reader, from),
    facing: readAngle(reader),
    health: reader.u8() / SHARE,
    gun: listed(GUN_LIST, reader.u8()),
    level: reader.u8(),
    melee: listed(MELEE_LIST, reader.u8()),
    standing: listed(STANDINGS, reader.u8()),
  };
  const down = look.standing === "down" ? { bleed: reader.u16() / CENTI, helped: reader.u8() / SHARE } : { bleed: 0, helped: 0 };

  return { ...look, ...down, pet: has(SHOWS.pet) ? { at: readFar(reader, from), facing: readAngle(reader), pose: listed(POSES, reader.u8()) } : null };
}

/**
 * Writes what a player's next step depends on.
 *
 * @param writer What to write with
 * @param core It
 */
function writeCore(writer: Writer, core: TPlayerCore): void {
  const { at, push, dash, guard, reel, grip, health, sinceDamage } = core;

  for (const value of [at.x, at.y, push.x, push.y, dash.left, dash.refill, dash.direction.x, dash.direction.y, guard, reel, grip, health, sinceDamage]) {
    writer.f32(value);
  }

  writer.u8(dash.charges);
}

/**
 * Reads what a player's next step depends on.
 *
 * @param reader What to read from
 * @returns It
 */
function readCore(reader: Reader): TPlayerCore {
  const at = { x: reader.f32(), y: reader.f32() };
  const push = { x: reader.f32(), y: reader.f32() };
  const [left, refill] = [reader.f32(), reader.f32()];
  const direction = { x: reader.f32(), y: reader.f32() };
  const [guard, reel, grip, health, sinceDamage] = [reader.f32(), reader.f32(), reader.f32(), reader.f32(), reader.f32()];

  return { at, push, dash: { left, refill, direction, charges: reader.u8() }, guard, reel, grip, health, sinceDamage };
}

/**
 * Writes what a player has left.
 *
 * @param writer What to write with
 * @param spent It
 */
function writeSpent(writer: Writer, spent: TPlayerSpent): void {
  writer.u8(spent.active);
  writer.u8(spent.guns.length);

  for (const { magazine, reserve, reloading } of spent.guns) {
    writer.count(magazine);
    writer.count(Math.round(reserve));
    writer.count(Math.round(reloading * 1000));
  }

  writer.u8(spent.grenades);
  writer.u8(spent.mines);
  writer.u16(Math.round(spent.charge * 0xFFFF));
}

/**
 * Reads what a player has left.
 *
 * @param reader What to read from
 * @returns It
 */
function readSpent(reader: Reader): TPlayerSpent {
  const active = reader.u8();
  const guns = Array.from({ length: Math.min(8, reader.u8()) }, () => ({ magazine: reader.count(), reserve: reader.count(), reloading: reader.count() / 1000 }));

  return { active, guns, grenades: reader.u8(), mines: reader.u8(), charge: reader.u16() / 0xFFFF };
}

/**
 * Writes a snapshot, in as many pieces as it takes for each to fit in one packet.
 *
 * @param first The byte each piece starts with, which tells it from other messages
 * @param snapshot The snapshot
 * @returns The pieces
 */
export function writeSnapshot(first: number, snapshot: TSnapshot): Uint8Array<ArrayBuffer>[] {
  const { time, ack, speed, alive, core, spent, players, bodies } = snapshot;
  const from = { x: Math.round(core.at.x), y: Math.round(core.at.y) };
  const pieces: { writer: Writer; count: number; countAt: number }[] = [];
  const start = (): { writer: Writer; count: number } => {
    const writer = new Writer();
    const index = pieces.length;

    writer.u8(first);
    writer.u32(time);
    writer.u8(index);
    writer.whole(from.x);
    writer.whole(from.y);

    if (index === 0) {
      writer.u32(ack);
      writer.u8(shareOf(speed));
      writer.count(alive);
      writeCore(writer, core);
      writeSpent(writer, spent);
      writer.u8(players.length);
      players.forEach(player => writePlayer(writer, player, from));
    }

    const piece = { writer, count: 0, countAt: 0 };

    pieces.push(piece);

    return piece;
  };
  let piece = start();

  for (const body of bodies) {
    // The longest a zombie gets is 16 bytes, and two more end the piece.
    if (piece.writer.length > PIECE_SIZE - 18) {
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
 * @param reader What to read it from, past that byte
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
        speed: Math.max(0.05, reader.u8() / SHARE),
        alive: reader.count(),
        core: readCore(reader),
        spent: readSpent(reader),
        players: Array.from({ length: Math.min(8, reader.u8()) }, () => readPlayer(reader, from)),
      }
    : null;

  return { time, index, count, head, bodies: Array.from({ length: zombies }, () => readBody(reader, from)) };
}
