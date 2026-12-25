import type { Material, Object3D } from "three";

import type { TFittedPart, THeldArt } from "./kit";

import { invariant } from "@eoussama/core";
import { Box3, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshStandardMaterial, Raycaster, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3 } from "three";

import { paintCanvas } from "../../src/art/canvas";

import { GUN_PARTS_FOLDER, WEAPONS } from "./kit";
import { STREET_TILES } from "./map-jobs";



/**
 * Builds a set piece: a prop made of simple shapes in the kit's flat-shaded style, sometimes with
 * a kit model on it.
 */
export type TPieceBuilder = (load: (url: string) => Promise<Object3D>) => Promise<Group>;

/**
 * Kit units per map tile: a street piece is 8 units across and covers 6 tiles. Read when a piece
 * is built, since the job list that imports these builders defines the tile count.
 *
 * @returns The units per tile
 */
function tile(): number {
  return 8 / STREET_TILES;
}


/**
 * The set pieces' colors.
 */
export const COLORS = {
  concrete: "#76716a",
  concreteDark: "#55514b",
  post: "#4c4842",
  plank: "#8d6640",
  plankLight: "#a47a4d",
  nail: "#cfc8bf",
  board: "#3c4738",
  frame: "#6b6f63",
  leg: "#3a3a3a",
  lamp: "#ffd25a",
  wood: "#8a6340",
  woodDark: "#6a4a2c",
  steel: "#8f969c",
  toolbox: "#b8322a",
  plywood: "#a98b62",
  plywoodDark: "#8c7150",
  awning: "#7d8387",
  sandbag: "#a8996e",
  cabinet: "#6b7378",
  cabinetDark: "#50575c",
  cabinetDoor: "#7b8489",
  stone: "#8a857c",
  stoneDark: "#67625a",
  pool: "#3d4f47",
  iron: "#2f3233",
} as const;

/**
 * A box, placed by its center.
 *
 * @param size Its width, height and depth
 * @param color Its color, or a texture for its faces
 * @param at Its center
 * @param turn Its tilt about the view axis, in radians
 * @returns The box
 */
export function box(size: readonly [number, number, number], color: string | CanvasTexture, at: readonly [number, number, number], turn = 0): Mesh {
  const material = typeof color === "string"
    ? new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true })
    : new MeshStandardMaterial({ map: color, roughness: 0.85 });
  const mesh = new Mesh(new BoxGeometry(...size), material);

  mesh.position.set(...at);
  mesh.rotation.z = turn;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

/**
 * A drum of few sides, placed by its center, faceted like the kit's round things.
 *
 * @param radius Its radius at the foot
 * @param height Its height
 * @param sides How many sides it has
 * @param color Its color
 * @param at Its center
 * @param top Its radius at the top, the foot's if not given
 * @returns The drum
 */
export function drum(radius: number, height: number, sides: number, color: string, at: readonly [number, number, number], top = radius): Mesh {
  const mesh = new Mesh(new CylinderGeometry(top, radius, height, sides), new MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));

  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

/**
 * Paints a texture on a canvas, in the kit's color space.
 *
 * @param width Its width, in pixels
 * @param height Its height, in pixels
 * @param paint Paints it
 * @returns The texture
 */
function paintedTexture(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const texture = new CanvasTexture(paintCanvas(width, height, paint));

  texture.colorSpace = SRGBColorSpace;

  return texture;
}

/**
 * Paints hazard stripes, for a sill's or a stand's front.
 *
 * @returns The texture
 */
export function hazard(): CanvasTexture {
  return paintedTexture(128, 16, (context) => {
    context.fillStyle = "#1e1c1a";
    context.fillRect(0, 0, 128, 16);
    context.fillStyle = "#e8b923";

    for (let stripe = -16; stripe < 128; stripe += 16) {
      context.beginPath();
      context.moveTo(stripe, 16);
      context.lineTo(stripe + 8, 16);
      context.lineTo(stripe + 16, 0);
      context.lineTo(stripe + 8, 0);
      context.fill();
    }
  });
}

/**
 * Loads a weapon, sized so its longest side spans a length, lying along x and facing the camera,
 * with its middle at the origin.
 *
 * @param load Loads a model
 * @param art The weapon's art: a kit weapon's model name, or a model from outside the kit
 * @param length The length to fit
 * @returns The weapon
 */
async function weapon(load: (url: string) => Promise<Object3D>, art: string | THeldArt, length: number): Promise<Object3D> {
  const model = typeof art === "string" ? await load(`${WEAPONS}/${art}.gltf`) : await heldModel(art, load);
  const holder = new Group();
  let size = new Box3().setFromObject(model).getSize(new Vector3());

  // Turn it so its length runs left to right.
  if (size.z > size.x) {
    model.rotation.y = Math.PI / 2;
  }

  holder.add(model);
  size = new Box3().setFromObject(holder).getSize(new Vector3());
  holder.scale.setScalar(length / Math.max(size.x, size.y, size.z));

  const center = new Box3().setFromObject(holder).getCenter(new Vector3());

  model.position.sub(center.divideScalar(holder.scale.x));
  holder.traverse((part) => {
    part.castShadow = true;
  });

  return holder;
}

/**
 * A kit model turned by any angle, for props that read better at a slant than at quarter turns.
 *
 * @param url The model's URL
 * @param angle The turn about the vertical axis, in radians
 * @returns The builder
 */
export function turnedPiece(url: string, angle: number): TPieceBuilder {
  return async (load) => {
    const piece = new Group();
    const model = await load(url);

    model.rotation.y = angle;
    model.traverse((part) => {
      part.castShadow = true;
    });
    piece.add(model);

    return piece;
  };
}

/**
 * A coil of barbed wire lying on the ground along a line toward the camera, barbs sticking out
 * along its loops: it shows that ground is shut, wherever something blocks it that's otherwise
 * hard to see.
 *
 * @param length How long it runs
 * @param x Where across it lies
 * @param radius How thick its loops are
 * @param lean How far each loop leans along the coil, every other one the other way, like
 * concertina wire; a coil seen from its side needs it, or its loops show only their edges
 * @returns The coil
 */
function barbedCoil(length: number, x: number, radius = tile() * 0.3, lean = 0): Group {
  const group = new Group();
  // Loops overlap by about half, however thick the coil, so it reads as wire.
  const pitch = radius * 0.53;
  const turns = Math.max(1, Math.round(length / pitch));
  const points: Vector3[] = [];

  // A loose helix, each loop a little askew, so it reads as wire rather than a spring. A leaning
  // loop swaps sides at its top, where it has no lean, so the wire runs on unbroken.
  for (let step = 0; step <= turns * 12; step++) {
    const angle = (step / 12) * Math.PI * 2;
    const wobble = 1 + 0.12 * Math.sin(step * 0.7);
    const tilt = Math.floor(step / 12) % 2 === 0 ? lean : -lean;
    const side = Math.sin(angle) * radius * wobble;

    points.push(new Vector3(x + side * Math.cos(tilt), radius + Math.cos(angle) * radius * wobble, -length / 2 + (step / (turns * 12)) * length + side * Math.sin(tilt)));
  }

  const wire = new MeshStandardMaterial({ color: "#7d8287", roughness: 0.45, metalness: 0.55, flatShading: true });
  const coil = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), turns * 24, tile() * 0.018, 4, false), wire);

  coil.castShadow = true;
  group.add(coil);

  // Barbs: a short crossed spike every so often along the loops.
  for (let index = 6; index < points.length; index += 9) {
    const at = points[index];

    if (at) {
      for (const turn of [0.6, -0.6]) {
        const barb = new Mesh(new BoxGeometry(tile() * 0.11, tile() * 0.018, tile() * 0.018), wire);

        barb.position.copy(at);
        barb.rotation.set(0, turn, turn);
        barb.castShadow = true;
        group.add(barb);
      }
    }
  }

  return group;
}

/**
 * A boarded panel: a low concrete sill with hazard stripes along its front, a post at each end,
 * and planks nailed across, each at its own slant. It runs left to right, its planks facing the
 * camera.
 *
 * @param length How long it is
 * @param depth How thick its sill is
 * @param boards How many planks are nailed on
 * @returns The panel
 */
function boardedPanel(length: number, depth: number, boards: number): Group {
  const group = new Group();
  const front = depth * 0.26;
  const tilts = [0.06, -0.08, 0.035, -0.055, 0.09];

  group.add(box([length, 0.3, depth * 0.52], COLORS.concrete, [0, 0.15, 0]));
  group.add(box([length * 0.98, 0.16, 0.02], hazard(), [0, 0.15, front + 0.011]));
  group.add(box([0.2, 1.3, depth * 0.56], COLORS.post, [-length / 2 + 0.1, 0.65, 0]));
  group.add(box([0.2, 1.3, depth * 0.56], COLORS.post, [length / 2 - 0.1, 0.65, 0]));

  for (let board = 0; board < boards; board++) {
    const y = 0.48 + board * 0.17;
    const z = front + 0.06 + (board % 2) * 0.03;
    const tilt = tilts[board % tilts.length] ?? 0;

    group.add(box([length * 0.97, 0.15, 0.08], board % 2 === 0 ? COLORS.plank : COLORS.plankLight, [0, y, z], tilt));

    for (const side of [-1, 1]) {
      group.add(box([0.05, 0.05, 0.02], COLORS.nail, [side * (length / 2 - 0.12), y + side * tilt * (length / 2 - 0.12), z + 0.05]));
    }
  }

  return group;
}

/**
 * A boarded window in a wall running left to right: one boarded panel across the gap, with
 * barbed wire coiled along the foot of its sill, like the windows running toward the camera. The
 * coil is slimmer, to stay close to the wall, and its loops lean so they show from the front; one
 * behind would only peek over the planks.
 *
 * @param lengthTiles How long the gap is, in tiles, running left to right
 * @param depthTiles How thick the wall is, in tiles
 * @param boards How many planks are nailed on
 * @returns The builder
 */
export function windowPiece(lengthTiles: number, depthTiles: number, boards: number): TPieceBuilder {
  return async () => {
    const length = lengthTiles * tile();
    const depth = depthTiles * tile();
    const group = boardedPanel(length, depth, boards);
    const radius = tile() * 0.2;
    // A coil runs toward the camera, so it's turned to run left to right.
    const coil = barbedCoil(length * 0.86, 0, radius, 0.75);

    coil.rotation.y = Math.PI / 2;
    coil.position.z = depth * 0.26 + radius + 0.03;
    group.add(coil);

    return group;
  };
}

/**
 * A boarded window in a wall running toward the camera. A panel along such a gap would show the
 * camera only its edge, so two boarded panels zigzag across it instead, like the slanted road
 * barricades, each turned so its planks face the camera; a low curb runs under them, the sill
 * zombies climb over, with barbed wire coiled along it.
 *
 * @param lengthTiles How long the gap is, in tiles, running toward the camera
 * @param depthTiles How thick the wall is, in tiles
 * @param boards How many planks are nailed on each panel
 * @returns The builder
 */
