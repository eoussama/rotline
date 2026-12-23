import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TDefenseId } from "../content/defenses";
import type { TVec } from "../core/vec";
import type { TLookFrame, TLookSheet } from "./look-sheet";

import { Resources, Sheets } from "../resources";
import { LookSheet } from "./look-sheet";



/**
 * What's drawn for a defense set down in the town, baked from models: a turret's legs and its gun,
 * a spike strip across the ground or turned to run down it, a flame vent dark or burning, a blade
 * trap's motor and its blades, a tesla coil quiet or arcing, a boombox on and off the beat, and a
 * mortar's plate and its tube.
 */
export type TDefenseLook = "turretBase" | "turretGun" | "spikes" | "spikesTurned" | "vent" | "ventTurned" | "ventLit" | "ventLitTurned" | "bladeBase" | "blades" | "tesla" | "teslaLit" | "boombox" | "boomboxBeat" | "mortarBase" | "mortarTube";

/**
 * One frame of a look in the defenses' sheet.
 */
export type TDefenseFrame = TLookFrame;

/**
 * The defenses' sheet. A gun has a frame for each way it can point, clockwise from the right, and blades
 * one for each step of a quarter turn.
 */
export type TDefenseSheet = TLookSheet<TDefenseLook>;

/**
 * The sheet every defense is drawn from.
 */
const SHEET = new LookSheet<TDefenseLook>(Resources.defenses, Sheets.defenses);

/**
 * Draws a defense's look, standing on where its actor is.
 *
 * @param actor The actor that shows it
 * @param look What it looks like
 * @param stage How worn, 0 for new up to the last of the wear stages
 * @param index Which of the look's frames, for one that turns
 */
export function drawDefense(actor: Actor, look: TDefenseLook, stage = 0, index = 0): void {
  SHEET.draw(actor, look, stage, index);
}

/**
 * How each defense looks: its base, and what moves on top of it, a gun that turns to aim, a mortar's
 * tube, or a blade trap's blades.
 */
export const LOOKS: Readonly<Record<TDefenseId, readonly [TDefenseLook, TNullable<TDefenseLook>]>> = {
  turret: ["turretBase", "turretGun"],
  spikes: ["spikes", null],
  vent: ["vent", null],
  blades: ["bladeBase", "blades"],
  tesla: ["tesla", null],
  boombox: ["boombox", null],
  mortar: ["mortarBase", "mortarTube"],
};

/**
 * How each look goes while it burns, arcs or thumps.
 */
export const LIT: Readonly<Partial<Record<TDefenseLook, TDefenseLook>>> = { vent: "ventLit", ventTurned: "ventLitTurned", tesla: "teslaLit", boombox: "boomboxBeat" };

/**
 * Pictures a defense on its own, new, to show on the page: at work, but for a boombox, whose cones are
 * in place only off the beat.
 *
 * @param id The defense
 * @returns The picture, as an image address
 */
export function defensePicture(id: TDefenseId): string {
  const [base, moving] = LOOKS[id];

  return SHEET.picture([{ look: id === "boombox" ? base : LIT[base] ?? base }, ...(moving ? [{ look: moving }] : [])]);
}

/**
 * Finds which of a gun's frames points nearest a way.
 *
 * @param look The gun
 * @param angle The way, in radians clockwise from the right, as seen on the screen
 * @returns The frame
 */
export function aimedFrame(look: TDefenseLook, angle: number): number {
  const length = SHEET.count(look);
  const step = Math.round(angle / (Math.PI * 2) * length);

  return ((step % length) + length) % length;
}

/**
 * Finds where a gun's shots leave from, from where it stands.
 *
 * @param look The gun
 * @param index Which way it points, by its frame
 * @returns The point, in world units, or `null` for what doesn't shoot
 */
export function muzzleOf(look: TDefenseLook, index: number): TNullable<TVec> {
  const { tip } = SHEET.frame(look, index);
  const { scale } = SHEET;

  return tip ? { x: tip.x * scale, y: tip.y * scale } : null;
}

/**
 * Finds how far below where a defense stands its picture goes on, such as to rest that edge in the
 * player's hands.
 *
 * @param look What it looks like
 * @returns How far, in world units
 */
export function defenseFoot(look: TDefenseLook): number {
  const { top, height } = SHEET.frame(look, 0);

  return (top + height) * SHEET.scale;
}

/**
 * Paints every defense at every stage of wear ahead of time, so none shows blank as it's worn down.
 *
 * @returns When they're all painted
 */
export async function paintDefenses(): Promise<void> {
  await SHEET.paint();
}
