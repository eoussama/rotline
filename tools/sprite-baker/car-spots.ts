import type { TNullable } from "@eoussama/core";
import type { Mesh, Object3D } from "three";
import type { TCarFace, TSpotRow } from "../../src/content/car-spots";

import { Raycaster, Vector3 } from "three";

import { CAR_FACES } from "../../src/content/car-spots";
import { MARK_REACH, showMark } from "../../src/core/car-marks";
import { CAMERA_ELEVATION } from "../../src/core/slant";



/**
 * How far apart the points tried on a car's outside are, in world units.
 */
const STEP = 2;

/**
 * What makes a point fit for a hole: how squarely it faces out, how far around it that must go on, and how far off its
 * own plane, which may lean a little, any of that may be, in world units.
 */
const FLAT = { faces: 0.8, around: 3, off: 1 } as const;

/**
 * How large a mark may be about a spot, in world units, tried from the largest there's any use for down to a hole's;
 * how large it must be for half of each side's spots, for dents to go on; and how far off the spot's plane what it's
 * drawn over may be, for each unit it reaches.
 */
const ROOM = { tried: [18, 14, 11, 9, 7.5, 6, 4.5, 3], dent: 6, leans: 0.6 } as const;

/**
 * How many spots each side of a car gets.
 */
const SPOTS: Readonly<Record<TCarFace, number>> = { top: 8, right: 8, left: 8, front: 3, back: 3 };

/**
 * How many ways a car is looked at from, all round, and how many points around a mark's edge are looked at each time.
 */
const LOOKS = 32;
const EDGE = 12;

/**
 * How fine a look at a car is, in points for each world unit.
 */
const FINE = 2;

/**
 * Parts that aren't body: wheels turn, and take no dents.
 */
const NOT_BODY = /wheel|tire/i;

/**
 * Which way each side faces, and the two ways across it, along which it's gone over.
 */
const SIDES: Readonly<Record<TCarFace, { readonly out: Vector3; readonly along: Vector3; readonly across: Vector3 }>> = {
  top: { out: new Vector3(0, 1, 0), along: new Vector3(1, 0, 0), across: new Vector3(0, 0, 1) },
  right: { out: new Vector3(0, 0, 1), along: new Vector3(1, 0, 0), across: new Vector3(0, 1, 0) },
  left: { out: new Vector3(0, 0, -1), along: new Vector3(1, 0, 0), across: new Vector3(0, 1, 0) },
  front: { out: new Vector3(1, 0, 0), along: new Vector3(0, 0, 1), across: new Vector3(0, 1, 0) },
  back: { out: new Vector3(-1, 0, 0), along: new Vector3(0, 0, 1), across: new Vector3(0, 1, 0) },
};

/**
 * A point on a car's outside, in the model's units: how far along and across its side it is, and where, and the way it
 * faces, if that's more or less out and it's on the body.
 */
interface TPoint {
  readonly u: number;
  readonly v: number;
  readonly on: TNullable<{ readonly at: Vector3; readonly normal: Vector3 }>;
}

/**
 * A spot for marks: a point on the body, and how large one there may be.
 */
interface TSpot {
  readonly u: number;
  readonly v: number;
  readonly at: Vector3;
  readonly room: number;
}

/**
 * Checks whether a part of a model, or anything it's part of, isn't body.
 *
 * @param part The part
 * @returns Whether it isn't
 */
function notBody(part: TNullable<Object3D>): boolean {
  return part !== null && (NOT_BODY.test(part.name) || notBody(part.parent));
}

/**
 * A car as it's looked at from one way: what's right and up on the screen, and toward the viewer, and for each point of
 * the screen, row by row around the car's middle on the ground, how near what's there is and whether it's body.
 */
interface TLook {
  readonly heading: number;
  readonly right: Vector3;
  readonly up: Vector3;
  readonly toward: Vector3;
  readonly across: number;
  readonly near: Float32Array;
  readonly body: Uint8Array;
}

/**
 * Looks at a car from every way round, as whoever sits in it has them.
 *
 * @param car The car
 * @param far How far it is across, at least
 * @param unit How many world units go to one of the model's
 * @returns The looks, in world units
 */
function lookAround(car: Object3D, far: number, unit: number): TLook[] {
  const triangles: { readonly corners: readonly Vector3[]; readonly body: number }[] = [];

  car.traverse((part) => {
    const { geometry } = part as Partial<Mesh>;

    if (geometry) {
      const { position } = geometry.attributes;
      const count = geometry.index?.count ?? position!.count;
      const body = notBody(part) ? 0 : 1;
      const corner = (index: number): Vector3 => new Vector3().fromBufferAttribute(position!, geometry.index?.getX(index) ?? index).applyMatrix4(part.matrixWorld).multiplyScalar(unit);

      for (let index = 0; index < count; index += 3) {
        triangles.push({ corners: [corner(index), corner(index + 1), corner(index + 2)], body });
      }
    }
  });

  const elevation = (CAMERA_ELEVATION * Math.PI) / 180;
  const [high, low] = [Math.sin(elevation), Math.cos(elevation)];
  const across = Math.ceil(far * unit * 1.5 * FINE);

  return Array.from({ length: LOOKS }, (_, index) => {
    const heading = (index / LOOKS) * Math.PI * 2;
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const look: TLook = {
      heading,
      right: new Vector3(cos, 0, -sin),
      up: new Vector3(-high * sin, low, -high * cos),
      toward: new Vector3(low * sin, high, low * cos),
      across,
      near: new Float32Array(across * across).fill(-Infinity),
      body: new Uint8Array(across * across),
    };

    for (const { corners, body } of triangles) {
      fill(look, corners, body);
    }

    return look;
  });
}