export function alongWindowPiece(lengthTiles: number, depthTiles: number, boards: number): TPieceBuilder {
  return async () => {
    const group = new Group();
    const length = lengthTiles * tile();
    // How far across the wall the zigzag swings, from one side to the other.
    const swing = depthTiles * tile() * 0.8;
    const half = length / 2;
    const angle = Math.atan2(half, swing);

    group.add(box([swing, 0.2, length], COLORS.concrete, [0, 0.1, 0]));
    group.add(box([swing, 0.2, 0.02], hazard(), [0, 0.1, half + 0.011]));

    // Barbed wire along both sides fills what the zigzag leaves open, boards or no boards: the gap
    // stays shut to the player either way.
    for (const side of [-1, 1]) {
      group.add(barbedCoil(length * 0.94, side * swing * 0.3));
    }

    // From the far left corner to the near right of the middle, then back to the near left corner.
    for (const [turn, z] of [[-angle, -half / 2], [angle, half / 2]] as const) {
      const panel = boardedPanel(Math.hypot(swing, half), tile() * 0.6, boards);

      panel.rotation.y = turn;
      panel.position.z = z;
      group.add(panel);
    }

    return group;
  };
}

/**
 * A weapon stand: a framed board on two legs with the weapon mounted on it, hazard stripes under
 * it and a lamp on top, set in a little booth: a plywood backboard between two posts, a sloped
 * sheet-metal awning over it and sandbags at its feet, so it reads as a station wherever it stands.
 *
 * @param art The weapon's art: a kit weapon's model name, or a model from outside the kit
 * @param length How long the weapon is shown
 * @returns The builder
 */
export function rackPiece(art: string | THeldArt, length: number): TPieceBuilder {
  return async (load) => {
    const group = new Group();

    // The booth: a backboard of plywood sheets between two posts, under a sloped awning.
    group.add(box([0.86, 1.9, 0.06], COLORS.plywood, [-0.43, 0.95, -0.22]));
    group.add(box([0.86, 1.9, 0.06], COLORS.plywoodDark, [0.43, 0.95, -0.22]));

    for (const side of [-1, 1]) {
      group.add(box([0.12, 2.05, 0.12], COLORS.post, [side * 0.9, 1.025, -0.2]));
    }

    const awning = box([2.05, 0.05, 0.6], COLORS.awning, [0, 2.02, 0.02]);

    awning.rotation.x = 0.28;
    group.add(awning);
    group.add(box([2.05, 0.08, 0.06], COLORS.post, [0, 1.95, -0.22]));

    // Sandbags heaped at its feet.
    for (const [x, y, z] of [[-0.82, 0.09, 0.25], [-0.52, 0.09, 0.3], [0.55, 0.09, 0.3], [0.85, 0.09, 0.25], [-0.67, 0.25, 0.28], [0.7, 0.25, 0.28]] as const) {
      group.add(box([0.32, 0.17, 0.22], COLORS.sandbag, [x, y, z], (x > 0 ? 1 : -1) * 0.05));
    }

    for (const side of [-1, 1]) {
      group.add(box([0.1, 1.25, 0.1], COLORS.leg, [side * 0.56, 0.625, 0]));
      group.add(box([0.32, 0.06, 0.42], COLORS.leg, [side * 0.56, 0.03, 0]));
    }

    group.add(box([1.32, 0.82, 0.1], COLORS.board, [0, 1.05, 0.06]));

    for (const [size, at] of [
      [[1.42, 0.07, 0.14], [0, 1.47, 0.07]],
      [[1.42, 0.07, 0.14], [0, 0.63, 0.07]],
      [[0.07, 0.9, 0.14], [-0.69, 1.05, 0.07]],
      [[0.07, 0.9, 0.14], [0.69, 1.05, 0.07]],
    ] as const) {
      group.add(box(size, COLORS.frame, at));
    }

    group.add(box([1.3, 0.12, 0.02], hazard(), [0, 0.5, 0.06]));
    group.add(box([0.04, 0.14, 0.04], COLORS.leg, [0, 1.56, 0.07]));
    group.add(box([0.26, 0.09, 0.14], COLORS.lamp, [0, 1.65, 0.09]));

    const shown = await weapon(load, art, length);

    shown.position.set(0, 1.05, 0.2);
    group.add(shown);

    return group;
  };
}

/**
 * A part of a built gun: a box or a cylinder lying along x, flat-shaded like the kit.
 *
 * @param shape The part's shape: a box's size, or a cylinder's radius and length along x
 * @param shape.box A box's width, height and depth
 * @param shape.tube A cylinder's radius and length
 * @param color Its color
 * @param at Its center
 * @param tilt Its tilt about z, in radians, such as a grip leaning back
 * @returns The part
 */
function gunPart(shape: { readonly box?: readonly [number, number, number]; readonly tube?: readonly [number, number] }, color: string, at: readonly [number, number, number], tilt = 0): Mesh {
  const material = new MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, flatShading: true });
  const geometry = shape.tube
    ? new CylinderGeometry(shape.tube[0], shape.tube[0], shape.tube[1], 8).rotateZ(Math.PI / 2)
    : new BoxGeometry(...(shape.box ?? [1, 1, 1]));
  const mesh = new Mesh(geometry, material);

  mesh.position.set(...at);
  mesh.rotation.z = tilt;

  return mesh;
}

/**
 * The guns' colors, from the gun pack's own palette.
 */
const GUN_COLORS = {
  metal: "#3b3d40",
  dark: "#26282a",
  light: "#6d7176",
  wood: "#7a5434",
  woodDark: "#55391f",
  olive: "#5b6142",
  red: "#9c2b22",
  brass: "#b08a3c",
  string: "#d8d0bf",
  flame: "#ff8a2a",
} as const;

/**
 * A flat-shaded part of a built explosive, standing as its geometry stands.
 *
 * @param geometry Its shape
 * @param color Its color
 * @param at Its center
 * @param glow Whether it glows, such as a sensor bomb's light
 * @returns The part
 */
function charge(geometry: CylinderGeometry | BoxGeometry | TorusGeometry, color: string, at: readonly [number, number, number], glow = false): Mesh {
  const material = new MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.15, flatShading: true, ...(glow ? { emissive: color, emissiveIntensity: 0.9 } : {}) });
  const mesh = new Mesh(geometry, material);

  mesh.position.set(...at);

  return mesh;
}

/**
 * A grenade, standing: a faceted olive body, its fuse on top, the lever down its side and the pin's
 * ring, as the game draws the one the player throws.
 *
 * @param x Where it stands along the rack
 * @returns The grenade
 */
function grenade(x: number): Group {
  const shown = new Group();
  const lever = charge(new BoxGeometry(0.06, 0.3, 0.06), GUN_COLORS.light, [x + 0.16, 0.1, 0.05]);
  const ring = charge(new TorusGeometry(0.07, 0.018, 6, 10), GUN_COLORS.brass, [x - 0.12, 0.3, 0.06]);

  lever.rotation.z = -0.18;
  ring.rotation.y = Math.PI / 2.6;
  shown.add(charge(new CylinderGeometry(0.2, 0.18, 0.36, 8), GUN_COLORS.olive, [x, 0, 0]));
  shown.add(charge(new CylinderGeometry(0.205, 0.205, 0.05, 8), "#6e7c4f", [x, 0.06, 0]));
  shown.add(charge(new CylinderGeometry(0.09, 0.12, 0.12, 8), GUN_COLORS.dark, [x, 0.23, 0]));
  shown.add(lever, ring);

  return shown;
}

/**
 * A sensor bomb, its face out: a dark steel disc rimmed in olive with its red light lit, as the
 * game draws the one the player plants.
 *
 * @param x Where it hangs along the rack
 * @returns The sensor bomb
 */
function sensorBomb(x: number): Group {
  const shown = new Group();

  shown.add(charge(new CylinderGeometry(0.32, 0.34, 0.12, 10), GUN_COLORS.olive, [x, 0, 0]));
  shown.add(charge(new CylinderGeometry(0.26, 0.29, 0.16, 10), GUN_COLORS.metal, [x, 0, 0]));
  shown.add(charge(new CylinderGeometry(0.17, 0.2, 0.19, 10), GUN_COLORS.light, [x, 0, 0]));
  shown.add(charge(new CylinderGeometry(0.06, 0.07, 0.24, 8), "#ff5a40", [x, 0, 0], true));
  // Facing out from the board, rather than lying flat as it does on the ground.
  shown.rotation.x = Math.PI / 2;

  return shown;
}

/**
 * Guns the gun pack lacks, and the explosives a stand sells, built in its style: a gun's barrel
 * along x, its top along y, its grip at the origin; explosives standing in a row along x.
 */
const BUILT_GUNS: Readonly<Record<string, () => Group>> = {
  grenades: () => {
    const row = new Group();

    row.add(grenade(-0.5), grenade(0), grenade(0.5));

    return row;
  },
  mines: () => {
    const row = new Group();

    row.add(sensorBomb(-0.38), sensorBomb(0.38));

    return row;
  },
  crossbow: () => {
    const gun = new Group();

    // A wooden stock and body, a pistol grip, and a rail running out to the bow.
    gun.add(gunPart({ box: [1.4, 0.3, 0.24] }, GUN_COLORS.wood, [-0.55, 0.12, 0]));
    gun.add(gunPart({ box: [0.24, 0.6, 0.2] }, GUN_COLORS.woodDark, [0, -0.2, 0], 0.25));
    gun.add(gunPart({ box: [1.5, 0.16, 0.16] }, GUN_COLORS.metal, [0.85, 0.2, 0]));

    // The bow: two limbs swept back from the rail's end, and the string drawn back to the body.
    for (const side of [-1, 1]) {
      const limb = gunPart({ box: [0.12, 0.1, 0.9] }, GUN_COLORS.dark, [1.4, 0.22, side * 0.42]);

      limb.rotation.y = side * 0.45;
      gun.add(limb);

      const string = gunPart({ box: [0.03, 0.03, 1.05] }, GUN_COLORS.string, [0.95, 0.24, side * 0.4]);

      string.rotation.y = side * -1.05;
      gun.add(string);
    }

    // A bolt laid in the rail, its head past the bow.
    gun.add(gunPart({ tube: [0.035, 1.3] }, GUN_COLORS.woodDark, [1.05, 0.32, 0]));
    gun.add(gunPart({ box: [0.16, 0.1, 0.1] }, GUN_COLORS.light, [1.75, 0.32, 0]));

    return gun;
  },
  launcher: () => {
    const gun = new Group();

    // A fat drum of shells over the grip, a short wide tube in front, and a folding stock behind.
    gun.add(gunPart({ tube: [0.36, 0.55] }, GUN_COLORS.olive, [0.15, 0.2, 0]));
    gun.add(gunPart({ tube: [0.2, 1.1] }, GUN_COLORS.metal, [0.95, 0.28, 0]));
    gun.add(gunPart({ tube: [0.24, 0.12] }, GUN_COLORS.dark, [1.5, 0.28, 0]));
    gun.add(gunPart({ box: [0.24, 0.55, 0.2] }, GUN_COLORS.dark, [-0.05, -0.25, 0], 0.25));
    gun.add(gunPart({ box: [0.2, 0.4, 0.18] }, GUN_COLORS.dark, [0.7, -0.08, 0]));
    gun.add(gunPart({ box: [0.9, 0.1, 0.1] }, GUN_COLORS.metal, [-0.6, 0.3, 0]));
    gun.add(gunPart({ box: [0.12, 0.45, 0.22] }, GUN_COLORS.dark, [-1.05, 0.15, 0]));

    return gun;
  },
  flamethrower: () => {
    const gun = new Group();

    // A red fuel tank slung under a long nozzle, a pistol grip, and a pilot light at the tip.
    gun.add(gunPart({ tube: [0.24, 1.1] }, GUN_COLORS.red, [0.05, -0.22, 0]));
    gun.add(gunPart({ tube: [0.25, 0.08] }, GUN_COLORS.dark, [-0.52, -0.22, 0]));
    gun.add(gunPart({ tube: [0.25, 0.08] }, GUN_COLORS.dark, [0.62, -0.22, 0]));
    gun.add(gunPart({ tube: [0.09, 1.9] }, GUN_COLORS.metal, [0.75, 0.18, 0]));
    gun.add(gunPart({ tube: [0.14, 0.3] }, GUN_COLORS.dark, [1.6, 0.18, 0]));
    gun.add(gunPart({ box: [0.22, 0.5, 0.18] }, GUN_COLORS.dark, [-0.25, -0.05, 0], 0.25));
    gun.add(gunPart({ box: [0.7, 0.14, 0.16] }, GUN_COLORS.metal, [-0.5, 0.18, 0]));
    gun.add(gunPart({ box: [0.1, 0.1, 0.1] }, GUN_COLORS.brass, [1.62, 0.36, 0]));
    gun.add(gunPart({ box: [0.08, 0.08, 0.08] }, GUN_COLORS.flame, [1.82, 0.18, 0]));

    return gun;
  },
};

