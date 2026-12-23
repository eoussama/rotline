import type { TNullable } from "@eoussama/core";
import type { Actor, Sprite } from "excalibur";
import type { TDefenseId } from "../content/defenses";
import type { TVec } from "../core/vec";

import { invariant } from "@eoussama/core";
import { ImageSource, SpriteSheet, vec } from "excalibur";

import { seedOf } from "../core/seed";
import { Resources, Sheets } from "../resources";
import { paintCanvas } from "./canvas";
import { CHARACTER_SCALE } from "./wardrobe";
import { paintWorn, WEAR_STAGES } from "./wear";



/**
 * What's drawn for a defense set down in the town, baked from models: a turret's legs and its gun,
 * a spike strip across the ground or turned to run down it, a flame vent dark or burning, a blade
 * trap's motor and its blades, a tesla coil quiet or arcing, a boombox on and off the beat, and a
 * mortar's plate and its tube.
 */
export type TDefenseLook = "turretBase" | "turretGun" | "spikes" | "spikesTurned" | "vent" | "ventTurned" | "ventLit" | "ventLitTurned" | "bladeBase" | "blades" | "tesla" | "teslaLit" | "boombox" | "boomboxBeat" | "mortarBase" | "mortarTube";

/**
 * One frame of a look in the defenses' sheet, in sheet pixels: where it sits in the sheet, where its
 * corner goes from the middle of the ground the defense stands on, and for a gun, where its shots
 * leave from.
 */
export interface TDefenseFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly tip?: TVec;
}

/**
 * The defenses' sheet, saved by the sprite baker: how many times the characters' detail it's baked
 * at, and each look's frames. A gun has one for each way it can point, clockwise from the right, and
 * blades one for each step of a quarter turn.
 */
export interface TDefenseSheet {
  readonly detail: number;
  readonly looks: Readonly<Record<TDefenseLook, readonly TDefenseFrame[]>>;
}

/**
 * How long to leave between painting one stage of wear and the next, in milliseconds.
 */
const PAINT_PAUSE = 400;

/**
 * The sheet at each stage of wear, painted the first time it's asked for.
 */
const sheets = new Map<number, ImageSource>();

/**
 * Each frame's sprite at each stage of wear.
 */
const sprites = new Map<string, Sprite>();

/**
 * Finds how large a sheet pixel is drawn, in world units.
 *
 * @returns The scale
 */
function drawnScale(): number {
  return CHARACTER_SCALE / Sheets.defenses.detail;
}

/**
 * Gets one frame of a look.
 *
 * @param look The look
 * @param index Which, from 0
 * @returns The frame
 */
function frameOf(look: TDefenseLook, index: number): TDefenseFrame {
  const frames = Sheets.defenses.looks[look];
  const frame = frames[index % frames.length];

  invariant(frame, `The defenses' sheet has no "${look}"`);

  return frame;
}

/**
 * Paints the whole sheet as worn as a stage, each frame on its own: grimier, cracked and chipped the
 * more it's been through.
 *
 * @param stage How worn, 0 for new up to the last of the wear stages
 * @returns The sheet
 */
function sheetAt(stage: number): ImageSource {
  if (stage <= 0) {
    return Resources.defenses;
  }

  let sheet = sheets.get(stage);

  if (!sheet) {
    const { image } = Resources.defenses;

    sheet = ImageSource.fromHtmlCanvasElement(paintCanvas(image.naturalWidth, image.naturalHeight, (context) => {
      for (const [look, frames] of Object.entries(Sheets.defenses.looks)) {
        for (const { x, y, width, height } of frames) {
          const whole = paintCanvas(width, height, canvas => canvas.drawImage(image, x, y, width, height, 0, 0, width, height), true);

          context.drawImage(paintWorn(whole, width, height, stage, seedOf(look)?.value ?? 1, Math.min(width, height)), x, y);
        }
      }
    }));
    sheets.set(stage, sheet);
  }

  return sheet;
}

/**
 * Draws a defense's look, standing on where its actor is.
 *
 * @param actor The actor that shows it
 * @param look What it looks like
 * @param stage How worn, 0 for new up to the last of the wear stages
 * @param index Which of the look's frames, for one that turns
 */
export function drawDefense(actor: Actor, look: TDefenseLook, stage = 0, index = 0): void {
  const frame = frameOf(look, index);
  const key = `${look}|${index % Sheets.defenses.looks[look].length}|${stage}`;
  const scale = drawnScale();
  let sprite = sprites.get(key);

  if (!sprite) {
    const { x, y, width, height } = frame;

    sprite = SpriteSheet.fromImageSourceWithSourceViews({ image: sheetAt(stage), sourceViews: [{ x, y, width, height }] }).sprites[0];
    invariant(sprite, `Could not cut "${look}" out of the defenses' sheet`);
    sprite.scale = vec(scale, scale);
    sprites.set(key, sprite);
  }

  actor.graphics.anchor = vec(0, 0);
  actor.graphics.offset = vec(frame.left * scale, frame.top * scale);
  actor.graphics.use(sprite);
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
  const frames = [id === "boombox" ? base : LIT[base] ?? base, ...(moving ? [moving] : [])].map(look => frameOf(look, 0));
  const left = Math.min(...frames.map(frame => frame.left));
  const top = Math.min(...frames.map(frame => frame.top));
  const right = Math.max(...frames.map(frame => frame.left + frame.width));
  const bottom = Math.max(...frames.map(frame => frame.top + frame.height));

  return paintCanvas(right - left, bottom - top, (context) => {
    for (const frame of frames) {
      context.drawImage(Resources.defenses.image, frame.x, frame.y, frame.width, frame.height, frame.left - left, frame.top - top, frame.width, frame.height);
    }
  }).toDataURL();
}

/**
 * Finds which of a gun's frames points nearest a way.
 *
 * @param look The gun
 * @param angle The way, in radians clockwise from the right, as seen on the screen
 * @returns The frame
 */
export function aimedFrame(look: TDefenseLook, angle: number): number {
  const { length } = Sheets.defenses.looks[look];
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
  const { tip } = frameOf(look, index);
  const scale = drawnScale();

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
  const { top, height } = frameOf(look, 0);

  return (top + height) * drawnScale();
}

/**
 * Paints every look at every stage of wear ahead of time, a stage at a time with a pause between, so
 * the page never freezes for it: a painted sheet takes a moment to load, so painted only when first
 * needed, a defense would show blank for that moment as it's worn down.
 *
 * @returns When they're all painted
 */
export async function paintDefenses(): Promise<void> {
  for (let stage = 1; stage <= WEAR_STAGES; stage++) {
    await new Promise(resolve => setTimeout(resolve, PAINT_PAUSE));
    sheetAt(stage);
  }
}