/**
 * A point of a car as it's looked at: where on the screen, and how near.
 */
interface TSeen {
  readonly x: number;
  readonly y: number;
  readonly near: number;
}

/**
 * Draws a triangle into a look at a car, wherever nothing nearer is.
 *
 * @param look The look
 * @param corners The triangle's corners
 * @param body 1 when it's body, or else 0
 */
function fill(look: TLook, corners: readonly Vector3[], body: number): void {
  const { right, up, toward, across, near } = look;
  const [a, b, c] = corners.map(corner => ({ x: corner.dot(right) * FINE + across / 2, y: corner.dot(up) * FINE + across / 2, near: corner.dot(toward) })) as [TSeen, TSeen, TSeen];
  const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);

  if (area === 0) {
    return;
  }

  for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))); y <= Math.min(across - 1, Math.max(a.y, b.y, c.y)); y++) {
    for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); x <= Math.min(across - 1, Math.max(a.x, b.x, c.x)); x++) {
      const toB = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / area;
      const toC = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / area;
      const at = a.near + toB * (b.near - a.near) + toC * (c.near - a.near);

      if (toB >= 0 && toC >= 0 && toB + toC <= 1 && at > near[y * across + x]!) {
        near[y * across + x] = at;
        look.body[y * across + x] = body;
      }
    }
  }
}

/**
 * Finds the spots on a car's outside that marks may go on. However it's looked at while its side shows, a mark there is
 * drawn over the body alone: never past its edge, over a wheel, or over another part that stands before it. Each side's
 * are spread out over it as far as can be.
 *
 * @param car The car, pointing right, with its middle on the ground at the origin
 * @param far How far it is across, at least
 * @param unit How many world units go to one of the model's
 * @returns The spots, in world units
 */
export function findSpots(car: Object3D, far: number, unit: number): TSpotRow[] {
  const caster = new Raycaster();
  const step = STEP / unit;
  const looks = lookAround(car, far, unit);

  // What's first hit from somewhere, if it's body, and which way it faces there.
  const hitFrom = (from: Vector3, way: Vector3): TPoint["on"] => {
    caster.set(from, way);

    const [hit] = caster.intersectObject(car, true);

    return hit?.face && !notBody(hit.object) ? { at: hit.point, normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld) } : null;
  };

  // How large a mark there may be, to be drawn over the body alone whichever way the car points, or 0.
  const roomAt = ({ at, normal }: NonNullable<TPoint["on"]>, face: TCarFace): number => {
    const { out } = SIDES[face];
    const spot = at.clone().multiplyScalar(unit);
    const shows = looks.flatMap((look) => {
      const shown = showMark({ kind: "hole", at: { x: 0, y: 0 }, up: 0, out: face === "top" ? null : { x: out.x, y: out.z }, reach: 0, shape: 0 }, look.heading);

      return shown ? [{ look, wide: shown.width }] : [];
    });

    return ROOM.tried.find((reach) => {
      const flat = reach < ROOM.dent ? MARK_REACH.hole.flat : MARK_REACH.dent.flat;

      return shows.every(({ look: { right, up, toward, across, near, body }, wide }) => Array.from({ length: EDGE + 1 }, (_, index) => index).every((index) => {
        const angle = (index / EDGE) * Math.PI * 2;
        const share = index === EDGE ? 0 : reach;
        const x = spot.dot(right) + Math.cos(angle) * share * wide;
        const y = spot.dot(up) + Math.sin(angle) * share * flat;
        const point = Math.round(y * FINE + across / 2) * across + Math.round(x * FINE + across / 2);
        const off = new Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(toward, near[point]!).sub(spot).dot(normal);

        return body[point] === 1 && Math.abs(off) <= (index === EDGE ? FLAT.off : reach * ROOM.leans);
      }));
    }) ?? 0;
  };

  return CAR_FACES.flatMap((face, side) => {
    const { out, along, across } = SIDES[face];
    const points: TPoint[] = [];

    for (let u = -far / 2; u <= far / 2; u += step) {
      for (let v = face === "top" ? -far / 2 : 0; v <= far / 2; v += step) {
        const on = hitFrom(new Vector3().addScaledVector(along, u).addScaledVector(across, v).addScaledVector(out, far), out.clone().negate());

        points.push({ u, v, on: on && on.normal.dot(out) > FLAT.faces ? on : null });
      }
    }

    // Points whose panel goes on flat around them, with room for a mark.
    const flat = points.flatMap(({ u, v, on }) => {
      const ends = !on || points.some(other => Math.hypot(other.u - u, other.v - v) * unit <= FLAT.around && (!other.on || Math.abs(other.on.at.clone().sub(on.at).dot(on.normal)) * unit > FLAT.off));
      const room = ends ? 0 : roomAt(on, face);

      return on && room > 0 ? [{ u, v, at: on.at, room }] : [];
    });
    const taken: TSpot[] = [];
    const apart = ({ u, v }: Pick<TPoint, "u" | "v">): number => Math.min(...taken.map(other => Math.hypot(u - other.u, v - other.v)), far);
    const fit = (least: number): TSpot | undefined => flat.filter(point => point.room >= least && apart(point) > step * 1.5).sort((a, b) => apart(b) - apart(a))[0];

    for (let count = 0; count < SPOTS[face]; count++) {
      const found = (count < SPOTS[face] / 2 ? fit(ROOM.dent) : undefined) ?? fit(0);

      if (found) {
        taken.push(found);
      }
    }

    return taken.map(({ at, room }): TSpotRow => [side, ...[at.x, at.z, at.y].map(way => Math.round(way * unit * 2) / 2) as [number, number, number], room]);
  });
}