/**
 * How far off the ray that finds a gun's surface starts: well past any gun.
 */
const FAR = 20;

/**
 * Fits parts to a gun, each on the gun's surface where it's fixed on.
 *
 * @param gun The gun, its barrel along x, its top along y and its grip at its origin
 * @param parts The parts
 * @param load Loads a model
 * @returns When they're on
 */
async function fitParts(gun: Object3D, parts: readonly TFittedPart[], load: (url: string) => Promise<Object3D>): Promise<void> {
  const caster = new Raycaster();
  const fitted: Group[] = [];

  gun.updateMatrixWorld(true);

  const tip = muzzleOf(gun);
  const surface = (from: Vector3, way: Vector3): Vector3 => {
    caster.set(from, way);

    const hit = caster.intersectObject(gun, true)[0];

    invariant(hit, `Nothing of the gun is at ${from.x.toFixed(2)}, ${from.y.toFixed(2)} to fit a part to`);

    return hit.point;
  };

  for (const { part, side, at = 0, up = 0, off = 0, turn = 0, flip = false, size = 1 } of parts) {
    const holder = new Group();

    holder.add(await load(`${GUN_PARTS_FOLDER}/${part}.glb`));
    holder.scale.setScalar(size);
    holder.rotation.set(flip ? Math.PI : 0, 0, MathUtils.degToRad(turn));

    switch (side) {
      case "top":
        holder.position.copy(surface(new Vector3(at, FAR, 0), new Vector3(0, -1, 0)));
        holder.position.y += off;
        break;

      case "bottom":
        holder.position.copy(surface(new Vector3(at, -FAR, 0), new Vector3(0, 1, 0)));
        holder.position.y -= off;
        break;

      case "muzzle":
        holder.position.copy(tip);
        holder.position.x += off;
        break;

      case "rear":
        holder.position.copy(surface(new Vector3(-FAR, up, 0), new Vector3(1, 0, 0)));
        holder.position.x -= off;
        break;
    }

    fitted.push(holder);
  }

  // Only once each has found its spot, so none is fixed to another.
  gun.add(...fitted);
}

/**
 * Finds the middle of a gun's muzzle: the farthest it reaches along x, at the height it does.
 *
 * @param gun The gun
 * @returns The point
 */
function muzzleOf(gun: Object3D): Vector3 {
  const points: Vector3[] = [];

  gun.traverse((object) => {
    if (object instanceof Mesh) {
      const { position } = object.geometry.attributes;

      for (let index = 0; index < position.count; index++) {
        points.push(new Vector3().fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld));
      }
    }
  });

  const far = Math.max(...points.map(point => point.x));
  const heights = points.filter(point => point.x > far - 0.02).map(point => point.y);

  return new Vector3(far, (Math.min(...heights) + Math.max(...heights)) / 2, 0);
}

/**
 * Loads or builds a weapon from outside the kit: a gun pack model with any materials repainted,
 * or one built in the kit's style. Either way its barrel runs along x, its top along y, and its
 * grip sits at its origin.
 *
 * @param art The weapon's art
 * @param load Loads a model
 * @returns The weapon
 */
export async function heldModel(art: THeldArt, load: (url: string) => Promise<Object3D>): Promise<Object3D> {
  const built = BUILT_GUNS[art.model];

  if (built) {
    return built();
  }

  const model = await load(art.model);

  if (art.parts) {
    // The gun's own length, before anything sticks out of either end.
    model.userData.span = new Box3().setFromObject(model).getSize(new Vector3()).x;
    await fitParts(model, art.parts, load);
  }

  // Each load makes its own materials, so they're repainted where they are.
  model.traverse((part) => {
    if (!(part instanceof Mesh)) {
      return;
    }

    for (const material of [part.material].flat() as (Material & { color?: Color })[]) {
      const color = art.paint?.[material.name];

      if (color && material.color) {
        material.color.set(color);
      }

      material.color?.multiplyScalar(art.bright ?? 1);
    }
  });

  return model;
}

/**
 * The upgrade bench: a workbench with a vise, a toolbox and a pegboard of tools behind it, and a
 * pistol lying on it waiting for work.
 *
 * @returns The builder
 */
export function benchPiece(): TPieceBuilder {
  return async (load) => {
    const group = new Group();

    group.add(box([2, 0.1, 0.85], COLORS.wood, [0, 0.78, 0]));
    group.add(box([1.85, 0.06, 0.65], COLORS.woodDark, [0, 0.25, 0]));

    for (const [x, z] of [[-0.9, -0.36], [0.9, -0.36], [-0.9, 0.36], [0.9, 0.36]] as const) {
      group.add(box([0.1, 0.78, 0.1], COLORS.leg, [x, 0.39, z]));
    }

    // The pegboard behind, with a few tools hung on it.
    group.add(box([2, 0.95, 0.06], COLORS.board, [0, 1.3, -0.42]));
    group.add(box([0.08, 0.5, 0.04], COLORS.steel, [-0.6, 1.35, -0.37], 0.3));
    group.add(box([0.4, 0.08, 0.04], COLORS.steel, [-0.2, 1.5, -0.37]));
    group.add(box([0.08, 0.42, 0.04], COLORS.woodDark, [0.25, 1.3, -0.37], -0.2));
    group.add(box([0.3, 0.3, 0.04], COLORS.steel, [0.65, 1.32, -0.37]));

    // A vise on the left, a toolbox on the right.
    group.add(box([0.3, 0.12, 0.26], COLORS.steel, [-0.68, 0.89, 0.15]));
    group.add(box([0.08, 0.16, 0.26], COLORS.steel, [-0.78, 1.0, 0.15]));
    group.add(box([0.08, 0.16, 0.26], COLORS.steel, [-0.58, 1.0, 0.15]));
    group.add(box([0.48, 0.24, 0.28], COLORS.toolbox, [0.62, 0.95, 0.08]));
    group.add(box([0.3, 0.04, 0.04], COLORS.leg, [0.62, 1.1, 0.08]));

    const pistol = await weapon(load, "Pistol", 0.5);

    // Lying flat on the bench.
    pistol.rotation.x = -Math.PI / 2;
    pistol.position.set(0.05, 0.87, 0.12);
    group.add(pistol);

    return group;
  };
}

/**
 * Builds a park's fountain, long dry but for a stagnant pool: an eight-sided stone basin, and a
 * pedestal holding a bowl.
 *
 * @returns The builder
 */
export function fountainPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(drum(2, 0.6, 8, COLORS.stone, [0, 0.3, 0]));
    group.add(drum(1.7, 0.04, 8, COLORS.pool, [0, 0.61, 0]));
    group.add(drum(0.34, 1.2, 6, COLORS.stoneDark, [0, 1.2, 0], 0.26));
    group.add(drum(0.85, 0.24, 8, COLORS.stone, [0, 1.85, 0], 0.95));
    group.add(drum(0.72, 0.04, 8, COLORS.pool, [0, 1.98, 0]));
    group.add(drum(0.1, 0.3, 6, COLORS.stoneDark, [0, 2.12, 0]));

    return group;
  };
}

/**
 * Builds a park bench: wooden slats on cast-iron ends, facing the viewer.
 *
 * @returns The builder
 */
export function parkBenchPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    for (const z of [-0.16, 0, 0.16]) {
      group.add(box([1.9, 0.06, 0.13], COLORS.wood, [0, 0.46, z]));
    }

    for (const y of [0.72, 0.9]) {
      group.add(box([1.9, 0.12, 0.05], COLORS.woodDark, [0, y, -0.3]));
    }

    for (const x of [-0.82, 0.82]) {
      group.add(box([0.07, 0.43, 0.46], COLORS.iron, [x, 0.22, 0]));
      group.add(box([0.07, 0.62, 0.06], COLORS.iron, [x, 0.76, -0.28]));
      group.add(box([0.07, 0.06, 0.42], COLORS.iron, [x, 0.64, 0.02]));
    }

    return group;
  };
}

/**
 * Builds a stretch of low concrete wall, capped, closing off the ground round a block of
 * buildings: two map tiles long, waist high.
 *
 * @returns The builder
 */
export function lowWallPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const length = tile() * 2;

    group.add(box([length, 0.8, 0.28], COLORS.concrete, [0, 0.4, 0]));
    group.add(box([length + 0.04, 0.1, 0.36], COLORS.concreteDark, [0, 0.85, 0]));

    return group;
  };
}

/**
 * Builds a hedge from bushes grown into each other, side by side along a line, every other one
 * turned so they don't repeat.
 *
 * @param bushes The bushes' models, left to right
 * @param spacing How far apart their middles stand, in model units
 * @returns The builder
 */
export function hedgePiece(bushes: readonly string[], spacing: number): TPieceBuilder {
  return async (load) => {
    const group = new Group();

    for (const [index, url] of bushes.entries()) {
      const bush = await load(url);
      const holder = new Group();
      const bounds = new Box3().setFromObject(bush);
      const middle = bounds.getCenter(new Vector3());

      bush.position.set(-middle.x, -bounds.min.y, -middle.z);
      holder.add(bush);
      holder.rotation.y = index % 2 === 1 ? Math.PI / 2 : 0;
      holder.position.x = (index - (bushes.length - 1) / 2) * spacing;
      group.add(holder);
    }

    return group;
  };
}

