import type { TNullable } from "@eoussama/core";
import type { Actor, Material, Scene, UniformDictionary } from "excalibur";

import { Color, ExcaliburGraphicsContextWebGL, glsl, Rectangle, ShaderPass } from "excalibur";



/**
 * The start every shader shares: its version, precision, the quad's coordinates from 0 to 1, the
 * engine's clock and opacity, and a small hash for noise.
 */
const HEADER = `#version 300 es
precision mediump float;

in vec2 v_uv;
uniform float u_time_ms;
uniform float u_opacity;
out vec4 fragColor;

float hash(float n) {
  return fract(sin(n) * 43758.5453);
}
`;

/**
 * A danger zone, sized in world units by \`u_area\`. A lane, running from \`v_uv.x\` 0 at the
 * attacker to 1 where it will stop, is a glowing band ending in an arrowhead, with chevrons
 * crawling toward the end and a fill sweeping along it as the move comes. A ring has glowing
 * edges, ripples running outward and a fill growing from its middle. Both pulse faster as the
 * move nears.
 */
const HAZARD = `${HEADER}
uniform float u_progress;
uniform float u_ring;
uniform vec2 u_area;
uniform vec4 u_tone;

void main() {
  float time = u_time_ms / 1000.0;
  float inside;
  float edge;
  float marks;
  float filled;
  float front;

  if (u_ring > 0.5) {
    float distance = length(v_uv * 2.0 - 1.0);
    float spacing = 18.0 / max(u_area.x * 0.5, 1.0);

    inside = 1.0 - smoothstep(0.94, 1.0, distance);
    edge = smoothstep(0.78, 0.96, distance) * inside;
    marks = smoothstep(0.55, 0.7, fract(distance / spacing - time * 1.4)) * inside;
    filled = 1.0 - smoothstep(u_progress - 0.03, u_progress, distance);
    front = (1.0 - smoothstep(0.0, 0.04, abs(distance - u_progress))) * inside;
  }
  else {
    float along = v_uv.x;
    float across = abs(v_uv.y - 0.5) * 2.0;
    float head = min(0.3, u_area.y * 1.2 / max(u_area.x, 1.0));
    float limit = along > 1.0 - head ? (1.0 - along) / head : 1.0;
    float spacing = u_area.y * 0.8 / max(u_area.x, 1.0);
    float chevron = fract((along - across * spacing * 0.5) / spacing - time * 1.6);

    inside = (1.0 - smoothstep(limit - 0.1, limit, across)) * smoothstep(0.0, 0.05, along);
    edge = smoothstep(limit - 0.35, limit - 0.05, across) * inside;
    marks = smoothstep(0.0, 0.1, chevron) * (1.0 - smoothstep(0.32, 0.42, chevron)) * inside;
    filled = 1.0 - smoothstep(u_progress - 0.02, u_progress, along);
    front = (1.0 - smoothstep(0.0, 0.025, abs(along - u_progress))) * inside;
  }

  float pulse = 0.78 + 0.22 * sin(time * mix(5.0, 20.0, u_progress));
  float alpha = (inside * (0.12 + 0.2 * filled) + marks * (0.32 + 0.35 * filled) + edge * 0.6 + front * 0.7) * pulse * u_opacity;
  vec3 color = mix(u_tone.rgb, vec3(1.0, 0.86, 0.7), clamp(front * 0.7 + marks * 0.2, 0.0, 1.0));

  fragColor = vec4(color * clamp(alpha, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
}
`;

/**
 * Ground on fire: tongues of flame licking up off a ragged patch, over charred, glowing ground.
 */
