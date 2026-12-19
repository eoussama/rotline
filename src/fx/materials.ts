import type { TNullable } from "@eoussama/core";
import type { Actor, Material, Scene, UniformDictionary } from "excalibur";

import { Color, ExcaliburGraphicsContextWebGL, Rectangle } from "excalibur";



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
 * A danger zone: stripes that crawl toward the danger, a bright rim, and a fill that grows as the
 * move comes. A lane runs along its length from \`v_uv.x\` 0 to 1; a ring fills from its middle.
 */
const HAZARD = `${HEADER}
uniform float u_progress;
uniform float u_ring;
uniform vec4 u_tone;

void main() {
  float time = u_time_ms / 1000.0;
  float rim;
  float fill;
  float stripe;

  if (u_ring > 0.5) {
    vec2 point = v_uv * 2.0 - 1.0;
    float distance = length(point);

    if (distance > 1.0) {
      discard;
    }

    rim = smoothstep(0.86, 0.97, distance) * (1.0 - smoothstep(0.97, 1.0, distance));
    fill = 1.0 - smoothstep(u_progress - 0.04, u_progress, distance);
    stripe = step(0.5, fract(distance * 5.0 + time * 1.6));
  }
  else {
    rim = max(1.0 - smoothstep(0.0, 0.16, v_uv.y), smoothstep(0.84, 1.0, v_uv.y));
    fill = 1.0 - smoothstep(u_progress - 0.03, u_progress, v_uv.x);
    stripe = step(0.5, fract(v_uv.x * 9.0 - abs(v_uv.y - 0.5) * 3.0 - time * 2.4));
  }

  float alpha = ((0.12 + 0.2 * stripe) * (0.45 + 0.55 * fill) + rim * 0.75) * u_opacity;

  fragColor = vec4(u_tone.rgb * alpha, alpha);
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
 * haze. Arcs run along the floor's longer side.
 */
const ELECTRIC = `${HEADER}
uniform vec2 u_area;

void main() {
  bool tall = u_area.y > u_area.x;
  vec2 point = tall ? vec2(v_uv.y, v_uv.x) : v_uv;
  vec2 size = tall ? u_area.yx : u_area;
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
 * A highlight for whatever the player can use: the graphic's own edge, a few pixels in,
 * recolored in a soft pulse. It stays inside the image, so it's never cut off at its bounds.
 */
const OUTLINE = `${HEADER}
uniform sampler2D u_graphic;
uniform vec2 u_graphic_resolution;
uniform vec4 u_tone;

float alphaAt(vec2 uv) {
  return uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ? 0.0 : texture(u_graphic, uv).a;
}

void main() {
  vec4 color = texture(u_graphic, v_uv);
  vec2 texel = 1.0 / u_graphic_resolution;
  float least = 1.0;

  // Two rings of samples, so the band is solid rather than a hairline.
  for (int ring = 1; ring <= 2; ring++) {
    for (int i = 0; i < 8; i++) {
      float angle = float(i) * 0.7853982;

      least = min(least, alphaAt(v_uv + vec2(cos(angle), sin(angle)) * texel * 2.5 * float(ring)));
    }
  }

  float edge = color.a * (1.0 - least) * (0.8 + 0.2 * sin(u_time_ms / 170.0));

  // Colors arrive premultiplied, so the tone is too.
  fragColor = vec4(mix(color.rgb, u_tone.rgb * color.a, edge), color.a) * u_opacity;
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
const SHADERS = { hazard: HAZARD, acid: ACID, electric: ELECTRIC, glow: GLOW, shockwave: SHOCKWAVE, outline: OUTLINE, hitFlash: HIT_FLASH } as const;

/**
 * The shaders the effects draw with.
 */
export type TShader = keyof typeof SHADERS;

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

  return context instanceof ExcaliburGraphicsContextWebGL ? context.createMaterial({ name: shader, fragmentSource: SHADERS[shader], uniforms }) : null;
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
