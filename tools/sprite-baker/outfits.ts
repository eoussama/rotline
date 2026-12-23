import type { TNullable } from "@eoussama/core";
import type { MeshStandardMaterial, Object3D } from "three";

import { invariant, isDefined } from "@eoussama/core";
import { Box3, CanvasTexture, Group, Mesh, PropertyBinding, SkinnedMesh, SRGBColorSpace, Vector3 } from "three";

import { MADE } from "./kit";



/**
 * Something a character wears: a piece built round part of the body and fixed to one of its bones,
 * so it moves with it.
 */
export interface TWorn {
  /** The piece, the name of a model `tools/model-maker/make-wear.py` makes */
  readonly piece: string;
  /** The bone it's fixed to */
  readonly on: string;
  /** The bones whose skin it's fitted round; defaults to the one it's fixed to */
  readonly around?: readonly string[];
}

/**
 * How a kit character is dressed up as someone else: the kit paints every body from one small
 * palette, so swapping palette colors recolors its clothes and skin, and worn pieces change its
 * outline.
 */
export interface TOutfit {
  /** Palette colors swapped, from the kit's to the new one */
  readonly paint?: Readonly<Record<string, string>>;
  /** Palette colors, after the swap, that give off light */
  readonly glow?: readonly string[];
  /** Palette colors, before the swap, whose parts are left out, such as hair too tall for a cap */
  readonly hides?: readonly string[];
  readonly wears?: readonly TWorn[];
}

/**
 * The name worn pieces go by, so they show with the body they're on.
 */
export const WORN = "Worn";

/**
 * How far a palette color may be from the one asked for and still count as it, per channel: image
 * decoding nudges colors by a step or so.
 */
const TOLERANCE = 5;

/**
 * Reads a hex color's channels.
 *
 * @param hex The color, such as `#2a2927`
 * @returns Red, green and blue, from 0 to 255
 */
function channels(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);

  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Finds a bone by the kit's name for it: the loader strips the dots.
 *
 * @param root The model
 * @param name The bone's name
 * @returns The bone
 */
function boneNamed(root: Object3D, name: string): Object3D {
  const bone = root.getObjectByName(PropertyBinding.sanitizeNodeName(name));

  invariant(bone, `The model has no bone named ${name}`);

  return bone;
}

/**
 * Swaps a model's palette colors and lights the ones that glow, in copies of its texture.
 *
 * @param root The model
 * @param outfit The outfit
 */
function repaint(root: Object3D, outfit: TOutfit): void {
  const swaps = Object.entries(outfit.paint ?? {}).map(([from, to]) => ({ from: channels(from), to: channels(to) }));
  const lights = (outfit.glow ?? []).map(channels);
  let painted: TNullable<{ map: CanvasTexture; light: CanvasTexture }> = null;

  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }

    for (const material of [object.material].flat() as MeshStandardMaterial[]) {
      if (!material.map) {
        continue;
      }

      painted ??= paintedPalette(material.map.image as CanvasImageSource & { width: number; height: number }, swaps, lights);
      material.map = painted.map;

      if (lights.length > 0) {
        material.emissiveMap = painted.light;
        material.emissive.set("#ffffff");
        material.emissiveIntensity = 0.85;
      }
    }
  });
}

/**
 * Draws a palette with colors swapped, and beside it only the colors that glow.
 *
 * @param image The kit's palette
 * @param swaps The colors to swap
 * @param lights The colors, after the swap, that glow
 * @returns The two textures, laid out as glTF lays textures out
 */
function paintedPalette(image: CanvasImageSource & { width: number; height: number }, swaps: readonly { from: readonly [number, number, number]; to: readonly [number, number, number] }[], lights: readonly (readonly [number, number, number])[]): { map: CanvasTexture; light: CanvasTexture } {
  const [map, light] = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width: image.width, height: image.height })) as [HTMLCanvasElement, HTMLCanvasElement];
  const mapContext = map.getContext("2d");
  const lightContext = light.getContext("2d");

  invariant(mapContext && lightContext, "Could not create the palette canvas");
  mapContext.drawImage(image, 0, 0);

  const pixels = mapContext.getImageData(0, 0, map.width, map.height);
  const glows = lightContext.createImageData(map.width, map.height);
  const near = (at: number, color: readonly [number, number, number]): boolean => color.every((value, channel) => Math.abs((pixels.data[at + channel] ?? 0) - value) <= TOLERANCE);

  for (let at = 0; at < pixels.data.length; at += 4) {
    const swap = swaps.find(({ from }) => near(at, from));

    if (swap) {
      pixels.data.set(swap.to, at);
    }

    const lit = lights.some(color => near(at, color));

    glows.data.set([...(lit ? pixels.data.slice(at, at + 3) : [0, 0, 0]), 255], at);
  }

  mapContext.putImageData(pixels, 0, 0);
  lightContext.putImageData(glows, 0, 0);

  const textures = [map, light].map(canvas => Object.assign(new CanvasTexture(canvas), { flipY: false, colorSpace: SRGBColorSpace })) as [CanvasTexture, CanvasTexture];

  return { map: textures[0], light: textures[1] };
}