const FIRE = `${HEADER}
float puff(vec2 at) {
  vec2 cell = floor(at);
  vec2 inside = fract(at);
  vec2 ease = inside * inside * (3.0 - 2.0 * inside);
  float a = hash(dot(cell, vec2(12.9898, 78.233)));
  float b = hash(dot(cell + vec2(1.0, 0.0), vec2(12.9898, 78.233)));
  float c = hash(dot(cell + vec2(0.0, 1.0), vec2(12.9898, 78.233)));
  float d = hash(dot(cell + vec2(1.0, 1.0), vec2(12.9898, 78.233)));

  return mix(mix(a, b, ease.x), mix(c, d, ease.x), ease.y);
}

void main() {
  vec2 point = v_uv * 2.0 - 1.0;
  float distance = length(point);
  float time = u_time_ms / 1000.0;
  // The flames climb, which is up the screen.
  vec2 drift = vec2(point.x * 4.0, point.y * 3.0 + time * 2.6);
  float flicker = puff(drift) * 0.6 + puff(drift * 2.1 + 7.0) * 0.4;
  float heat = (1.0 - distance) * 1.25 + (flicker - 0.5) * 1.1;

  if (heat <= 0.0 || distance > 1.0) {
    discard;
  }

  vec3 color = mix(vec3(0.35, 0.05, 0.0), vec3(1.0, 0.42, 0.05), smoothstep(0.05, 0.45, heat));
  color = mix(color, vec3(1.0, 0.9, 0.5), smoothstep(0.55, 1.05, heat));
  float alpha = smoothstep(0.0, 0.3, heat) * 0.9 * u_opacity;

  fragColor = vec4(color * alpha, alpha);
}
`;

/**
 * A pool of acid: a wobbling edge, a bright rim, and bubbles that swell and pop.
 */
const ACID = `${HEADER}
void main() {
  vec2 point = v_uv * 2.0 - 1.0;
  float distance = length(point);
  float time = u_time_ms / 1000.0;
  float angle = atan(point.y, point.x);
  float edge = 0.86 + 0.06 * sin(angle * 5.0 + time * 1.3) + 0.04 * sin(angle * 9.0 - time * 2.1);

  if (distance > edge) {
    discard;
  }

  float rim = smoothstep(edge - 0.18, edge, distance);
  vec2 grid = point * 3.5 + vec2(0.0, time * 0.25);
  vec2 cell = fract(grid) - 0.5;
  float seed = hash(dot(floor(grid), vec2(12.9898, 78.233)));
  float phase = fract(time * 0.7 + seed);
  float bubble = step(0.45, seed) * (1.0 - phase) * (1.0 - smoothstep(0.2 * phase, 0.2 * phase + 0.05, length(cell)));
  vec3 color = mix(vec3(0.16, 0.42, 0.05), vec3(0.7, 1.0, 0.4), clamp(rim * 0.55 + bubble, 0.0, 1.0));
  float alpha = (0.5 + 0.3 * rim + 0.35 * bubble) * (1.0 - smoothstep(edge - 0.04, edge, distance)) * u_opacity;

  fragColor = vec4(color * alpha, alpha);
}
`;

/**
 * An electrified floor: jagged arcs that jump to new paths several times a second, with a blue
 * haze. Arcs run along the floor's longer side. The floor's size is the quad's own, \`u_size\`, so
 * every floor shares one material whatever its size.
 */
const ELECTRIC = `${HEADER}
uniform vec2 u_size;

void main() {
  bool tall = u_size.y > u_size.x;
  vec2 point = tall ? vec2(v_uv.y, v_uv.x) : v_uv;
  vec2 size = tall ? u_size.yx : u_size;
  float tick = floor(u_time_ms / 70.0);
  float glow = 0.0;

  for (int arc = 0; arc < 4; arc++) {
    float index = float(arc);
    float along = point.x * size.x / 10.0;
    float base = 0.15 + 0.7 * hash(tick * 1.7 + index * 13.1);
    float wiggle = (hash(floor(along) + tick * 3.3 + index * 7.0) - 0.5) * 18.0 / size.y;
    float next = (hash(floor(along) + 1.0 + tick * 3.3 + index * 7.0) - 0.5) * 18.0 / size.y;
    float path = base + mix(wiggle, next, fract(along));
    float distance = abs(point.y - path) * size.y;

    glow += 1.2 / (distance * distance + 1.5);
  }

  vec3 color = mix(vec3(0.3, 0.6, 1.0), vec3(0.92, 0.97, 1.0), clamp(glow - 0.4, 0.0, 1.0));
  float alpha = clamp(glow * 0.6 + 0.08, 0.0, 1.0) * u_opacity;

  fragColor = vec4(color * alpha, alpha);
}
`;

