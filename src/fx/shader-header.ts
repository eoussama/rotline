/**
 * The start every shader shares: its version, precision, the quad's coordinates from 0 to 1, the
 * world's clock, the engine's opacity, the quad's size in world units, a sheet of noise for those that take one,
 * and a small hash. Precision is high, since phones' medium can't count the milliseconds of a run. The
 * hash counts in whole numbers, since a sine's last digits differ from one draw to the next on some
 * graphics cards, and pools would jump to other shapes for a frame.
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
  uint roll = uint(int(floor(n * 4096.0 + 0.5)));
  roll = (roll ^ 61u) ^ (roll >> 16);
  roll *= 9u;
  roll ^= roll >> 4;
  roll *= 0x27d4eb2du;
  roll ^= roll >> 15;
  return float(roll >> 8) / 16777216.0;
}
`;