/**
 * The colors of clipped hedges, near the kit's bushes, and of what lies at the docks: hulls, decks,
 * cabins, the crane and the buoys.
 */
const HEDGE_COLORS = ["#445c37", "#4f6a40", "#394e2e"] as const;
const DOCK_COLORS = {
  hull: "#7c3a2e",
  hullDark: "#3a4148",
  trim: "#d6cdbf",
  deck: "#9a7850",
  cabin: "#cfc6b8",
  glass: "#3c4f58",
  crane: "#b98a2e",
  craneDark: "#8a6520",
  buoy: "#b23a2c",
  paint: "#cbc3bd",
} as const;

/**
 * Rolls a number for a point of a model, the same every time it's built.
 *
 * @param x Across
 * @param y Up
 * @param z Toward the camera
 * @returns The number, from 0 to 1
 */
export function rolledAt(x: number, y: number, z: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;

  return value - Math.floor(value);
}

/**
 * Builds a clipped hedge: a leafy block, its faces knocked about and each a shade of its own, so it
 * reads as leaves cut square.
 *
 * @param width How wide it is, in tiles
 * @param depth How deep it is, in tiles
 * @param height How tall it is, in model units
 * @returns The builder
 */
export function clippedHedgePiece(width: number, depth: number, height: number): TPieceBuilder {
  return async () => {
    const size = [width * tile(), height, depth * tile()] as const;
    const parts = size.map(length => Math.max(2, Math.round(length / 0.3))) as [number, number, number];
    const geometry = new BoxGeometry(...size, ...parts);
    const points = geometry.getAttribute("position");
    const shift = 0.085;

    // Corners shared by several faces move together, since each is rolled by where it is; the ends
    // stay put, so one length of hedge runs on into the next.
    for (let index = 0; index < points.count; index++) {
      const [x, y, z] = [points.getX(index), points.getY(index), points.getZ(index)];
      const end = Math.abs(Math.abs(x) - size[0] / 2) < 0.001;

      points.setXYZ(index, x + (end ? 0 : (rolledAt(x, y, z) - 0.5) * shift * 2), y + (rolledAt(y, z, x) - 0.5) * shift * 2, z + (rolledAt(z, x, y) - 0.5) * shift * 2);
    }

    const faces = geometry.toNonIndexed();
    const colors: number[] = [];

    for (let corner = 0; corner < faces.getAttribute("position").count; corner += 3) {
      const at = faces.getAttribute("position");
      const color = new Color(HEDGE_COLORS[Math.floor(rolledAt(at.getX(corner), at.getY(corner + 1), at.getZ(corner + 2)) * HEDGE_COLORS.length)] ?? HEDGE_COLORS[0]);

      colors.push(...color.toArray(), ...color.toArray(), ...color.toArray());
    }

    faces.setAttribute("color", new Float32BufferAttribute(colors, 3));
    faces.computeVertexNormals();

    const hedge = new Mesh(faces, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    const group = new Group();

    hedge.position.y = height / 2;
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    group.add(hedge);

    return group;
  };
}

/**
 * A boat's hull lying across the screen, its bow to the right, narrower at the keel.
 *
 * @param length How long it is
 * @param beam How wide it is
 * @param height How high its side stands
 * @param color Its color
 * @returns The hull
 */
function hull(length: number, beam: number, height: number, color: string): Mesh {
  const outline = new Shape();
  const half = length / 2;
  const side = beam / 2;

  outline.moveTo(-half, -side * 0.8);
  outline.lineTo(half * 0.45, -side);
  outline.lineTo(half * 0.85, -side * 0.45);
  outline.lineTo(half, 0);
  outline.lineTo(half * 0.85, side * 0.45);
  outline.lineTo(half * 0.45, side);
  outline.lineTo(-half, side * 0.8);
  outline.closePath();

  const geometry = new ExtrudeGeometry(outline, { depth: height, bevelEnabled: false });
  const points = geometry.getAttribute("position");

  for (let index = 0; index < points.count; index++) {
    const keel = points.getZ(index) < height / 2 ? 0.86 : 1;

    points.setXYZ(index, points.getX(index) * keel, points.getY(index) * keel, points.getZ(index));
  }

  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();

  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }));

  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

/**
 * Builds a rowing boat: an open hull with its thwarts and a pair of oars laid in it.
 *
 * @returns The builder
 */
export function rowboatPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const inside = hull(3.1, 1.15, 0.05, DOCK_COLORS.deck);

    group.add(hull(3.5, 1.5, 0.55, DOCK_COLORS.hullDark));
    inside.position.set(-0.05, 0.53, 0);
    group.add(inside);

    for (const x of [-1.05, -0.1, 0.8]) {
      group.add(box([0.28, 0.08, 1.2], COLORS.plankLight, [x, 0.64, 0]));
    }

    for (const side of [-1, 1]) {
      group.add(box([2.3, 0.06, 0.08], COLORS.plank, [0, 0.72, side * 0.3], side * 0.02));
    }

    return group;
  };
}

/**
 * Builds a fishing boat: a hull with a planked deck, a cabin with dark windows, a mast with its boom,
 * and crates aft.
 *
 * @returns The builder
 */
export function trawlerPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const trim = hull(7.3, 2.6, 0.14, DOCK_COLORS.trim);
    const deck = hull(6.8, 2.25, 0.06, DOCK_COLORS.deck);

    group.add(hull(7.2, 2.5, 1, DOCK_COLORS.hull));
    trim.position.y = 0.98;
    group.add(trim);
    deck.position.set(-0.05, 1.09, 0);
    group.add(deck);

    // The cabin, forward of the middle, under a flat roof.
    group.add(box([1.7, 1.25, 1.5], DOCK_COLORS.cabin, [0.7, 1.75, 0]));
    group.add(box([1.95, 0.12, 1.75], DOCK_COLORS.hull, [0.7, 2.43, 0]));

    for (const x of [0.2, 0.7, 1.2]) {
      group.add(box([0.36, 0.42, 0.04], DOCK_COLORS.glass, [x, 1.95, 0.76]));
    }

    // The mast and its boom, aft of the cabin.
    group.add(drum(0.07, 2.6, 6, COLORS.woodDark, [-0.65, 2.4, 0]));
    group.add(box([2, 0.09, 0.09], COLORS.woodDark, [-1.5, 2.6, 0], -0.5));
    group.add(box([0.7, 0.45, 0.6], COLORS.plank, [-1.7, 1.37, 0.35]));
    group.add(box([0.6, 0.4, 0.55], COLORS.plankLight, [-2.4, 1.35, -0.3]));
    group.add(drum(0.26, 0.5, 8, COLORS.steel, [-2.5, 1.4, 0.45]));

    return group;
  };
}

/**
 * Cuts away everything of a model below the ground, such as the part of a sinking boat the water
 * covers.
 *
 * @param holder The model, as it stands
 * @returns What's left of it
 */
function cutAtWater(holder: Group): Group {
  const left = new Group();

  holder.updateMatrixWorld(true);
  holder.traverse((part) => {
    if (!(part instanceof Mesh)) {
      return;
    }

    const whole = (part.geometry as BufferGeometry).clone().applyMatrix4(part.matrixWorld);
    const faces = whole.index ? whole.toNonIndexed() : whole;
    const points = faces.getAttribute("position");
    const kept: number[] = [];

    for (let corner = 0; corner < points.count; corner += 3) {
      const face = [0, 1, 2].map(at => new Vector3().fromBufferAttribute(points, corner + at));
      // The face's outline above the water: its corners that are, and where its edges come up.
      const above = face.flatMap((point, at) => {
        const next = face[(at + 1) % 3]!;
        const crosses = (point.y > 0) !== (next.y > 0);

        return [...(point.y > 0 ? [point] : []), ...(crosses ? [point.clone().lerp(next, point.y / (point.y - next.y))] : [])];
      });

      for (let at = 1; at + 1 < above.length; at++) {
        kept.push(...[above[0]!, above[at]!, above[at + 1]!].flatMap(point => point.toArray()));
      }
    }

    if (kept.length > 0) {
      const geometry = new BufferGeometry();

      geometry.setAttribute("position", new Float32BufferAttribute(kept, 3));
      geometry.computeVertexNormals();

      const mesh = new Mesh(geometry, part.material as Material);

      mesh.castShadow = true;
      mesh.receiveShadow = true;
      left.add(mesh);
    }
  });

  return left;
}

/**
 * Builds a boat going down: heeled over with one end already under, all below the water cut away.
 *
 * @param boat Builds the boat afloat
 * @param heel How far it leans toward the camera, in radians
 * @param dive How far its bow has gone down, in radians
 * @param sunk How deep it has settled, in model units
 * @returns The builder
 */
export function sinkingPiece(boat: TPieceBuilder, heel: number, dive: number, sunk: number): TPieceBuilder {
  return async (load) => {
    const holder = new Group();

    holder.add(await boat(load));
    holder.rotation.set(heel, 0, -dive);
    holder.position.y = -sunk;

    return cutAtWater(holder);
  };
}

/**
 * Builds a jetty: planks on posts, running out toward the camera.
 *
 * @param length How far out it runs, in tiles
 * @returns The builder
 */
export function jettyPiece(length: number): TPieceBuilder {
  return async () => {
    const group = new Group();
    const deep = length * tile();
    const planks = Math.round(deep / 0.36);
    const wide = tile() * 1.7;

    for (let plank = 0; plank < planks; plank++) {
      const z = -deep / 2 + (plank + 0.5) * (deep / planks);

      group.add(box([wide + (rolledAt(plank, 1, 2) - 0.5) * 0.12, 0.1, deep / planks - 0.04], plank % 3 === 0 ? COLORS.plankLight : COLORS.plank, [0, 0.62, z]));
    }

    for (const x of [-1, 1]) {
      for (let post = 0; post <= length / 2; post++) {
        group.add(drum(0.11, 1.05, 6, COLORS.woodDark, [x * (wide / 2 - 0.02), 0.5, -deep / 2 + 0.2 + post * ((deep - 0.4) / Math.floor(length / 2))]));
      }
    }

    return group;
  };
}

/**
 * Builds a quayside crane: a striped portal on four legs, a cab, and a boom raised over the water,
 * its hook hanging.
 *
 * @returns The builder
 */