/**
 * The light around something to buy: a soft pulsing pool of light on the ground at the bottom of
 * the quad, a ring that spreads out of it, and motes drifting up through the rest.
 */
const GLOW = `${HEADER}
uniform vec4 u_tone;

void main() {
  float time = u_time_ms / 1000.0;
  vec2 ground = (v_uv - vec2(0.5, 0.78)) * vec2(2.0, 4.0);
  float distance = length(ground);
  float pulse = 0.85 + 0.15 * sin(time * 2.4);
  float pool = pow(max(0.0, 1.0 - distance), 1.5) * 0.95 * pulse;
  float spread = fract(time * 0.45);
  float ring = (1.0 - smoothstep(0.0, 0.06, abs(distance - spread))) * (1.0 - spread) * 0.6;
  float motes = 0.0;

  for (int mote = 0; mote < 9; mote++) {
    float index = float(mote);
    float speed = 0.18 + hash(index * 7.7) * 0.22;
    float life = fract(time * speed + hash(index * 1.3));
    vec2 at = vec2(0.22 + 0.56 * hash(index * 3.1) + 0.04 * sin(time * 2.0 + index), 0.8 - life * 0.75);

    motes += (1.0 - smoothstep(0.0, 0.018, length((v_uv - at) * vec2(1.0, 1.5)))) * sin(life * 3.14159);
  }

  float alpha = clamp(pool + ring + motes * 0.9, 0.0, 1.0) * u_opacity;

  fragColor = vec4(mix(u_tone.rgb, vec3(1.0), motes * 0.5) * alpha, alpha);
}
`;

/**
 * A ring of pressure rushing out from a blast's center, thinning as it goes, with a faint haze
 * inside. \`u_progress\` runs from 0 to 1 over its life.
 */
const SHOCKWAVE = `${HEADER}
uniform float u_progress;
uniform vec4 u_tone;

void main() {
  vec2 point = v_uv * 2.0 - 1.0;
  float distance = length(point);
  float radius = mix(0.15, 1.0, sqrt(u_progress));
  float width = mix(0.22, 0.05, u_progress);
  float ring = smoothstep(width, 0.0, abs(distance - radius));
  float haze = smoothstep(radius, 0.0, distance) * 0.3;
  float alpha = (ring + haze) * (1.0 - u_progress) * u_opacity;

  fragColor = vec4(u_tone.rgb * alpha, alpha);
}
`;

/**
 * A highlight for whatever the player can use: a band around the graphic's edge, just outside it,
 * in a soft pulse, so the thing keeps its size. The material leaves room around the graphic for
 * it. \`u_strength\` fades it in and out, the band widening as it appears.
 */
const OUTLINE = `${HEADER}
uniform sampler2D u_graphic;
uniform vec2 u_graphic_resolution;
uniform vec4 u_tone;
uniform float u_strength;
// The sprite's own tint, which materials don't apply.
uniform vec4 u_tint;

void main() {
  vec4 color = texture(u_graphic, v_uv) * u_tint;
  float shown = smoothstep(0.0, 1.0, u_strength);
  vec2 texel = 1.0 / u_graphic_resolution * mix(0.4, 1.0, shown);
  float near = 0.0;

  // Two rings of samples find the graphic from just outside it, so the band is solid rather than
  // a hairline.
  for (int ring = 1; ring <= 2; ring++) {
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 0.5235988;

      near = max(near, texture(u_graphic, v_uv + vec2(cos(angle), sin(angle)) * texel * 2.5 * float(ring)).a);
    }
  }

  float band = near * (0.8 + 0.2 * sin(u_time_ms / 170.0)) * shown;

  // Colors arrive premultiplied; the band lies under the graphic.
  fragColor = (color + vec4(u_tone.rgb, 1.0) * band * (1.0 - color.a)) * u_opacity;
}
`;

