import type { TNullable } from "@eoussama/core";
import type { Actor, ImageSource, Material, Scene, UniformDictionary } from "excalibur";

import { Color, ExcaliburGraphicsContextWebGL, Rectangle } from "excalibur";

import { GROUND_SHADERS } from "./ground-shaders";
import { noiseSheet } from "./noise";
import { giveRoom } from "./roomy-materials";
import { HEADER } from "./shader-header";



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
 * An electrified floor: jagged arcs that jump to new paths several times a second, with a blue
 * haze. Arcs run along the floor's longer side. The floor's size is the quad's own, \`u_size\`, so
 * every floor shares one material whatever its size.
 */
const ELECTRIC = `${HEADER}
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
 * Reads the graphic for shaders that paint past its edge or have to soften it: fading over the last of
 * its own pixels into nothing beyond, where its sheet has other frames. `u_within` is where it lies on
 * the sheet, which the renderer gives.
 */
const GRAPHIC = `
uniform sampler2D u_graphic;
uniform vec2 u_graphic_resolution;
uniform vec4 u_within;

vec4 graphicAt(vec2 at) {
  vec2 pixel = at * u_graphic_resolution;
  vec2 first = u_within.xy * u_graphic_resolution;
  vec2 last = u_within.zw * u_graphic_resolution;
  vec2 inside = clamp(min(pixel - first, last - pixel) + 0.5, 0.0, 1.0);

  return texture(u_graphic, clamp(pixel, first + 0.5, last - 0.5) / u_graphic_resolution) * inside.x * inside.y;
}
`;

/**
 * A highlight for whatever the player can use: a band around the graphic's edge, just outside it,
 * in a soft pulse, so the thing keeps its size. The material leaves room around the graphic for
 * it. \`u_strength\` fades it in and out, the band widening as it appears.
 */
const OUTLINE = `${HEADER}${GRAPHIC}
uniform vec4 u_tone;
uniform float u_strength;
// The sprite's own tint, which materials don't apply.
uniform vec4 u_tint;

void main() {
  vec4 color = graphicAt(v_uv) * u_tint;
  float shown = smoothstep(0.0, 1.0, u_strength);
  vec2 texel = 1.0 / u_graphic_resolution * mix(0.4, 1.0, shown);
  float near = 0.0;

  // Two rings of samples find the graphic from just outside it, so the band is solid rather than
  // a hairline.
  for (int ring = 1; ring <= 2; ring++) {
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 0.5235988;

      near = max(near, graphicAt(v_uv + vec2(cos(angle), sin(angle)) * texel * 2.5 * float(ring)).a);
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
const HIT_FLASH = `${HEADER}${GRAPHIC}
void main() {
  vec4 color = graphicAt(v_uv);
  float body = smoothstep(0.65, 0.95, color.a);

  fragColor = vec4(mix(color.rgb, vec3(color.a), 0.8 * body), color.a) * u_opacity;
}
`;

/**
 * A character moving too fast to hold together: its red pulled one way along \`u_split\` and its
 * blue the other, in the graphic's own pixels, the color fringes trailing its outline.
 */
const CHROMA = `${HEADER}${GRAPHIC}
uniform vec2 u_split;

void main() {
  vec2 shift = u_split / u_graphic_resolution;
  vec4 color = graphicAt(v_uv);
  vec4 red = graphicAt(v_uv - shift);
  vec4 blue = graphicAt(v_uv + shift);

  // Colors arrive premultiplied, so each split channel carries its own coverage.
  fragColor = vec4(red.r, color.g, blue.b, max(color.a, max(red.a, blue.a))) * u_opacity;
}
`;

/**
 * Something burned out: charred, with a little of its color left, as the town's own wrecks are baked. Each step is a
 * filter those are drawn with: most of its gray, some sepia, far darker, a little more contrast.
 */
const CHARRED = `${HEADER}${GRAPHIC}
void main() {
  vec4 color = graphicAt(v_uv);
  vec3 burnt = color.rgb / max(color.a, 0.001);

  burnt = clamp(mix(vec3(dot(burnt, vec3(0.2126, 0.7152, 0.0722))), burnt, 0.25), 0.0, 1.0);
  burnt = clamp(mix(burnt, vec3(dot(burnt, vec3(0.393, 0.769, 0.189)), dot(burnt, vec3(0.349, 0.686, 0.168)), dot(burnt, vec3(0.272, 0.534, 0.131))), 0.35), 0.0, 1.0);
  burnt = clamp((burnt * 0.42 - 0.5) * 1.15 + 0.5, 0.0, 1.0);

  // Colors arrive premultiplied, and leave so.
  fragColor = vec4(burnt * color.a, color.a) * u_opacity;
}
`;

/**
 * Every shader, by name.
 */
const SHADERS = { ...GROUND_SHADERS, hazard: HAZARD, electric: ELECTRIC, glow: GLOW, shockwave: SHOCKWAVE, outline: OUTLINE, hitFlash: HIT_FLASH, chroma: CHROMA, charred: CHARRED } as const;

/**
 * The shaders the effects draw with.
 */
export type TShader = keyof typeof SHADERS;

/**
 * Room around the graphic, in its own pixels, for shaders that paint past its edge or soften it.
 */
const ROOM: Partial<Readonly<Record<TShader, number>>> = { outline: 6, chroma: 12, hitFlash: 1, charred: 1 };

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

  const images: Record<string, ImageSource> = shader in GROUND_SHADERS ? { u_noise: noiseSheet() } : {};

  const material = context.createMaterial({ name: shader, fragmentSource: SHADERS[shader], uniforms, images });

  giveRoom(material, ROOM[shader] ?? 0);

  // The engine would look through the whole shader for these every time it draws with it.
  const { isUsingScreenTexture, isUsingOriginalTexture } = material;

  return Object.defineProperties(material, { isUsingScreenTexture: { value: isUsingScreenTexture }, isUsingOriginalTexture: { value: isUsingOriginalTexture } });
}

/**
 * Where to draw what mustn't be seen, in world units: far off any town.
 */
const OUT_OF_SIGHT = -1e6;

/**
 * Readies every shader ahead of time, one a frame: compiled, and drawn with once out of sight, since the
 * graphics card only finishes a shader as it first draws with it. Otherwise the game would stop for that
 * the first time each effect shows.
 *
 * @param scene The scene, whose engine draws them
 * @returns When they're all ready
 */
export async function warmShaders(scene: Scene): Promise<void> {
  const speck = new Rectangle({ width: 1, height: 1, color: Color.White });

  for (const shader of Object.keys(SHADERS) as TShader[]) {
    await new Promise(requestAnimationFrame);

    const material = shaderMaterial(scene, shader);

    if (!material) {
      return;
    }

    scene.once("postdraw", ({ ctx }) => {
      ctx.save();
      ctx.material = material;
      speck.draw(ctx, OUT_OF_SIGHT, OUT_OF_SIGHT);
      ctx.restore();
    });
  }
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
 * The quads shaders are drawn on, by their size: each takes a canvas of its own, so those alike share one.
 */
const quads = new Map<string, Rectangle>();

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
  const size = `${width}x${height}`;
  const quad = quads.get(size) ?? new Rectangle({ width, height, color: Color.White });

  quads.set(size, quad);
  actor.graphics.use(quad);
  actor.graphics.material = material;
}