export function cranePiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const { crane, craneDark } = DOCK_COLORS;

    for (const [x, z] of [[-1.5, -0.9], [1.5, -0.9], [-1.5, 0.9], [1.5, 0.9]] as const) {
      group.add(box([0.34, 3.6, 0.34], crane, [x, 1.8, z]));
      group.add(box([0.6, 0.3, 0.6], COLORS.concreteDark, [x, 0.15, z]));
    }

    for (const z of [-0.9, 0.9]) {
      group.add(box([3.6, 0.4, 0.4], hazard(), [0, 3.5, z]));
      group.add(box([3.3, 0.14, 0.14], craneDark, [0, 1.8, z], 0.5));
      group.add(box([3.3, 0.14, 0.14], craneDark, [0, 1.8, z], -0.5));
    }

    group.add(box([3.4, 0.24, 2.2], craneDark, [0, 3.78, 0]));
    group.add(box([1.5, 1.3, 1.5], crane, [0.5, 4.55, 0]));
    group.add(box([1.1, 0.5, 0.05], DOCK_COLORS.glass, [0.5, 4.7, 0.77]));
    group.add(box([1.2, 0.8, 1.3], COLORS.concreteDark, [1.75, 4.3, 0]));

    // The boom, up and out to the left, its stay, and the hook on its line.
    group.add(box([5, 0.32, 0.32], crane, [-2.2, 5.9, 0], -0.55));
    group.add(box([3.6, 0.06, 0.06], COLORS.iron, [-1.4, 6.4, 0], -0.36));
    group.add(box([0.05, 3.4, 0.05], COLORS.iron, [-4.2, 5.4, 0]));
    group.add(box([0.35, 0.4, 0.2], COLORS.iron, [-4.2, 3.6, 0]));

    return group;
  };
}

/**
 * Builds a buoy: a red float with a pale band, topped by a lamp.
 *
 * @returns The builder
 */
export function buoyPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(drum(0.42, 0.4, 8, DOCK_COLORS.buoy, [0, 0.2, 0]));
    group.add(drum(0.34, 0.18, 8, DOCK_COLORS.trim, [0, 0.48, 0], 0.27));
    group.add(drum(0.26, 0.55, 8, DOCK_COLORS.buoy, [0, 0.84, 0], 0.1));
    group.add(drum(0.09, 0.16, 6, COLORS.lamp, [0, 1.2, 0]));

    return group;
  };
}

/**
 * Builds a mooring post: a stout iron bollard with a flared head and a coil of rope at its foot.
 *
 * @returns The builder
 */
export function bollardPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(drum(0.34, 0.12, 8, COLORS.plankLight, [0, 0.06, 0]));
    group.add(drum(0.2, 0.6, 8, COLORS.iron, [0, 0.34, 0], 0.16));
    group.add(drum(0.2, 0.14, 8, COLORS.iron, [0, 0.68, 0], 0.27));

    return group;
  };
}

/**
 * Builds a painted line between two parking bays, running toward the camera.
 *
 * @returns The builder
 */
export function bayLinePiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(box([0.11, 0.01, tile() * 2.6], DOCK_COLORS.paint, [0, 0.005, 0]));

    return group;
  };
}

/**
 * A repair station's own colors, besides the rest.
 */
const GARAGE_COLORS = {
  pump: "#a5392d",
  pumpDark: "#7c2a22",
  chest: "#3f6470",
  chestDark: "#2f4b55",
  rubber: "#2b2a29",
  sign: "#d8a93a",
  ink: "#231d16",
  paint: "#c8a044",
} as const;

/**
 * Traces a wrench standing up, its jaw at the top, around its middle.
 *
 * @param size How tall it is
 * @returns Its outline
 */
function wrenchShape(size: number): Shape {
  const outline: readonly (readonly [number, number])[] = [
    [-0.09, -0.36],
    [-0.09, 0.14],
    [-0.24, 0.27],
    [-0.24, 0.5],
    [-0.09, 0.4],
    [-0.09, 0.28],
    [0.09, 0.28],
    [0.09, 0.4],
    [0.24, 0.5],
    [0.24, 0.27],
    [0.09, 0.14],
    [0.09, -0.36],
    [0.16, -0.44],
    [0.09, -0.52],
    [-0.09, -0.52],
    [-0.16, -0.44],
  ];
  const shape = new Shape();

  outline.forEach(([x, y], index) => (index === 0 ? shape.moveTo(x * size, y * size) : shape.lineTo(x * size, y * size)));
  shape.closePath();

  return shape;
}

/**
 * Cuts a wrench out of a flat sheet, lying in the plane facing the viewer.
 *
 * @param size How tall it is
 * @param thick How thick the sheet is
 * @param color Its color
 * @returns The wrench
 */
function wrench(size: number, thick: number, color: string): Mesh {
  const mesh = new Mesh(new ExtrudeGeometry(wrenchShape(size), { depth: thick, bevelEnabled: false }), new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }));

  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

/**
 * Builds a repair station: a gas pump with its hose, a chest of drawers full of tools, a stack of spare tires, and a
 * sign with a wrench over them, to be seen from down the street.
 *
 * @returns The builder
 */
export function garagePiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const { pump, pumpDark, chest, chestDark, rubber, sign, ink } = GARAGE_COLORS;

    group.add(box([2.5, 0.08, 0.78], COLORS.concreteDark, [0, 0.04, 0]));

    // The pump: its dials behind glass, and the hose from its side back up to the nozzle.
    group.add(box([0.62, 1.2, 0.46], pump, [-0.82, 0.68, -0.04]));
    group.add(box([0.68, 0.1, 0.52], pumpDark, [-0.82, 1.32, -0.04]));
    group.add(box([0.62, 0.16, 0.47], COLORS.nail, [-0.82, 0.52, -0.035]));
    group.add(box([0.42, 0.3, 0.02], COLORS.frame, [-0.82, 1.02, 0.2]));
    group.add(box([0.36, 0.09, 0.02], COLORS.nail, [-0.82, 1.08, 0.21]));
    group.add(box([0.36, 0.09, 0.02], COLORS.nail, [-0.82, 0.95, 0.21]));

    const hose = new CatmullRomCurve3([[-0.5, 0.42, 0.02], [-0.36, 0.3, 0.1], [-0.3, 0.55, 0.14], [-0.4, 0.86, 0.12]].map(([x = 0, y = 0, z = 0]) => new Vector3(x, y, z)));
    const line = new Mesh(new TubeGeometry(hose, 16, 0.035, 5), new MeshStandardMaterial({ color: rubber, roughness: 0.9 }));

    line.castShadow = true;
    group.add(line);
    group.add(box([0.08, 0.2, 0.09], COLORS.steel, [-0.44, 0.92, 0.1], 0.35));

    // The chest, drawer over drawer, with a tray of tools left open on top of it.
    group.add(box([0.92, 0.94, 0.5], chest, [0.12, 0.55, -0.06]));
    group.add(box([0.98, 0.06, 0.54], chestDark, [0.12, 1.04, -0.06]));

    for (const [high, y] of [[0.2, 0.24], [0.2, 0.48], [0.14, 0.69], [0.14, 0.87]] as const) {
      group.add(box([0.82, high, 0.02], chestDark, [0.12, y, 0.2]));
      group.add(box([0.36, 0.035, 0.04], COLORS.steel, [0.12, y + high * 0.2, 0.22]));
    }

    group.add(box([0.34, 0.12, 0.24], COLORS.toolbox, [-0.12, 1.13, -0.08]));
    group.add(box([0.2, 0.03, 0.04], COLORS.leg, [-0.12, 1.21, -0.08]));

    const spanner = wrench(0.36, 0.03, COLORS.steel);

    spanner.rotation.set(-Math.PI / 2, 0, -0.9);
    spanner.position.set(0.32, 1.075, -0.02);
    group.add(spanner);

    // Spare tires, a little out of line.
    for (const [x, y, z] of [[0.94, 0.17, 0.02], [0.97, 0.35, 0.05], [0.92, 0.53, 0]] as const) {
      group.add(drum(0.29, 0.17, 12, rubber, [x, y, z]));
      group.add(drum(0.13, 0.18, 8, COLORS.steel, [x, y, z]));
    }

    // The sign, on a post behind.
    group.add(box([0.09, 2.3, 0.09], COLORS.post, [0.12, 1.15, -0.34]));
    group.add(box([0.94, 0.72, 0.07], ink, [0.12, 2.02, -0.3]));
    group.add(box([0.84, 0.62, 0.02], sign, [0.12, 2.02, -0.255]));

    const mark = wrench(0.62, 0.02, ink);

    mark.rotation.z = -Math.PI / 4;
    mark.position.set(0.12, 2.03, -0.24);
    group.add(mark);

    return group;
  };
}

/**
 * Builds the bay painted on the street before a repair station: a worn yellow outline as long as a car, with hatched
 * ends and a wrench in the middle.
 *
 * @returns The builder
 */
export function garageBayPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const { paint } = GARAGE_COLORS;
    const [long, deep, wide] = [tile() * 4.7, tile() * 1.94, 0.13];
    const [right, near] = [(long - wide) / 2, (deep - wide) / 2];
    const line = (length: number, x: number, z: number, along = true): void => {
      group.add(box(along ? [length, 0.01, wide] : [wide, 0.01, length], paint, [x, 0.005, z]));
    };

    // Its paint has worn off here and there.
    for (const [from, to] of [[0, 0.31], [0.34, 0.62], [0.63, 1]] as const) {
      line(long * (to - from), long * ((from + to) / 2 - 0.5), -near);
    }

    for (const [from, to] of [[0, 0.18], [0.2, 0.55], [0.6, 0.83], [0.84, 1]] as const) {
      line(long * (to - from), long * ((from + to) / 2 - 0.5), near);
    }

    for (const side of [-1, 1]) {
      line(deep - wide * 2, side * right, 0, false);

      // Hatching across the end.
      for (const step of [0, 1, 2, 3]) {
        const stripe = box([wide * 0.8, 0.01, 0.5], paint, [side * (right - 0.3), 0.005, (step - 1.5) * 0.56]);

        stripe.rotation.y = -Math.PI / 4;
        group.add(stripe);
      }
    }

    const mark = wrench(1.3, 0.01, paint);

    mark.rotation.set(-Math.PI / 2, 0, -Math.PI / 4);
    group.add(mark);

    return group;
  };
}

/**
 * Paints a high-voltage warning: a yellow triangle with a black bolt, on the cabinet's gray.
 *
 * @returns The texture
 */
function voltage(): CanvasTexture {
  return paintedTexture(64, 64, (context) => {
    context.fillStyle = COLORS.cabinetDoor;
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = "#1a1a1a";
    context.beginPath();
    context.moveTo(32, 4);
    context.lineTo(61, 58);
    context.lineTo(3, 58);
    context.fill();
    context.fillStyle = "#f2c230";
    context.beginPath();
    context.moveTo(32, 12);
    context.lineTo(54, 53);
    context.lineTo(10, 53);
    context.fill();
    context.fillStyle = "#1a1a1a";
    context.beginPath();
    context.moveTo(35, 22);
    context.lineTo(24, 40);
    context.lineTo(31, 40);
    context.lineTo(28, 50);
    context.lineTo(40, 33);
    context.lineTo(33, 33);
    context.fill();
  });
}

/**
 * A trap's terminal: a steel utility cabinet on a concrete pad, with a high-voltage sign, a handle,
 * a lever on its side and a conduit running into the ground. Its lamp is drawn by the game, lit
 * by the trap's state.
 *
 * @returns The builder
 */
