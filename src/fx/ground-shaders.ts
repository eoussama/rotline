import type { TVec } from "../core/vec";

import { HEADER } from "./shader-header";



/**
 * How much wider than a pool its quad is, for the drops thrown off it, and how much taller burning
 * ground's is over that, in world units, for the flames at its back.
 */
export const POOL_ROOM = { round: 1.2, over: 20 } as const;

/**
 * How far over the bottom of its quad a flame's foot is, and how far in from its quad's left and bottom a
 * plume of smoke starts, in world units.
 */
export const FLAME_FOOT = 12;
export const SMOKE_START = { left: 30, bottom: 36 } as const;

/**
 * How far over the bottom of its quad a burst hydrant's water leaves the ground, in world units.
 */
export const FOUNTAIN_FOOT = 48;

/**
 * How many widths quads of a kind come in, a world unit apart.
 */
const WIDTHS = 7;

/**
 * Gives a quad a width of its own by where it lies, which its shader reads its own number from, so no two
 * near each other look the same.
 *
 * @param width How wide it is at least, in world units
 * @param at Where it lies
 * @returns How wide to draw it
 */
export function ownWidth(width: number, at: TVec): number {
  return width + (Math.abs(Math.round(at.x * 3 + at.y * 5)) % WIDTHS);
}

/**
 * Writes a number as shaders take it.
 *
 * @param value The number
 * @returns It, with a decimal point
 */
function real(value: number): string {
  return value.toFixed(2);
}

/**
 * Straight-edged patches, like the town's own blood stains and sand: how far inside one a spot is, how
 * much the side nearest it faces the light, and which side that is. Distances are in shares of the
 * patch's reach.
 */
const PATCH = `
const float TURN = 6.2831853;
// x: how far inside its straight edges, y: how much its nearest side faces the light, z: which side it is
vec3 shard(vec2 p, float reach, float sides, float seed, float jag) {
  float at = fract(atan(p.y, p.x) / TURN + hash(seed)) * sides;
  float side = floor(at);
  float next = mod(side + 1.0, sides);
  float a = (side / sides - hash(seed)) * TURN;
  float b = ((side + 1.0) / sides - hash(seed)) * TURN;
  vec2 from = vec2(cos(a), sin(a)) * reach * (1.0 - jag * hash(seed + side * 1.7));
  vec2 to = vec2(cos(b), sin(b)) * reach * (1.0 - jag * hash(seed + next * 1.7));
  vec2 way = normalize(to - from);
  vec2 outward = vec2(way.y, -way.x);
  return vec3(-dot(p - from, outward), dot(outward, vec2(-0.6, -0.8)), side);
}

vec3 both(vec3 a, vec3 b) { return a.x > b.x ? a : b; }
// How far from its middle a puddle's edge is that way: long soft lobes, with short straight edges between.
float lobe(float turn, float seed, float jag) {
  float a = turn * TURN;
  return 1.0 - jag * (texture(u_noise, vec2(cos(a), sin(a)) * 0.15 + seed * 0.37).r * 0.75 + 0.25 * hash(seed + floor(turn * 97.0 + 0.5)));
}

vec3 puddle(vec2 p, float reach, float sides, float seed, float jag) {
  float at = fract(atan(p.y, p.x) / TURN) * sides;
  float side = floor(at);
  float next = mod(side + 1.0, sides);
  float a = side / sides * TURN;
  float b = (side + 1.0) / sides * TURN;
  vec2 from = vec2(cos(a), sin(a)) * reach * lobe(side / sides, seed, jag);
  vec2 to = vec2(cos(b), sin(b)) * reach * lobe(next / sides, seed, jag);
  vec2 way = normalize(to - from);
  vec2 outward = vec2(way.y, -way.x);
  return vec3(-dot(p - from, outward), dot(outward, vec2(-0.6, -0.8)), side);
}

vec3 pour(vec2 p, float own, float jag, float drops) {
  float seed = own * 91.0;
  vec3 all = puddle(p, 1.12, 26.0, seed, jag);
  for (float i = 0.0; i < drops; i++) {
    float turn = (i + hash(seed + i * 5.1) * 0.9) / drops;
    float far = lobe(turn, seed, jag) * 1.12 + 0.05 + 0.07 * hash(seed + i * 2.3);
    all = both(all, puddle(p - vec2(cos(turn * TURN), sin(turn * TURN)) * far, 0.04 + 0.08 * hash(seed + i * 7.7), 9.0, seed + i, 0.35));
  }
  return all;
}
// A splash: two big patches run together, and drops thrown off them.
vec3 splash(vec2 p, float own, float jag, float drops) {
  float seed = own * 91.0;
  float lean = hash(seed + 0.3) * TURN;
  vec2 off = vec2(cos(lean), sin(lean));
  vec3 all = both(shard(p + off * 0.13, 0.9, 11.0, seed, jag), shard(p - off * 0.4, 0.62, 8.0, seed + 3.0, jag));
  for (float i = 0.0; i < drops; i++) {
    float turn = (i + hash(seed + i * 5.1) * 0.8) / drops * TURN;
    float far = 0.93 + 0.16 * hash(seed + i * 2.3);
    all = both(all, shard(p - vec2(cos(turn), sin(turn)) * far, 0.06 + 0.11 * hash(seed + i * 7.7), 6.0, seed + i, 0.4));
  }
  return all;
}
`;