/**
 * A character struck: its body washed toward white for an instant. Only solid pixels whiten, so
 * the see-through ground shadow baked under it stays dark. Colors arrive premultiplied, so white
 * is the image's own alpha.
 */
const HIT_FLASH = `${HEADER}
uniform sampler2D u_graphic;

void main() {
  vec4 color = texture(u_graphic, v_uv);
  float body = smoothstep(0.65, 0.95, color.a);

  fragColor = vec4(mix(color.rgb, vec3(color.a), 0.8 * body), color.a) * u_opacity;
}
`;

/**
 * Every shader, by name.
 */
/**
 * A character moving too fast to hold together: its red pulled one way along \`u_split\` and its
 * blue the other, in the graphic's own pixels, the color fringes trailing its outline.
 */
const CHROMA = `${HEADER}
uniform sampler2D u_graphic;
uniform vec2 u_graphic_resolution;
uniform vec2 u_split;

void main() {
  vec2 shift = u_split / u_graphic_resolution;
  vec4 color = texture(u_graphic, v_uv);
  vec4 red = texture(u_graphic, v_uv - shift);
  vec4 blue = texture(u_graphic, v_uv + shift);

  // Colors arrive premultiplied, so each split channel carries its own coverage.
  fragColor = vec4(red.r, color.g, blue.b, max(color.a, max(red.a, blue.a))) * u_opacity;
}
`;

const SHADERS = { hazard: HAZARD, acid: ACID, fire: FIRE, electric: ELECTRIC, glow: GLOW, shockwave: SHOCKWAVE, outline: OUTLINE, hitFlash: HIT_FLASH, chroma: CHROMA } as const;

/**
 * The shaders the effects draw with.
 */
export type TShader = keyof typeof SHADERS;

/**
 * Room around the graphic, in its own pixels, for shaders that paint past its edge.
 */
const ROOM: Partial<Readonly<Record<TShader, number>>> = { outline: 6, chroma: 12 };

/**
 * Copies a graphic as it is: the pass that draws it into a larger frame, leaving room around it.
 */
const COPY = glsl`#pragma excalibur premultiply(off)
in vec2 v_uv;
uniform sampler2D u_image;
out vec4 fragColor;

void main() {
  fragColor = texture(u_image, v_uv);
}`;

/**
 * Builds a shader material for a scene's engine, or nothing without WebGL. Each actor whose look
 * differs, such as its color or progress, needs a material of its own.
 *
 * @param scene The scene, whose engine draws it
 * @param shader Which shader
 * @param uniforms Its starting values
 * @returns The material, or `null` without WebGL
 */
export function shaderMaterial(scene: Scene, shader: TShader, uniforms: UniformDictionary = {}): TNullable<Material> {
  const context = scene.engine.graphicsContext;

  if (!(context instanceof ExcaliburGraphicsContextWebGL)) {
    return null;
  }

  const padding = ROOM[shader] ?? 0;
  // Room around the graphic takes a pass that draws it there first.
  const room = padding > 0 ? { passes: [new ShaderPass({ graphicsContext: context, name: `${shader} room`, fragmentSource: COPY })], padding } : {};

  return context.createMaterial({ name: shader, fragmentSource: SHADERS[shader], uniforms, ...room });
}

/**
 * Sets a tone uniform, for shaders tinted per actor.
 *
 * @param material The material, if any
 * @param tone The color
 */
export function setTone(material: TNullable<Material>, tone: Color): void {
  if (material) {
    material.uniforms.u_tone = tone;
  }
}

/**
 * Draws a shader on an actor over a plain quad: the shader paints everything, the quad only sets
 * how much ground it covers.
 *
 * @param actor The actor
 * @param material The shader's material
 * @param width How wide the quad is
 * @param height How tall the quad is
 */
export function useShader(actor: Actor, material: Material, width: number, height: number): void {
  actor.graphics.use(new Rectangle({ width, height, color: Color.White }));
  actor.graphics.material = material;
}
