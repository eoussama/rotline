/**
 * The weather's part of the grade: what each kind looks like, drawn over the town rather than the
 * screen, so it stays where it is as the camera moves. It counts on the grade's own clock, and on
 * these uniforms:
 *
 * - `u_frame`: the world the screen shows, as its left and top edges and its width and height
 * - `u_weather`: how hard rain, fog and ash show, and how bright lightning is, each from 0 to 1
 * - `u_air` and `u_airAmount`: the color the air gives everything, and how much of it
 */
export const WEATHER_GLSL = `
uniform vec4 u_frame;
uniform vec4 u_weather;
uniform vec3 u_air;
uniform float u_airAmount;

// A number from 0 to 1 that's always the same for a place.
float chance(vec2 at) {
  vec3 mixed = fract(vec3(at.xyx) * 0.1031);

  mixed += dot(mixed, mixed.yzx + 33.33);

  return fract((mixed.x + mixed.y) * mixed.z);
}

// Soft, cloudy noise.
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 along = fract(at);

  along = along * along * (3.0 - 2.0 * along);

  return mix(mix(chance(cell), chance(cell + vec2(1.0, 0.0)), along.x), mix(chance(cell + vec2(0.0, 1.0)), chance(cell + vec2(1.0, 1.0)), along.x), along.y);
}

// Rain: slanted streaks, each column of them at its own pace.
float streaks(vec2 world, vec2 size, float pace) {
  world.x += world.y * 0.17;

  vec2 cell = world / size;
  float column = floor(cell.x);

  cell.y -= u_clock * pace * (0.85 + 0.3 * chance(vec2(column, 3.0))) + chance(vec2(column, 9.0)) * 17.0;

  float falls = step(0.55, chance(vec2(column, floor(cell.y))));
  float along = fract(cell.y);

  return falls * smoothstep(0.1, 0.9, along) * smoothstep(1.0, 0.94, along) * smoothstep(0.9, 0.1, abs(fract(cell.x) - 0.5) * size.x);
}

// Drops landing: a ring that opens and fades, somewhere new each time.
float splashes(vec2 world) {
  const float apart = 24.0;
  vec2 cell = floor(world / apart);
  float beat = u_clock * 1.9 + chance(cell) * 9.0;
  float turn = floor(beat);
  float age = fract(beat);
  vec2 spot = (vec2(chance(cell + turn), chance(cell.yx + turn * 1.7)) * 0.6 + 0.2) * apart;
  float away = length((world - cell * apart - spot) * vec2(1.0, 1.6));

  return smoothstep(1.1, 0.1, abs(away - age * 4.5)) * (1.0 - age) * step(0.4, chance(cell + turn + 5.0));
}

// Ash: soft flecks sinking and swaying, how much of one is here and whether it still glows.
vec2 flecks(vec2 world, float apart, float pace) {
  world.x += sin(u_clock * 0.7 + world.y * 0.015) * 9.0;
  world -= vec2(0.4, 1.0) * u_clock * pace;

  vec2 cell = floor(world / apart);
  vec2 spot = (vec2(chance(cell), chance(cell + 17.0)) * 0.7 + 0.15) * apart;
  float size = 0.8 + 1.5 * chance(cell + 31.0);

  return vec2(smoothstep(size, size * 0.3, length(world - cell * apart - spot)) * step(0.35, chance(cell + 7.0)), step(0.8, chance(cell + 43.0)));
}

// Where a point of the screen is in the town.
vec2 townAt(vec2 at) {
  return u_frame.xy + vec2(at.x, 1.0 - at.y) * u_frame.zw;
}

// What hangs in the air under the lights: its color, and fog, thinner around the player.
vec3 weatherAir(vec3 tone, vec2 world, float away) {
  tone = mix(tone, tone * u_air * 1.12, u_airAmount);

  if (u_weather.y > 0.0) {
    float mist = cloud(world / 210.0 + vec2(u_clock * 0.05, u_clock * 0.02)) * 0.65 + cloud(world / 85.0 - u_clock * 0.045) * 0.35;

    tone = mix(tone, u_air * 0.74, u_weather.y * smoothstep(0.2, 0.8, mist) * (0.18 + 0.72 * smoothstep(0.1, 0.62, away)));
  }

  return tone;
}

// What a lamp's light does on its way: it glows in fog, and a little in rain and ash, and shines off
// the pools on wet ground.
vec3 weatherGlow(vec3 tone, vec2 world, vec3 light) {
  float thick = u_weather.y * 0.6 + u_weather.x * 0.07 + u_weather.z * 0.1;

  tone += light * thick * (0.55 + 0.45 * cloud(world / 46.0 - u_clock * 0.05)) * (1.0 - tone);

  if (u_weather.x > 0.0) {
    float pool = smoothstep(0.52, 0.66, cloud(world * vec2(0.045, 0.075)) * 0.7 + cloud(world * vec2(0.13, 0.21)) * 0.3);

    tone += light * pool * u_weather.x * 0.32 * (1.0 - tone);
  }

  return tone;
}

// What falls through the air, over everything, catching the light there.
vec3 weatherFall(vec3 tone, vec2 world, vec3 bright) {
  if (u_weather.x > 0.0) {
    float drops = streaks(world, vec2(6.0, 74.0), 9.5) * 0.65 + streaks(world * 1.35 + 40.0, vec2(5.0, 58.0), 7.5) * 0.35;

    tone += vec3(0.62, 0.74, 0.92) * (drops * 0.42 + splashes(world) * 0.3) * u_weather.x * bright;
  }

  if (u_weather.z > 0.0) {
    vec2 near = flecks(world, 46.0, 24.0);
    vec2 far = flecks(world * 1.6 + 90.0, 38.0, 17.0);

    tone = mix(tone, mix(vec3(0.62, 0.58, 0.55) * bright, vec3(1.0, 0.5, 0.16), near.y), near.x * 0.85 * u_weather.z);
    tone = mix(tone, mix(vec3(0.5, 0.47, 0.45) * bright, vec3(0.95, 0.42, 0.12), far.y), far.x * 0.6 * u_weather.z);
  }

  return tone;
}
`;