export function terminalPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(box([1.1, 0.08, 0.72], COLORS.concrete, [0, 0.04, 0]));
    group.add(box([0.86, 1.2, 0.48], COLORS.cabinet, [0, 0.68, -0.06]));
    group.add(box([0.94, 0.07, 0.56], COLORS.cabinetDark, [0, 1.31, -0.06]));
    group.add(box([0.74, 1.02, 0.02], COLORS.cabinetDoor, [0, 0.68, 0.19]));
    group.add(box([0.34, 0.31, 0.01], voltage(), [-0.06, 0.92, 0.205]));
    group.add(box([0.04, 0.2, 0.04], COLORS.steel, [0.27, 0.62, 0.21]));
    // The lever on its right side, pulled down, with a red knob.
    group.add(box([0.05, 0.34, 0.05], COLORS.leg, [0.47, 0.74, 0.02], 0.5));
    group.add(box([0.1, 0.1, 0.1], COLORS.toolbox, [0.55, 0.88, 0.02]));
    // A conduit down into the pad, where the cables leave.
    group.add(box([0.12, 0.4, 0.12], COLORS.leg, [-0.32, 0.2, 0.24]));

    return group;
  };
}

/**
 * The emblems power-up tokens carry.
 */
export type TEmblem = "double" | "skull" | "ammo" | "nuke";

/**
 * Paints a round face: a colored disc with a dark rim and an emblem.
 *
 * @param color The face's color
 * @param emblem What's on it, or `null` for a coin's star
 * @returns The texture
 */
function face(color: string, emblem: TEmblem | null): CanvasTexture {
  return paintedTexture(128, 128, (context) => {
    const ink = "#1a1410";

    context.fillStyle = color;
    context.fillRect(0, 0, 128, 128);
    context.strokeStyle = "rgba(0,0,0,0.35)";
    context.lineWidth = 8;
    context.beginPath();
    context.arc(64, 64, 54, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = ink;
    context.strokeStyle = ink;
    context.lineCap = "round";
    context.lineJoin = "round";
    // A cylinder's cap maps the painting a quarter turn clockwise once the disc stands on its
    // edge, so the emblem is painted a quarter turn the other way to read upright.
    context.translate(64, 64);
    context.rotate(-Math.PI / 2);
    context.translate(-64, -64);

    switch (emblem) {
      case "double":
        context.font = "900 58px system-ui, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("×2", 64, 68);
        break;

      case "skull":
        context.beginPath();
        context.arc(64, 54, 30, 0, Math.PI * 2);
        context.fill();
        context.fillRect(46, 66, 36, 26);
        context.fillStyle = color;

        for (const x of [51, 77]) {
          context.beginPath();
          context.arc(x, 54, 9, 0, Math.PI * 2);
          context.fill();
        }

        for (const x of [53, 62, 71]) {
          context.fillRect(x, 82, 4, 10);
        }
        break;

      case "ammo":
        for (const x of [40, 64, 88]) {
          context.beginPath();
          context.moveTo(x - 8, 96);
          context.lineTo(x - 8, 54);
          context.quadraticCurveTo(x, 30, x + 8, 54);
          context.lineTo(x + 8, 96);
          context.closePath();
          context.fill();
        }
        break;

      case "nuke":
        context.beginPath();
        context.arc(64, 64, 9, 0, Math.PI * 2);
        context.fill();

        for (let blade = 0; blade < 3; blade++) {
          const start = (blade * Math.PI * 2) / 3 - Math.PI / 2 - Math.PI / 6;

          context.beginPath();
          context.arc(64, 64, 42, start, start + Math.PI / 3);
          context.arc(64, 64, 15, start + Math.PI / 3, start, true);
          context.closePath();
          context.fill();
        }
        break;

      default: {
        // A coin's star.
        context.fillStyle = "rgba(120, 80, 0, 0.55)";
        context.beginPath();

        for (let point = 0; point < 10; point++) {
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          const reach = point % 2 === 0 ? 34 : 15;

          context.lineTo(64 + Math.cos(angle) * reach, 64 + Math.sin(angle) * reach);
        }

        context.closePath();
        context.fill();
      }
    }
  });
}

/**
 * A disc standing on its edge, turned about the vertical axis: a coin or a power-up token.
 *
 * @param radius Its radius
 * @param thickness Its thickness
 * @param rim Its edge's color
 * @param faceTexture Its faces
 * @param angle How far it has spun, in radians
 * @returns The disc, standing on the ground
 */
function disc(radius: number, thickness: number, rim: string, faceTexture: CanvasTexture, angle: number): Group {
  const group = new Group();
  const faceMaterial = new MeshStandardMaterial({ map: faceTexture, roughness: 0.45, metalness: 0.3 });
  const coin = new Mesh(new CylinderGeometry(radius, radius, thickness, 32), [new MeshStandardMaterial({ color: rim, roughness: 0.4, metalness: 0.5, flatShading: true }), faceMaterial, faceMaterial]);

  // Standing on its edge, faces toward the camera, then spun.
  coin.rotation.x = Math.PI / 2;
  coin.castShadow = true;
  group.add(coin);
  group.rotation.y = angle;
  group.position.y = radius;

  const holder = new Group();

  holder.add(group);

  return holder;
}

/**
 * A plain metal coin, spun to an angle: the game tints it by its tier, from bronze to rot.
 *
 * @param angle How far it has spun, in radians
 * @returns The builder
 */
export function coinPiece(angle: number): TPieceBuilder {
  return async () => disc(0.26, 0.07, "#9a968f", face("#f1eee8", null), angle);
}

/**
 * A power-up token: a chunky disc in its color with its emblem, spun to an angle.
 *
 * @param color Its color
 * @param emblem Its emblem
 * @param angle How far it has spun, in radians
 * @returns The builder
 */
export function tokenPiece(color: string, emblem: TEmblem, angle: number): TPieceBuilder {
  return async () => disc(0.36, 0.14, "#2a2420", face(color, emblem), angle);
}

/**
 * An ammo crate: olive green with a brass band, a few rounds standing on its lid.
 *
 * @returns The builder
 */
export function ammoPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();

    group.add(box([0.56, 0.3, 0.34], "#4b5a32", [0, 0.15, 0]));
    group.add(box([0.58, 0.05, 0.36], "#3a4626", [0, 0.31, 0]));
    group.add(box([0.57, 0.07, 0.35], "#d9a933", [0, 0.16, 0]));

    for (const x of [-0.12, 0, 0.12]) {
      const shell = new Mesh(new CylinderGeometry(0.035, 0.035, 0.14, 10), new MeshStandardMaterial({ color: "#d9a933", roughness: 0.35, metalness: 0.6, flatShading: true }));
      const tip = new Mesh(new ConeGeometry(0.035, 0.07, 10), new MeshStandardMaterial({ color: "#b8642a", roughness: 0.4, metalness: 0.5, flatShading: true }));

      shell.position.set(x, 0.41, 0);
      tip.position.set(x, 0.515, 0);
      shell.castShadow = true;
      group.add(shell, tip);
    }

    return group;
  };
}

/**
 * A first-aid case lying on the ground: white, with a red cross on its lid and its front, and a
 * dark handle, so it reads as healing at a glance.
 *
 * @returns The builder
 */
export function medkitPiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const red = "#b8322a";

    group.add(box([0.52, 0.26, 0.36], "#d8d2c4", [0, 0.13, 0]));
    group.add(box([0.54, 0.04, 0.38], "#a59f93", [0, 0.2, 0]));
    group.add(box([0.24, 0.02, 0.07], red, [0, 0.27, 0]));
    group.add(box([0.07, 0.02, 0.24], red, [0, 0.27, 0]));
    group.add(box([0.16, 0.05, 0.02], red, [0, 0.12, 0.185]));
    group.add(box([0.05, 0.16, 0.02], red, [0, 0.12, 0.185]));
    group.add(box([0.2, 0.05, 0.05], "#3a3d40", [0, 0.3, 0]));

    return group;
  };
}

/**
 * A syringe lying on the ground: a clear barrel of green serum, its plunger behind and its needle
 * ahead.
 *
 * @returns The builder
 */
export function syringePiece(): TPieceBuilder {
  return async () => {
    const group = new Group();
    const lying = (radius: number, length: number, color: string, x: number, glow = false): Mesh => {
      const mesh = new Mesh(
        new CylinderGeometry(radius, radius, length, 10).rotateZ(Math.PI / 2),
        new MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2, flatShading: true, ...(glow ? { emissive: color, emissiveIntensity: 0.6 } : {}) }),
      );

      mesh.position.set(x, 0.08, 0);
      mesh.castShadow = true;

      return mesh;
    };

    // The serum fills most of the barrel, a band of green between its clear ends.
    group.add(lying(0.075, 0.44, "#cfd8da", 0));
    group.add(lying(0.079, 0.28, "#5fe07a", 0.05, true));
    group.add(lying(0.11, 0.03, "#8d9598", -0.2));
    group.add(lying(0.03, 0.16, "#3a3d40", -0.29));
    group.add(lying(0.06, 0.03, "#3a3d40", -0.38));
    group.add(lying(0.03, 0.05, "#8d9598", 0.245));
    group.add(lying(0.008, 0.2, "#e6ecee", 0.36));

    return group;
  };
}

/**
 * The emblems perk machines show on their screens.
 */
export type TPerkEmblem = "stopwatch" | "heart" | "chevrons" | "pack" | "burst" | "drop" | "flame" | "rings" | "rise" | "streaks" | "turret" | "spikes" | "vent" | "blades" | "pulse"
  | "crosshair" | "claws" | "magnet" | "wrench" | "axe" | "clover" | "eye" | "wire" | "match" | "teeth" | "bolt" | "speaker" | "shell" | "ransom" | "paw" | "coil" | "boombox" | "mortar";

/**
 * Paints a perk machine's screen: dark glass with a soft wash of the perk's color, scan lines,
 * and its emblem.
 *
 * @param color The perk's color
 * @param emblem What's on it
 * @returns The texture
 */
