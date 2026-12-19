import type { TNullable } from "@eoussama/core";
import type { Material, Scene, Vector } from "excalibur";
import type { TTile } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TPlacedPiece, TPropPiece } from "./map-art";
import type { Stage } from "./stage";

import { Actor, Circle, Color, vec } from "excalibur";

import { shaderMaterial, useShader } from "../fx/materials";
import { againstWall, placePiece } from "./map-art";



/**
 * Glows lie on the ground, under everyone.
 */
const GLOW_DEPTH = -0.45;

/**
 * How strongly a glow shows: soft, so it marks the spot without washing out the ground.
 */
const GLOW_STRENGTH = 0.6;

/**
 * A piece set on its tile over a pool of light.
 */
export interface TLitPiece extends TPlacedPiece {
  readonly glow: Actor;
}

/**
 * Stands a piece on a tile, its back against whatever stands behind it, with its shadow and a
 * colored glow under it, such as a perk machine or the mystery box. It's drawn no wider than its
 * tile, so the walls beside it never hide its edges.
 *
 * @param stage The town's stage
 * @param level The level, whose walls the piece rests against
 * @param tile The tile
 * @param piece The baked piece
 * @param glow The glow's color
 * @param scale How large to draw it, or as large as its tile allows when left out
 * @returns The piece, its glow and shadow, and where its top is
 */
export function placeLit(stage: Stage, level: TLevel, tile: TTile, piece: TPropPiece, glow: string, scale = Infinity): TLitPiece {
  const { tileSize } = level.grid;
  const fitted = Math.min(scale, tileSize / piece.size.x);
  const front = againstWall(level, tile, piece, fitted);
  const light = groundGlow(stage, vec(front.x, front.y - (piece.depth * fitted) / 2), glow, tileSize);

  return { ...placePiece(stage, new Actor({ pos: front }), piece, fitted), glow: light };
}

/**
 * The glow materials made so far, by color, shared by every glow of that color in every town.
 */
const GLOWS = new Map<string, TNullable<Material>>();

/**
 * Gets the glow material of a color: one per color, made once, since making one compiles its
 * shader.
 *
 * @param scene The scene, whose engine draws it
 * @param color The color
 * @returns The material, or `null` without WebGL
 */
function glowOf(scene: Scene, color: string): TNullable<Material> {
  if (!GLOWS.has(color)) {
    GLOWS.set(color, shaderMaterial(scene, "glow", { u_tone: Color.fromHex(color) }));
  }

  return GLOWS.get(color) ?? null;
}

/**
 * Makes the glow materials of colors ahead of time, before play, so the town growing a machine of
 * a new color never stops to compile its shader.
 *
 * @param scene The scene, whose engine draws them
 * @param colors The colors
 */
export function prepareGlows(scene: Scene, colors: Iterable<string>): void {
  for (const color of colors) {
    glowOf(scene, color);
  }
}

/**
 * Lays a soft pool of colored light on the ground, with motes drifting up, under something the
 * player can use: a perk machine, the box, a weapon stand or the bench.
 *
 * @param stage The town's stage
 * @param at The middle of what it lies under, on the ground
 * @param color Its color
 * @param tileSize The level's tile size
 * @returns The glow
 */
export function groundGlow(stage: Stage, at: Vector, color: string, tileSize: number): Actor {
  const material = glowOf(stage.scene, color);

  // The shader's pool of light sits low in its quad, with room above for motes to drift up.
  const light = new Actor({ pos: at, anchor: material ? vec(0.5, 0.78) : vec(0.5, 0.5), z: GLOW_DEPTH });

  if (material) {
    useShader(light, material, tileSize * 4, tileSize * 4.4);
    light.graphics.opacity = GLOW_STRENGTH;
  }
  else {
    light.graphics.use(new Circle({ radius: tileSize * 0.9, color: Color.fromHex(color) }));
    light.graphics.opacity = 0.35 * GLOW_STRENGTH;
  }

  stage.add(light);

  return light;
}