/**
 * Cuts out the parts of a model painted in some palette colors.
 *
 * @param root The model
 * @param colors The kit's colors for them
 */
function hide(root: Object3D, colors: readonly string[]): void {
  const hidden = colors.map(channels);

  root.traverse((object) => {
    const material = object instanceof Mesh ? ([object.material].flat()[0] as MeshStandardMaterial) : null;

    if (!(object instanceof Mesh) || !material?.map) {
      return;
    }

    const image = material.map.image as CanvasImageSource & { width: number; height: number };
    const context = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");

    invariant(context, "Could not create the palette canvas");
    context.drawImage(image, 0, 0);

    const { data } = context.getImageData(0, 0, image.width, image.height);
    const geometry = object.geometry.clone();
    const uvs = geometry.getAttribute("uv");
    const corners = geometry.getIndex();

    invariant(corners, "The model's skin has no index");

    const shown = (corner: number): boolean => {
      const at = (Math.min(image.height - 1, Math.floor(uvs.getY(corner) * image.height)) * image.width + Math.min(image.width - 1, Math.floor(uvs.getX(corner) * image.width))) * 4;

      return !hidden.some(color => color.every((value, channel) => Math.abs((data[at + channel] ?? 0) - value) <= TOLERANCE));
    };
    const kept: number[] = [];

    for (let index = 0; index < corners.count; index += 3) {
      const face = [corners.getX(index), corners.getX(index + 1), corners.getX(index + 2)];

      if (face.every(shown)) {
        kept.push(...face);
      }
    }

    geometry.setIndex(kept);
    object.geometry = geometry;
  });
}

/**
 * Finds the box round the skin that follows some bones most, as the model stands now.
 *
 * @param root The model
 * @param bones The bones' names
 * @returns The box, in world units
 */
function skinBox(root: Object3D, bones: readonly string[]): Box3 {
  const wanted = bones.map(name => boneNamed(root, name));
  const box = new Box3();
  const point = new Vector3();

  root.traverse((object) => {
    if (!(object instanceof SkinnedMesh) || !object.visible) {
      return;
    }

    const joints = object.geometry.getAttribute("skinIndex");

    // Only what's drawn, without anything the outfit left out.
    for (const index of new Set(Array.from<number>(object.geometry.getIndex()?.array ?? Array.from({ length: joints.count }, (_, at) => at)))) {
      const bone = object.skeleton.bones[joints.getX(index)];

      if (isDefined(bone) && wanted.includes(bone)) {
        box.expandByPoint(object.getVertexPosition(index, point).applyMatrix4(object.matrixWorld));
      }
    }
  });

  invariant(!box.isEmpty(), `No skin follows ${bones.join(", ")}`);

  return box;
}

/**
 * Dresses a character: repaints it, then stretches each worn piece, made for a body part 1 by 1 by
 * 1, round its part of the body and fixes it to its bone. The model stands in its rest pose, at its
 * final size, facing +z.
 *
 * @param root The model
 * @param outfit What it wears
 * @param load Loads a model
 * @returns When it's dressed
 */
export async function dress(root: Object3D, outfit: TOutfit, load: (url: string) => Promise<Object3D>): Promise<void> {
  if (outfit.hides) {
    hide(root, outfit.hides);
  }

  if (outfit.paint || outfit.glow) {
    repaint(root, outfit);
  }

  root.updateMatrixWorld(true);

  for (const { piece, on, around } of outfit.wears ?? []) {
    const box = skinBox(root, around ?? [on]);
    const worn = new Group();
    const model = await load(`${MADE}/${piece}.glb`);

    // Stretched inside the group that goes on the bone, which only turns and moves: a bone at a
    // slant would skew a stretched one.
    box.getSize(model.scale);
    worn.name = WORN;
    worn.add(model);
    box.getCenter(worn.position);
    worn.updateMatrixWorld(true);
    boneNamed(root, on).attach(worn);
  }
}