function perkScreen(color: string, emblem: TPerkEmblem): CanvasTexture {
  return paintedTexture(128, 128, (context) => {
    const glass = "#0d1114";
    const wash = context.createRadialGradient(64, 64, 4, 64, 64, 74);

    wash.addColorStop(0, `${color}66`);
    wash.addColorStop(1, `${color}00`);
    context.fillStyle = glass;
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = wash;
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = 11;
    context.lineCap = "round";
    context.lineJoin = "round";

    switch (emblem) {
      case "stopwatch":
        context.fillRect(55, 18, 18, 12);
        context.beginPath();
        context.arc(64, 70, 34, 0, Math.PI * 2);
        context.moveTo(64, 70);
        context.lineTo(64, 48);
        context.moveTo(64, 70);
        context.lineTo(80, 80);
        context.stroke();
        break;

      case "heart":
        context.beginPath();
        context.moveTo(64, 104);
        context.bezierCurveTo(14, 74, 20, 24, 64, 46);
        context.bezierCurveTo(108, 24, 114, 74, 64, 104);
        context.fill();
        break;

      case "ransom": {
        // A heart paid for: a coin set in it, a star on its face.
        context.beginPath();
        context.moveTo(64, 114);
        context.bezierCurveTo(2, 78, 8, 12, 64, 40);
        context.bezierCurveTo(120, 12, 126, 78, 64, 114);
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.arc(64, 66, 27, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = color;
        context.beginPath();

        for (let point = 0; point < 10; point++) {
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          const reach = point % 2 === 0 ? 21 : 9;

          context.lineTo(64 + Math.cos(angle) * reach, 66 + Math.sin(angle) * reach);
        }

        context.closePath();
        context.fill();
        break;
      }

      case "paw":
        // A paw's print: a broad pad under four toes, the middle two higher.
        context.beginPath();
        context.moveTo(64, 58);
        context.bezierCurveTo(82, 58, 102, 82, 97, 98);
        context.bezierCurveTo(92, 113, 76, 103, 64, 103);
        context.bezierCurveTo(52, 103, 36, 113, 31, 98);
        context.bezierCurveTo(26, 82, 46, 58, 64, 58);
        context.fill();

        for (const [x, y, tilt] of [[25, 58, -0.45], [48, 33, -0.15], [80, 33, 0.15], [103, 58, 0.45]] as const) {
          context.beginPath();
          context.ellipse(x, y, 11.5, 17, tilt, 0, Math.PI * 2);
          context.fill();
        }

        break;

      case "chevrons":
        context.lineWidth = 15;
        context.beginPath();

        for (const x of [34, 66]) {
          context.moveTo(x, 34);
          context.lineTo(x + 26, 64);
          context.lineTo(x, 94);
        }

        context.stroke();
        break;

      case "pack":
        // A backpack: a strap loop over a rounded bag with a dark pocket.
        context.beginPath();
        context.arc(64, 42, 14, Math.PI, 0);
        context.stroke();
        context.beginPath();
        context.roundRect(34, 40, 60, 66, 12);
        context.fill();
        context.fillStyle = glass;
        context.fillRect(46, 72, 36, 20);
        break;

      case "burst": {
        // An impact: a jagged star.
        context.beginPath();

        for (let point = 0; point < 16; point++) {
          const angle = (point * Math.PI) / 8 - Math.PI / 2;
          const reach = point % 2 === 0 ? 50 : 22;

          context.lineTo(64 + Math.cos(angle) * reach, 64 + Math.sin(angle) * reach);
        }

        context.closePath();
        context.fill();
        break;
      }

      case "drop":
        // A drop of blood: a point on top, round at the bottom.
        context.beginPath();
        context.moveTo(64, 16);
        context.bezierCurveTo(78, 44, 100, 62, 100, 82);
        context.arc(64, 82, 36, 0, Math.PI);
        context.bezierCurveTo(28, 62, 50, 44, 64, 16);
        context.fill();
        break;

      case "flame":
        // A flame with a dark tongue at its heart.
        context.beginPath();
        context.moveTo(64, 14);
        context.bezierCurveTo(80, 40, 104, 56, 96, 86);
        context.bezierCurveTo(90, 106, 74, 112, 64, 112);
        context.bezierCurveTo(54, 112, 38, 106, 32, 86);
        context.bezierCurveTo(26, 64, 44, 56, 46, 40);
        context.bezierCurveTo(54, 52, 56, 60, 58, 66);
        context.bezierCurveTo(62, 48, 58, 30, 64, 14);
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.moveTo(64, 62);
        context.bezierCurveTo(74, 76, 80, 86, 76, 96);
        context.bezierCurveTo(72, 104, 56, 104, 52, 96);
        context.bezierCurveTo(48, 86, 58, 78, 64, 62);
        context.fill();
        break;

      case "rings":
        // A shockwave: a core and two rings racing out, the outer one fading.
        context.lineWidth = 9;
        context.beginPath();
        context.arc(64, 64, 12, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(64, 64, 30, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 0.55;
        context.beginPath();
        context.arc(64, 64, 48, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
        break;

      case "rise":
        // Back on your feet: an arrow rising off the ground.
        context.lineWidth = 14;
        context.beginPath();
        context.moveTo(34, 62);
        context.lineTo(64, 32);
        context.lineTo(94, 62);
        context.moveTo(64, 36);
        context.lineTo(64, 86);
        context.stroke();
        context.fillRect(30, 96, 68, 12);
        break;

      case "pulse":
        // A heartbeat on a monitor: a flat line that leaps up, plunges and settles again.
        context.lineWidth = 10;
        context.beginPath();
        context.moveTo(14, 70);
        context.lineTo(40, 70);
        context.lineTo(52, 36);
        context.lineTo(66, 100);
        context.lineTo(80, 26);
        context.lineTo(90, 70);
        context.lineTo(114, 70);
        context.stroke();
        break;

      case "streaks":
        // Three dashes in a row: an arrowhead trailing three speed lines, the farthest faintest.
        context.lineWidth = 12;
        context.beginPath();
        context.moveTo(76, 34);
        context.lineTo(104, 64);
        context.lineTo(76, 94);
        context.stroke();

        [[42, 0.4], [64, 0.7], [86, 1]].forEach(([y = 0, alpha = 1], index) => {
          context.globalAlpha = alpha;
          context.beginPath();
          context.moveTo(20 + index * 6, y);
          context.lineTo(66, y);
          context.stroke();
        });

        context.globalAlpha = 1;
        break;

      case "turret":
        // A sentry gun on three legs.
        context.lineWidth = 9;
        context.beginPath();
        context.moveTo(64, 70);
        context.lineTo(34, 108);
        context.moveTo(64, 70);
        context.lineTo(94, 108);
        context.moveTo(64, 70);
        context.lineTo(64, 110);
        context.stroke();
        context.fillRect(36, 44, 44, 30);
        context.fillRect(76, 52, 36, 12);
        break;

      case "spikes":
        // A row of spikes on a strip.
        context.fillRect(18, 84, 92, 14);
        context.beginPath();

        for (let x = 22; x <= 92; x += 17) {
          context.moveTo(x, 86);
          context.lineTo(x + 8, 40);
          context.lineTo(x + 16, 86);
        }

        context.fill();
        break;

      case "vent":
        // Flames through a grate.
        context.beginPath();
        context.moveTo(64, 20);
        context.bezierCurveTo(84, 44, 92, 60, 82, 76);
        context.lineTo(46, 76);
        context.bezierCurveTo(36, 60, 46, 44, 64, 20);
        context.fill();
        context.fillRect(24, 82, 80, 26);
        context.fillStyle = glass;

        for (let x = 32; x <= 92; x += 15) {
          context.fillRect(x, 86, 6, 18);
        }

        break;

      case "blades": {
        // A saw blade: a toothed disc around a dark hub.
        context.beginPath();

        for (let point = 0; point < 24; point++) {
          const angle = (point * Math.PI) / 12;
          const reach = point % 2 === 0 ? 48 : 38;

          context.lineTo(64 + Math.cos(angle) * reach, 64 + Math.sin(angle) * reach);
        }

        context.closePath();
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.arc(64, 64, 12, 0, Math.PI * 2);
        context.fill();
        break;
      }

      case "crosshair":
        // A sight with its four ticks, on a dot.
        context.lineWidth = 9;
        context.beginPath();
        context.arc(64, 64, 32, 0, Math.PI * 2);

        for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
          context.moveTo(64 + x * 22, 64 + y * 22);
          context.lineTo(64 + x * 50, 64 + y * 50);
        }

        context.stroke();
        context.beginPath();
        context.arc(64, 64, 7, 0, Math.PI * 2);
        context.fill();
        break;

      case "claws":
        // Three slashes, each thick in the middle and drawn to a point.
        for (const x of [-26, 0, 26]) {
          context.beginPath();
          context.moveTo(78 + x, 18);
          context.quadraticCurveTo(72 + x, 70, 44 + x, 110);
          context.quadraticCurveTo(50 + x, 62, 78 + x, 18);
          context.lineWidth = 7;
          context.stroke();
          context.fill();
        }

        break;

      case "magnet":
        // A horseshoe magnet, its tips parted from the rest, pulling.
        context.lineWidth = 20;
        context.lineCap = "butt";
        context.beginPath();
        context.moveTo(38, 40);
        context.lineTo(38, 70);
        context.arc(64, 70, 26, Math.PI, 0, true);
        context.lineTo(90, 40);
        context.stroke();
        context.fillRect(28, 18, 20, 16);
        context.fillRect(80, 18, 20, 16);
        break;

      case "wrench":
        // A wrench on a slant: an open jaw, a handle, and a hole at its end.
        context.save();
        context.translate(64, 64);
        context.rotate(Math.PI / 4);
        context.fillRect(-9, -26, 18, 74);
        context.beginPath();
        context.arc(0, -32, 22, 0, Math.PI * 2);
        context.arc(0, 46, 14, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = glass;
        context.fillRect(-9, -58, 18, 28);
        context.beginPath();
        context.arc(0, 46, 5, 0, Math.PI * 2);
        context.fill();
        context.restore();
        break;

      case "axe":
        // Two axes crossed, their heads outward.
        for (const way of [-1, 1]) {
          context.save();
          context.translate(64, 66);
          context.scale(way, 1);
          context.rotate(Math.PI / 4.4);
          context.fillRect(-5, -44, 10, 92);
          context.beginPath();
          context.moveTo(-6, -40);
          context.lineTo(-20, -46);
          context.quadraticCurveTo(-34, -26, -20, -6);
          context.lineTo(-6, -14);
          context.fill();
          context.restore();
        }

        break;

      case "clover":
        // A four-leaf clover: a heart each way, on a stem.
        for (let leaf = 0; leaf < 4; leaf++) {
          context.save();
          context.translate(64, 58);
          context.rotate(Math.PI / 4 + (leaf * Math.PI) / 2);
          context.beginPath();
          context.moveTo(0, -3);
          context.bezierCurveTo(-34, -22, -22, -56, 0, -42);
          context.bezierCurveTo(22, -56, 34, -22, 0, -3);
          context.fill();
          context.restore();
        }

        context.lineWidth = 8;
        context.beginPath();
        context.moveTo(64, 62);
        context.quadraticCurveTo(66, 94, 84, 112);
        context.stroke();
        break;

      case "eye":
        // A watching eye: a lens around a pupil.
        context.lineWidth = 9;
        context.beginPath();
        context.moveTo(16, 64);
        context.quadraticCurveTo(64, 14, 112, 64);
        context.quadraticCurveTo(64, 114, 16, 64);
        context.closePath();
        context.stroke();
        context.beginPath();
        context.arc(64, 64, 17, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.arc(70, 58, 5, 0, Math.PI * 2);
        context.fill();
        break;

      case "wire":
        // Two strands of wire twisted together, with a barb at each crossing.
        context.lineWidth = 7;

        for (const way of [-1, 1]) {
          context.beginPath();

          for (let x = 12; x <= 116; x += 2) {
            context.lineTo(x, 64 + way * Math.sin(((x - 12) / 34.7) * Math.PI) * 13);
          }

          context.stroke();
        }

        for (const x of [46.7, 81.4]) {
          context.beginPath();
          context.moveTo(x - 13, 32);
          context.lineTo(x + 13, 96);
          context.moveTo(x + 13, 32);
          context.lineTo(x - 13, 96);
          context.stroke();
        }

        break;

      case "match":
        // A struck match: a flame on the end of a stick.
        context.lineWidth = 11;
        context.beginPath();
        context.moveTo(58, 66);
        context.lineTo(30, 112);
        context.stroke();
        context.beginPath();
        context.moveTo(74, 10);
        context.bezierCurveTo(88, 32, 102, 44, 94, 64);
        context.bezierCurveTo(88, 82, 56, 84, 50, 62);
        context.bezierCurveTo(46, 44, 70, 36, 74, 10);
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.ellipse(71, 60, 9, 13, 0.2, 0, Math.PI * 2);
        context.fill();
        break;

      case "teeth":
        // Half a saw's disc coming up through a cut, throwing sparks.
        context.beginPath();

        for (let point = 0; point <= 14; point++) {
          const angle = Math.PI + (point * Math.PI) / 14;
          const reach = point % 2 === 0 ? 40 : 52;

          context.lineTo(64 + Math.cos(angle) * reach, 86 + Math.sin(angle) * reach);
        }

        context.closePath();
        context.fill();
        context.fillRect(14, 92, 100, 11);
        context.fillStyle = glass;
        context.beginPath();
        context.arc(64, 86, 13, Math.PI, 0);
        context.fill();
        break;

      case "bolt":
        // A bolt of lightning.
        context.beginPath();
        context.moveTo(76, 10);
        context.lineTo(30, 70);
        context.lineTo(58, 70);
        context.lineTo(48, 118);
        context.lineTo(98, 52);
        context.lineTo(68, 52);
        context.closePath();
        context.fill();
        break;

      case "speaker":
        // A speaker's cone, and the sound off it.
        context.lineWidth = 8;
        context.beginPath();
        context.arc(48, 64, 32, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.arc(48, 64, 14, 0, Math.PI * 2);
        context.fill();

        [[50, 1], [66, 0.55]].forEach(([reach = 0, alpha = 1]) => {
          context.globalAlpha = alpha;
          context.beginPath();
          context.arc(48, 64, reach, -0.6, 0.6);
          context.stroke();
        });

        context.globalAlpha = 1;
        break;

      case "shell":
        // A mortar shell coming down, fins up, with its trail.
        context.save();
        context.translate(66, 66);
        context.rotate(Math.PI / 5);
        context.beginPath();
        context.moveTo(0, 48);
        context.bezierCurveTo(24, 24, 20, -4, 9, -20);
        context.lineTo(-9, -20);
        context.bezierCurveTo(-20, -4, -24, 24, 0, 48);
        context.fill();
        context.beginPath();
        context.moveTo(-6, -22);
        context.lineTo(-22, -46);
        context.lineTo(0, -38);
        context.lineTo(22, -46);
        context.lineTo(6, -22);
        context.fill();
        context.restore();
        break;

      case "coil":
        // A tesla coil: a ball on a stack of rings, sparking both ways.
        context.fillRect(36, 104, 56, 10);
        context.fillRect(58, 50, 12, 56);
        context.lineWidth = 8;

        for (const y of [66, 80, 94]) {
          context.beginPath();
          context.moveTo(46, y);
          context.lineTo(82, y);
          context.stroke();
        }

        context.beginPath();
        context.arc(64, 38, 17, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = 6;

        for (const way of [-1, 1]) {
          context.beginPath();
          context.moveTo(64 + way * 24, 34);
          context.lineTo(64 + way * 34, 44);
          context.lineTo(64 + way * 40, 28);
          context.lineTo(64 + way * 52, 42);
          context.stroke();
        }

        break;

      case "boombox":
        // A boombox: a handle over a case with two speakers.
        context.lineWidth = 8;
        context.strokeRect(38, 26, 52, 22);
        context.beginPath();
        context.roundRect(14, 44, 100, 58, 8);
        context.fill();
        context.fillStyle = glass;
        context.beginPath();
        context.arc(40, 76, 17, 0, Math.PI * 2);
        context.arc(88, 76, 17, 0, Math.PI * 2);
        context.fill();
        context.fillRect(54, 52, 20, 9);
        context.fillStyle = color;
        context.beginPath();
        context.arc(40, 76, 7, 0, Math.PI * 2);
        context.arc(88, 76, 7, 0, Math.PI * 2);
        context.fill();
        break;

      case "mortar":
        // A mortar's tube on its legs, with a shell leaving it.
        context.lineWidth = 8;
        context.beginPath();
        context.moveTo(66, 66);
        context.lineTo(90, 108);
        context.moveTo(66, 66);
        context.lineTo(66, 108);
        context.stroke();
        context.lineWidth = 20;
        context.lineCap = "butt";
        context.beginPath();
        context.moveTo(34, 106);
        context.lineTo(76, 48);
        context.stroke();
        context.fillRect(18, 104, 92, 9);
        context.beginPath();
        context.ellipse(94, 24, 9, 15, Math.PI / 5, 0, Math.PI * 2);
        context.fill();
        break;
    }

    // Scan lines over everything.
    context.fillStyle = "rgba(0, 0, 0, 0.22)";

    for (let line = 0; line < 128; line += 4) {
      context.fillRect(0, line, 128, 2);
    }
  });
}

/**
 * A box that gives off its own light, such as a lamp or a lit sign.
 *
 * @param size Its width, height and depth
 * @param color Its color
 * @param at Its center
 * @returns The box
 */
function lit(size: readonly [number, number, number], color: string, at: readonly [number, number, number]): Mesh {
  const mesh = box(size, color, at);

  mesh.material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true });

  return mesh;
}

/**
 * A supply crate: two olive drab crates stacked on a pallet, banded, the top one with a lit panel
 * showing the defense's emblem in its color, and a lamp on top.
 *
 * @param color The defense's color
 * @param emblem The defense's emblem
 * @returns The builder
 */
export function supplyPiece(color: string, emblem: TPerkEmblem): TPieceBuilder {
  return async () => {
    const group = new Group();
    const olive = "#4f5b38";
    const oliveLight = "#5f6c45";
    const oliveDark = "#3a4329";
    const screen = perkScreen(color, emblem);
    const panel = box([0.5, 0.34, 0.02], COLORS.leg, [0, 0.86, 0.25]);

    // The pallet, then the crates stacked on it.
    group.add(box([1.12, 0.1, 0.72], COLORS.wood, [0, 0.05, 0]));
    group.add(box([1.02, 0.5, 0.62], olive, [0, 0.35, -0.02]));
    group.add(box([0.86, 0.48, 0.56], oliveLight, [0, 0.84, -0.04]));

    // Bands round both crates, and their stenciled corners.
    for (const [size, at] of [
      [[1.04, 0.05, 0.64], [0, 0.48, -0.02]],
      [[1.04, 0.05, 0.64], [0, 0.22, -0.02]],
      [[0.88, 0.05, 0.58], [0, 1.04, -0.04]],
    ] as const) {
      group.add(box(size, oliveDark, at));
    }

    group.add(box([1.02, 0.08, 0.01], hazard(), [0, 0.15, 0.295]));

    // The lit panel, framed, and a lamp on top in the defense's color.
    panel.material = new MeshStandardMaterial({ map: screen, emissive: "#ffffff", emissiveMap: screen, emissiveIntensity: 0.8, roughness: 0.25 });
    group.add(panel);
    group.add(box([0.56, 0.04, 0.04], oliveDark, [0, 1.05, 0.25]));
    group.add(box([0.56, 0.04, 0.04], oliveDark, [0, 0.67, 0.25]));
    group.add(lit([0.14, 0.08, 0.14], color, [0.3, 1.12, -0.04]));

    return group;
  };
}

/**
 * A perk machine: a riveted dispenser cabinet on a concrete pad, painted in its perk's color,
 * with a lit header and beacon, a glass screen showing the perk's emblem, a coin slot and button,
 * vents, and a dispensing tray at the bottom.
 *
 * @param color The perk's color
 * @param emblem The perk's emblem
 * @returns The builder
 */
export function perkPiece(color: string, emblem: TPerkEmblem): TPieceBuilder {
  return async () => {
    const group = new Group();
    const paint = `#${new Color(color).lerp(new Color(COLORS.cabinetDark), 0.55).getHexString()}`;
    const front = 0.26;
    const screen = perkScreen(color, emblem);
    const glass = box([0.66, 0.62, 0.02], COLORS.leg, [0, 1.1, front + 0.01]);

    group.add(box([1.12, 0.06, 0.76], COLORS.concrete, [0, 0.03, 0]));
    group.add(box([0.96, 1.6, 0.6], paint, [0, 0.86, -0.04]));
    group.add(box([1.04, 0.08, 0.66], COLORS.cabinetDark, [0, 1.7, -0.04]));
    group.add(box([0.96, 0.1, 0.01], hazard(), [0, 0.13, front + 0.005]));

    // The lit header and a beacon on top.
    group.add(lit([0.9, 0.18, 0.04], color, [0, 1.55, front + 0.02]));

    const beacon = new Mesh(new CylinderGeometry(0.1, 0.12, 0.14, 12), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1, roughness: 0.3, flatShading: true }));

    beacon.position.set(0, 1.81, -0.04);
    beacon.castShadow = true;
    group.add(beacon);

    // The screen, framed.
    glass.material = new MeshStandardMaterial({ map: screen, emissive: "#ffffff", emissiveMap: screen, emissiveIntensity: 0.85, roughness: 0.2 });
    group.add(glass);

    for (const [size, at] of [
      [[0.76, 0.05, 0.05], [0, 1.43, front + 0.01]],
      [[0.76, 0.05, 0.05], [0, 0.77, front + 0.01]],
      [[0.05, 0.7, 0.05], [-0.36, 1.1, front + 0.01]],
      [[0.05, 0.7, 0.05], [0.36, 1.1, front + 0.01]],
    ] as const) {
      group.add(box(size, COLORS.cabinetDark, at));
    }

    // Rivets in the body's corners.
    for (const [x, y] of [[-0.42, 1.6], [0.42, 1.6], [-0.42, 0.24], [0.42, 0.24]] as const) {
      group.add(box([0.04, 0.04, 0.02], COLORS.nail, [x, y, front + 0.01]));
    }

    // Vents on the left, a coin slot and a button on the right.
    for (const y of [0.52, 0.6, 0.68]) {
      group.add(box([0.32, 0.03, 0.01], COLORS.leg, [-0.2, y, front + 0.005]));
    }

    group.add(box([0.12, 0.18, 0.02], COLORS.steel, [0.3, 0.65, front + 0.01]));
    group.add(box([0.02, 0.1, 0.01], COLORS.leg, [0.3, 0.67, front + 0.025]));
    group.add(lit([0.08, 0.06, 0.04], color, [0.3, 0.5, front + 0.02]));

    // The dispensing tray: a dark opening over a steel lip.
    group.add(box([0.5, 0.18, 0.02], "#141414", [0, 0.34, front + 0.005]));
    group.add(box([0.56, 0.04, 0.1], COLORS.steel, [0, 0.24, front + 0.04]));

    return group;
  };
}