/**
 * How the shaders of what lies flat on the ground start: a spot in shares of the pool's reach, the time,
 * a number of the pool's own from its quad's size, and how much one world unit is.
 */
const START = `
  vec2 p = (v_uv * 2.0 - 1.0) * ${real(POOL_ROOM.round)};
  float time = u_time_ms / 1000.0;
  float own = fract(u_size.x * 0.137);
  // One world unit.
  float unit = ${real(POOL_ROOM.round * 2)} / u_size.x;
`;

/**
 * The town's flames: how hot a spot is, as one of a few flat shades with a dark line round the whole
 * fire, and rows of them standing on the ground.
 */
const BLAZE = `

vec4 flames(float heat, float behind) {
  // The dark line runs round the fire as a whole, not each flame in it.
  vec3 color = mix(mix(vec3(0.22, 0.085, 0.05), vec3(0.54, 0.17, 0.07), behind), vec3(0.62, 0.21, 0.08), smoothstep(0.05, 0.12, heat));
  color = mix(color, vec3(0.77, 0.36, 0.12), smoothstep(0.27, 0.33, heat));
  color = mix(color, vec3(0.88, 0.60, 0.25), smoothstep(0.55, 0.62, heat));
  color = mix(color, vec3(0.94, 0.80, 0.50), smoothstep(0.84, 0.90, heat));
  return vec4(color, smoothstep(0.0, 0.05, heat));
}
// A row of flames standing on the ground: how hot it is that far across and up from its foot.
float row(float x, float rise, float tall, float wide, float own, float time) {
  float up = rise / tall;
  float sway = (texture(u_noise, vec2(own * 3.1 + x * 0.004, up * 0.14 - time * 0.26)).g - 0.5) * wide * 1.8 * max(up, 0.0);
  vec2 q = vec2((x + sway) * 0.21 / wide + own, up * 0.2 - time * 0.5 + own * 2.3);
  float lick = texture(u_noise, q).r * 0.7 + texture(u_noise, q * vec2(2.1, 1.7) + vec2(0.37, -time * 0.3)).g * 0.3;
  float reach = 0.42 + 0.85 * texture(u_noise, vec2(x * 0.1 / wide + own * 5.0, time * 0.09)).r;
  return (1.0 - max(up, 0.0) / reach) * 0.85 + (lick - 0.55) * 1.75;
}
`;

/**
 * A puddle of glue: slow folds creep through it, and its edge catches the light where it faces it.
 */
const GLUE = `${HEADER}${PATCH}

void main() {${START}
  vec2 creep = vec2(texture(u_noise, p * 0.09 + time * 0.006).r, texture(u_noise, p * 0.09 - time * 0.005).g) - 0.5;
  vec3 edge = pour(p + creep * 0.1, own, 0.62, 6.0);
  float depth = edge.x;
  vec3 color = vec3(0.150, 0.250, 0.320);
  // Slow folds through it, a shade lighter and a shade darker.
  float fold = texture(u_noise, p * vec2(0.10, 0.19) + creep * 0.6 + own).r;
  color = mix(color, vec3(0.178, 0.290, 0.365), smoothstep(0.55, 0.565, fold));
  color = mix(color, vec3(0.130, 0.220, 0.285), smoothstep(0.38, 0.365, fold));
  // A wet shine along the side to the light.
  float shine = smoothstep(2.6, 3.0, depth / unit) * smoothstep(5.0, 4.6, depth / unit) * smoothstep(0.35, 0.45, edge.y + (texture(u_noise, p * 0.3 + own).g - 0.5) * 0.9);
  color = mix(color, vec3(0.36, 0.47, 0.53), shine);
  color = mix(vec3(0.075, 0.105, 0.13), color, smoothstep(0.6 * unit, 1.2 * unit, depth));
  float alpha = smoothstep(-0.2 * unit, 0.4 * unit, depth) * 0.88;
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * A pool of acid: shallow at its edge, with bubbles that swell and pop.
 */
const ACID = `${HEADER}${PATCH}

