import type { TPartId } from "../../src/content/getaway";
import type { TWallModel } from "./wall-pieces";

import { ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape } from "three";

import { box, COLORS, drum } from "./set-pieces";



/**
 * The parts' own colors, beside the set pieces'.
 */
const PAINT = {
  can: "#b8382c",
  canDark: "#8f2a22",
  cap: "#e8b923",
  cell: "#33383d",
  cellTop: "#4a5157",
  label: "#e8b923",
  plus: "#c0392b",
  brass: "#c08a45",
  brassLight: "#d9a45c",
} as const;

/**
 * Builds a fuel can: pressed steel with a cross stamped in its side, three handles and a spout.
 *
 * @returns The can
 */
function fuelCan(): Group {
  const can = new Group();

  can.add(box([0.82, 0.92, 0.42], PAINT.can, [0, 0.5, 0]));
  can.add(box([0.86, 0.08, 0.46], PAINT.canDark, [0, 0.08, 0]));
  can.add(box([0.86, 0.06, 0.46], PAINT.canDark, [0, 0.95, 0]));

  // The cross, and a rim around it.
  for (const turn of [-1, 1]) {
    can.add(box([0.86, 0.07, 0.03], PAINT.canDark, [0, 0.52, 0.22], turn * 0.78));
  }

  for (const x of [-0.24, 0, 0.24]) {
    can.add(box([0.06, 0.06, 0.34], PAINT.canDark, [x, 1.14, 0]));
  }

  for (const z of [-0.14, 0.14]) {
    can.add(box([0.54, 0.07, 0.05], PAINT.canDark, [0, 1.12, z]));
    can.add(box([0.06, 0.2, 0.05], PAINT.canDark, [-0.24, 1.05, z]));
    can.add(box([0.06, 0.2, 0.05], PAINT.canDark, [0.24, 1.05, z]));
  }

  const spout = drum(0.11, 0.22, 8, PAINT.cap, [0.38, 1.08, 0]);

  spout.rotation.z = -0.5;
  can.add(spout);

  return can;
}

/**
 * Builds a boat's battery: a ribbed case with a bright label, its two terminals and a strap.
 *
 * @returns The battery
 */
function battery(): Group {
  const cell = new Group();

  cell.add(box([1.08, 0.62, 0.62], PAINT.cell, [0, 0.31, 0]));
  cell.add(box([1.14, 0.12, 0.68], PAINT.cellTop, [0, 0.66, 0]));

  for (const x of [-0.45, 0.45]) {
    cell.add(box([0.07, 0.5, 0.04], PAINT.cellTop, [x, 0.3, 0.32]));
  }

  cell.add(box([0.62, 0.3, 0.03], PAINT.label, [0, 0.34, 0.325]));
  // A bolt of black on the label.
  cell.add(box([0.07, 0.17, 0.02], PAINT.cell, [0.03, 0.39, 0.345], -0.5));
  cell.add(box([0.07, 0.17, 0.02], PAINT.cell, [-0.03, 0.29, 0.345], -0.5));

  for (const [x, color] of [[-0.36, PAINT.plus], [0.36, COLORS.iron]] as const) {
    cell.add(drum(0.13, 0.12, 8, color, [x, 0.77, 0.08]));
    cell.add(drum(0.06, 0.12, 6, COLORS.steel, [x, 0.87, 0.08]));
  }

  cell.add(box([0.44, 0.05, 0.12], COLORS.leg, [0, 0.86, -0.12]));

  for (const x of [-0.2, 0.2]) {
    cell.add(box([0.05, 0.16, 0.12], COLORS.leg, [x, 0.79, -0.12]));
  }

  return cell;
}

/**
 * Builds a boat's propeller: three broad brass blades round a hub, stood up in a wooden cradle.
 *
 * @returns The propeller
 */
function propeller(): Group {
  const stand = new Group();
  const wheel = new Group();
  const outline = new Shape();

  outline.moveTo(-0.08, 0.1);
  outline.bezierCurveTo(-0.34, 0.28, -0.3, 0.6, -0.04, 0.64);
  outline.bezierCurveTo(0.2, 0.62, 0.22, 0.34, 0.09, 0.1);
  outline.lineTo(-0.08, 0.1);

  for (let index = 0; index < 3; index++) {
    const blade = new Mesh(new ExtrudeGeometry(outline, { depth: 0.05, bevelEnabled: false, curveSegments: 5 }), new MeshStandardMaterial({ color: index === 0 ? PAINT.brassLight : PAINT.brass, roughness: 0.6, metalness: 0.15, flatShading: true }));
    const arm = new Group();

    // Each blade twists as it leaves the hub, so it catches the light on its own.
    blade.rotation.y = 0.45;
    blade.castShadow = true;
    blade.receiveShadow = true;
    arm.add(blade);
    arm.rotation.z = (index * Math.PI * 2) / 3;
    wheel.add(arm);
  }

  const hub = drum(0.15, 0.3, 8, PAINT.brassLight, [0, 0, 0.02], 0.12);

  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.position.set(0, 0.68, 0);
  wheel.rotation.x = -0.18;
  stand.add(wheel);

  for (const z of [-0.2, 0.24]) {
    stand.add(box([0.86, 0.13, 0.1], COLORS.plank, [0, 0.07, z]));
  }

  for (const x of [-0.34, 0.34]) {
    stand.add(box([0.11, 0.16, 0.6], COLORS.woodDark, [x, 0.14, 0.02], x > 0 ? 0.35 : -0.35));
  }

  return stand;
}

/**
 * Builds each part of the boat's.
 */
const PART_MODELS: Readonly<Record<TPartId, () => Group>> = { fuel: fuelCan, battery, propeller };

/**
 * Builds a part of the boat's to draw, turned a little so it shows a side.
 *
 * @param part The part
 * @returns The part
 */
export function partModel(part: TPartId): TWallModel {
  const body = PART_MODELS[part]();

  body.rotation.y = part === "propeller" ? 0.25 : -0.35;

  return { body, shade: new Group(), joined: 0 };
}
