/**
 * The start every shader shares: its version, precision, the quad's coordinates from 0 to 1, the
 * engine's clock and opacity, the quad's size in world units, a sheet of noise for those that take one,
 * and a small hash. Precision is high, since phones' medium can't count the milliseconds of a run.
 */
export const HEADER = `#version 300 es
precision highp float;

in vec2 v_uv;
uniform float u_time_ms;
uniform float u_opacity;
uniform vec2 u_size;
uniform sampler2D u_noise;
out vec4 fragColor;

float hash(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}
`;