void main() {${START}
  vec2 sway = vec2(texture(u_noise, p * 0.12 + time * 0.018).r, texture(u_noise, p * 0.12 - time * 0.015).g) - 0.5;
  vec3 edge = pour(p + sway * 0.06, own, 0.62, 7.0);
  float depth = edge.x;
  vec3 color = mix(vec3(0.325, 0.42, 0.15), vec3(0.235, 0.325, 0.10), smoothstep(3.0 * unit, 3.6 * unit, depth));
  color = mix(color, vec3(0.200, 0.282, 0.085), smoothstep(0.5, 0.515, texture(u_noise, p * 0.13 + sway * 0.5 + own).r) * step(5.0 * unit, depth));
  for (float i = 0.0; i < 9.0 && depth > -0.2 * unit; i++) {
    float turn = time * (0.35 + 0.25 * hash(i)) + hash(i + own) * 9.0;
    float seed = floor(turn) * 3.1 + i * 7.7;
    float life = fract(turn);
    float angle = hash(seed) * TURN;
    vec2 off = (p - vec2(cos(angle), sin(angle)) * 0.55 * sqrt(hash(seed + 1.0))) / unit;
    float size = (1.2 + 2.0 * hash(seed + 2.0)) * smoothstep(0.0, 0.6, life) * step(life, 0.92);
    float gap = length(off) - size;
    float on = step(0.6, size);
    color = mix(color, vec3(0.115, 0.165, 0.05), on * smoothstep(0.7, 0.2, gap));
    color = mix(color, vec3(0.39, 0.49, 0.20), on * smoothstep(0.0, -0.4, gap));
    color = mix(color, vec3(0.62, 0.69, 0.41), on * smoothstep(0.42, 0.3, length(off / max(size, 0.1) + 0.32)));
  }
  color = mix(vec3(0.085, 0.12, 0.045), color, smoothstep(0.6 * unit, 1.2 * unit, depth));
  float alpha = smoothstep(-0.2 * unit, 0.4 * unit, depth) * 0.86;
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * Frozen ground: plates of ice, each a shade of its own, split by pale cracks, with chips of it thrown
 * round it. Now and then a plate catches the light.
 */
const FROST = `${HEADER}${PATCH}

void main() {${START}
  vec3 edge = splash(p, own, 0.55, 9.0);
  float depth = edge.x;
  // Plates of ice, each a shade of its own.
  vec2 at = p * 2.5 + own * 13.0;
  vec2 cell = floor(at);
  float near = 9.0; float second = 9.0; float which = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 c = cell + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0);
    float roll = dot(c, vec2(1.7, 5.3));
    float far = length(c + 0.5 + (vec2(hash(roll), hash(roll + 0.7)) - 0.5) * 0.8 - at);
    if (far < near) { second = near; near = far; which = hash(roll + 2.1); } else if (far < second) { second = far; }
  }
  vec3 color = mix(vec3(0.375, 0.455, 0.495), vec3(0.475, 0.55, 0.585), floor(which * 4.0) / 3.0);
  float crack = (second - near) / 2.5 / unit;
  color = mix(vec3(0.60, 0.665, 0.69), color, smoothstep(0.7, 1.3, crack));
  // Rime round its edge, like the pale edge of the sand.
  color = mix(vec3(0.60, 0.665, 0.69), color, smoothstep(2.6 * unit, 3.2 * unit, depth));
  float alpha = smoothstep(-0.3 * unit, 0.5 * unit, depth) * 0.84;
  float glint = smoothstep(0.93, 0.99, sin(time * 0.9 + which * 40.0)) * 0.12;
  fragColor = vec4((color + glint) * alpha, alpha) * u_opacity;
}
`;

/**
 * Water running off a burst hydrant: shallow enough to see the street through, with waves rushing out
 * from its middle in short strokes, like the sea's ripples, and rings where drops come down on it.
 */
const WATER = `${HEADER}${PATCH}

void main() {${START}
  vec2 sway = vec2(texture(u_noise, p * 0.14 + time * 0.03).r, texture(u_noise, p * 0.14 - time * 0.026).g) - 0.5;
  vec3 edge = pour(p + sway * 0.07, own, 0.55, 8.0);
  float depth = edge.x;
  float far = length(p);
  vec3 color = mix(vec3(0.300, 0.395, 0.430), vec3(0.205, 0.300, 0.345), smoothstep(5.0 * unit, 5.8 * unit, depth));
  color = mix(color, vec3(0.180, 0.268, 0.312), smoothstep(0.52, 0.535, texture(u_noise, p * 0.16 + sway * 0.4 + own).r) * step(9.0 * unit, depth));
  // Waves running out from where it lands, each broken into strokes.
  float turn = atan(p.y, p.x) / TURN;
  float wave = far * 7.0 - time * 2.1 + (texture(u_noise, p * 0.22 + own).g - 0.5) * 2.2;
  float line = floor(wave);
  float across = fract(wave);
  float broken = smoothstep(0.52, 0.56, texture(u_noise, vec2(turn * 2.0 + line * 0.37, line * 0.23 + own)).r);
  float stroke = smoothstep(0.0, 0.07, across) * smoothstep(0.24, 0.17, across) * broken * smoothstep(2.0 * unit, 6.0 * unit, depth);
  color = mix(color, vec3(0.50, 0.605, 0.635), stroke * smoothstep(1.0, 0.55, far));
  // Rings where drops land, but for the corners of the quad, where there's no water to see them on.
  for (float i = 0.0; i < 14.0 && depth > -0.2 * unit; i++) {
    float beat = time * (1.1 + 0.6 * hash(i)) + hash(i + own) * 9.0;
    float seed = floor(beat) * 3.1 + i * 7.7;
    float life = fract(beat);
    float angle = hash(seed) * TURN;
    vec2 off = (p - vec2(cos(angle), sin(angle)) * (0.18 + 0.5 * sqrt(hash(seed + 1.0)))) / unit * vec2(1.0, 1.35);
    float ring = smoothstep(1.3, 0.5, abs(length(off) - 1.5 - 7.0 * life)) * (1.0 - life);
    color = mix(color, vec3(0.62, 0.71, 0.73), ring * 0.8);
  }
  color = mix(vec3(0.080, 0.118, 0.140), color, smoothstep(0.6 * unit, 1.2 * unit, depth));
  float alpha = smoothstep(-0.2 * unit, 0.4 * unit, depth) * mix(0.74, 0.62, smoothstep(0.0, 8.0 * unit, depth));
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * Drops thrown off the top of a burst hydrant's jet, in the flat shades and dark line of the town's flames:
 * each falls along its own arc and splashes where it lands. `u_power` is how hard it shoots, from 0 to 1.
 */
const DROPS = `
uniform float u_power;

const float STREAMS = 19.0;

float own;
float time;

// Lays a shade over what's drawn so far, with a thin dark line round it.
void lay(inout vec4 drawn, vec3 color, float inside) {
  float body = smoothstep(-0.25, 0.3, inside);
  float much = mix(0.42 * smoothstep(-0.95, -0.35, inside), 0.93, body);
  drawn = drawn * (1.0 - much) + vec4(mix(vec3(0.125, 0.185, 0.215), color, body) * much, much);
}

// The drops thrown to one side of the jet, away from the eye or toward it. A drop falls as thrown things
// do, so how high a spot is tells which drop of a stream could be there.
void drops(inout vec4 drawn, vec2 at, float high, float wide, float toward) {
  for (float i = 0.0; i < STREAMS; i++) {
    float stream = i + toward * 40.0 + own * 71.0;
    // From one side to the other, as evenly as a ring looks from its side.
    float angle = 3.1416 * (i + 0.2 + 0.6 * hash(stream)) / STREAMS;
    vec2 land = vec2(cos(angle) * wide, (toward > 0.5 ? -0.46 : 0.40) * sin(angle) * wide) * (0.45 + 0.55 * sqrt(hash(stream + 0.37)));
    float top = high * (0.80 + 0.26 * hash(stream + 0.71));
    float fallen = (land.y + sqrt(max(land.y * land.y + 4.0 * top * (top - at.y), 0.0))) / (2.0 * top);
    // Most streams are nowhere near.
    if (abs(at.x - land.x * fallen) > 13.0) {
      continue;
    }
    float clock = time * 3.4 + hash(stream + 0.13) * 11.0;
    float which = floor(fallen * 3.0 - clock) + 0.5;
    float fall = (which + clock) / 3.0;
    float roll = hash(which * 0.77 + stream * 1.3);
    land *= 0.86 + 0.28 * hash(which * 1.9 + stream);
    if (fall > 1.0) {
      // A splash, flat on the ground.
      float spread = (fall - 1.0) * 6.2;
      float ring = smoothstep(1.0, 0.4, abs(length((at - land) * vec2(1.0, 1.5)) - 2.0 - 4.5 * spread)) * max(1.0 - spread, 0.0) * 0.85;
      drawn = drawn * (1.0 - ring) + vec4(vec3(0.62, 0.71, 0.73) * ring, ring);
      continue;
    }
    vec2 spot = vec2(land.x * fall, top * (1.0 - fall * fall) + land.y * fall);
    vec2 way = normalize(vec2(land.x, -2.0 * top * fall + land.y));
    // Thicker as they leave the jet, thin streaks by the time they land.
    float thick = mix(3.1, 1.35, smoothstep(0.05, 0.8, fall)) * (0.6 + 0.7 * roll) * smoothstep(-0.02, 0.16, fall);
    float tail = mix(3.5, 10.0, fall) * (0.6 + 0.7 * roll);
    vec2 off = at - spot;
    float along = dot(off, way);
    float inside = thick * (1.0 - 0.7 * smoothstep(0.0, -tail, along)) - length(off - way * clamp(along, -tail, 0.0));
    vec3 color = toward > 0.5 ? vec3(0.560, 0.672, 0.700) : vec3(0.395, 0.515, 0.560);
    vec3 lit = toward > 0.5 ? vec3(0.790, 0.858, 0.860) : vec3(0.545, 0.655, 0.685);
    lay(drawn, mix(color, lit, smoothstep(0.35, 0.65, (inside - off.x * 0.5 + 0.4) / max(thick, 0.1))), inside);
  }
}

// Gets a spot from the foot of the jet, how high the jet reaches and how far round it the drops land.
vec4 jetted() {
  time = u_time_ms / 1000.0;
  own = fract(u_size.x * 0.137);
  float high = max((96.0 + 8.0 * (texture(u_noise, vec2(time * 0.21, own)).r - 0.5)) * u_power, 1.0);
  return vec4((v_uv.x - 0.5) * u_size.x, (1.0 - v_uv.y) * u_size.y - ${real(FOUNTAIN_FOOT)}, high, 74.0 * sqrt(u_power));
}
`;

/**
 * The water shooting out of a burst hydrant: a jet up the middle that comes apart at its top, before the
 * drops that land behind it.
 */
const FOUNTAIN = `${HEADER}${DROPS}

void main() {
  vec4 jetting = jetted();
  vec2 at = jetting.xy;
  float high = jetting.z;
  float wide = jetting.w;
  vec4 drawn = vec4(0.0);
  drops(drawn, at, high, wide, 0.0);
  // The jet, with water racing up it, broader and more ragged the higher it gets.
  float up = at.y / high;
  float ragged = texture(u_noise, vec2(own + 0.4 + sign(at.x) * 0.2, up * 0.42 - time * 0.9)).g - 0.5;
  float broad = (mix(3.4, 8.2, up * up) + ragged * mix(2.0, 19.0, up * up)) * smoothstep(0.0, 0.12, u_power);
  float crown = texture(u_noise, vec2(at.x * 0.045 + own, time * 0.7)).r;
  float inside = min(broad - abs(at.x), min((0.90 + 0.26 * crown - up) * high - at.x * at.x * 0.10, at.y + 1.0));
  float race = texture(u_noise, vec2(at.x * 0.052 + own, up * 0.20 - time * 0.85)).r + 0.07 - 0.03 * abs(at.x + 1.2);
  vec3 jet = mix(vec3(0.400, 0.522, 0.568), vec3(0.585, 0.695, 0.722), smoothstep(0.36, 0.38, race));
  lay(drawn, mix(jet, vec3(0.815, 0.875, 0.875), smoothstep(0.52, 0.54, race)), inside);
  // Froth where it leaves the ground.
  for (float i = 0.0; i < 7.0; i++) {
    float beat = time * 2.4 + hash(i + own) * 7.0;
    float life = fract(beat);
    float roll = hash(floor(beat) * 1.7 + i * 5.3 + own);
    float side = (i - 3.0) / 3.0 + (roll - 0.5) * 0.4;
    vec2 off = at - vec2(side * (5.0 + 10.0 * life), 2.0 + 9.0 * life * (1.0 - life) * (1.6 - abs(side)) - 3.0 * (1.0 - abs(side)));
    lay(drawn, mix(vec3(0.560, 0.672, 0.700), vec3(0.815, 0.875, 0.875), smoothstep(-0.5, 0.5, off.y - off.x * 0.6)), (3.9 - 3.2 * life) * smoothstep(0.0, 0.2, life) * sqrt(u_power) - length(off));
  }
  fragColor = drawn * u_opacity;
}
`;

/**
 * The drops of a burst hydrant that land before its jet, which fall over whatever stands beside it.
 */
const SPRAY = `${HEADER}${DROPS}

void main() {
  vec4 jetting = jetted();
  vec4 drawn = vec4(0.0);
  drops(drawn, jetting.xy, jetting.z * 1.05, jetting.w, 1.0);
  fragColor = drawn * u_opacity;
}
`;

/**
 * Ground on fire: flames standing in patches on burnt ground, nearer ones before those behind. Its
 * quad is as wide as the pool and taller, with room for the flames over the ones at the back.
 */
const FIRE = `${HEADER}${PATCH}${BLAZE}

void main() {
  float time = u_time_ms / 1000.0;
  float own = fract(u_size.x * 0.137);
  float reach = u_size.x / ${real(POOL_ROOM.round * 2)};
  vec2 at = vec2((v_uv.x - 0.5) * u_size.x, u_size.y * v_uv.y - (u_size.y - u_size.x * 0.5));
  float depth = pour(at / reach, own, 0.62, 5.0).x * reach;
  vec3 color = mix(vec3(0.095, 0.085, 0.08), vec3(0.135, 0.118, 0.108), step(0.52, texture(u_noise, at * 0.004 + own).r));
  float alpha = smoothstep(-0.3, 0.6, depth) * 0.8;
  // Small fires burn low and all over, so they show where they burn.
  float large = smoothstep(32.0, 56.0, reach);
  float size = mix(0.6, 1.0, large);
  float gap = 13.0 * size;
  float first = floor((4.0 - at.y) / gap);
  // Rows from the back forward, so nearer flames stand before those behind.
  for (float i = -1.0; i < 4.0; i++) {
    float line = first - i;
    float shift = hash(line + own * 40.0);
    float foot = line * gap + (texture(u_noise, vec2(at.x * 0.007, shift)).r - 0.5) * 16.0 * size;
    vec2 ground = vec2(at.x, -foot);
    float away = length(ground) / reach;
    // It burns in patches, with bare burnt ground between.
    float patchy = texture(u_noise, ground * 0.0075 + own * 1.7 + time * 0.006).g;
    float fuel = smoothstep(0.34, 0.54, patchy + mix(0.42, 0.2, large) - 0.3 * away) * smoothstep(0.86, 0.66, away + 0.62 * (1.0 - texture(u_noise, normalize(ground) * 0.15 + own * 91.0 * 0.37).r) - 0.2);
    // Nothing burns there, however high the row's flames reach.
    if (fuel <= 0.0) {
      continue;
    }
    float rise = -at.y - foot;
    float heat = row(at.x + shift * 50.0, rise, 29.0 * size, 9.5 * size, shift, time) - 1.7 * (1.0 - fuel) - 2.2 * smoothstep(1.5, -3.5, rise);
    vec4 fire = flames(min(heat, 0.92), smoothstep(0.85, 0.94, alpha));
    color = mix(color, fire.rgb, fire.a);
    alpha = mix(alpha, 0.94, fire.a);
  }
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * A fire standing on the bottom of its quad: rows of flames, the tallest at the back.
 */
const FLAME = `${HEADER}${BLAZE}

void main() {
  float time = u_time_ms / 1000.0;
  float own = fract(u_size.x * 0.137);
  vec2 at = vec2((v_uv.x - 0.5) * u_size.x, (1.0 - v_uv.y) * u_size.y - ${real(FLAME_FOOT)});
  vec3 color = vec3(0.0);
  float alpha = 0.0;
  for (float i = 0.0; i < 3.0; i++) {
    float broad = u_size.x * (0.42 - 0.05 * i);
    float x = at.x + (i - 1.0) * 3.0;
    float side = abs(x) / broad;
    // Ragged feet, higher at the sides.
    float rise = at.y - (1.0 - i) * 5.0 - 5.0 * side * side - 9.0 * (texture(u_noise, vec2(x * 0.018 + i * 0.31, own + time * 0.05)).r - 0.5);
    float tall = (u_size.y - 16.0) * 0.8 * (1.0 - 0.22 * i) * (1.0 - 0.4 * side * side);
    float heat = row(x + i * 31.0, rise, max(tall, 6.0), 12.5 - 1.5 * i, own + i * 0.31, time) - 1.7 * smoothstep(0.55, 1.05, side);
    vec4 fire = flames(min(heat, 1.0), alpha);
    // No dark line under it, so it runs into the low flames round its foot.
    fire.a *= smoothstep(-1.5, 0.0, rise);
    color = mix(color, fire.rgb, fire.a);
    alpha = mix(alpha, 0.95, fire.a);
  }
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * Smoke off a fire: a plume that leaves its bottom left corner and drifts right, rolling, widening and
 * thinning out as it goes, lit from above.
 */
const SMOKE = `${HEADER}

// The way it drifts.
const vec2 WAY = vec2(0.96, 0.28);

float own;
float time;

// How thick it is at a spot, in world units from where it leaves the flames, y up.

float thick(vec2 at) {
  float along = dot(at, WAY);
  float off = dot(at, vec2(-WAY.y, WAY.x)) - 8.0 * sin(along * 0.02 - time * 0.4 + own * 6.0) * smoothstep(0.0, 60.0, along);
  float wide = 12.0 + max(along, 0.0) * 0.46;
  float grow = log2(max(along, -20.0) + 34.0);
  vec2 q = vec2(grow * 0.36 - time * 0.075, off / wide * 0.2 + own);
  vec2 warp = vec2(texture(u_noise, q * 0.9 + vec2(-time * 0.02, 0.1)).r, texture(u_noise, q * 0.9 + vec2(-time * 0.03, 0.6)).g) - 0.5;
  q += warp * 0.12;
  float billow = texture(u_noise, q).r * 0.6 + (1.0 - abs(texture(u_noise, q * 1.6 + 0.21 - vec2(time * 0.02, 0.0)).g * 2.0 - 1.0)) * 0.4;
  float mask = 1.0 - (off * off) / (wide * wide);
  mask = min(mask, smoothstep(-12.0, 14.0, along) * 1.1) - smoothstep(50.0, 128.0, along) * 1.25;
  return mask * 0.85 + (billow - 0.55) * 1.2;
}

void main() {
  time = u_time_ms / 1000.0;
  own = fract(u_size.x * 0.137);
  vec2 at = vec2(v_uv.x * u_size.x - ${real(SMOKE_START.left)}, (1.0 - v_uv.y) * u_size.y - ${real(SMOKE_START.bottom)});
  float here = thick(at);
  float along = max(dot(at, WAY), 0.0);
  float lit = here - thick(at + vec2(-5.0, 8.0));
  vec3 color = mix(vec3(0.150, 0.142, 0.138), vec3(0.235, 0.225, 0.217), smoothstep(-0.05, 0.0, lit));
  color = mix(color, vec3(0.315, 0.302, 0.29), smoothstep(0.10, 0.16, lit));
  float alpha = (0.45 * smoothstep(0.04, 0.22, here) + 0.35 * smoothstep(0.2, 0.55, here)) * mix(1.0, 0.8, smoothstep(10.0, 100.0, along)) * smoothstep(-6.0, 22.0, along);
  // It's gone before its quad ends.
  alpha *= smoothstep(0.0, 24.0, min((1.0 - v_uv.x) * u_size.x, v_uv.y * u_size.y));
  fragColor = vec4(color * alpha, alpha) * u_opacity;
}
`;

/**
 * The shaders for what lies and burns on the ground. Each reads the sheet of noise from {@link noiseSheet}
 * and tells one from another by its quad's size.
 */
export const GROUND_SHADERS = { acid: ACID, fire: FIRE, glue: GLUE, frost: FROST, water: WATER, fountain: FOUNTAIN, spray: SPRAY, flame: FLAME, smog: SMOKE } as const;
