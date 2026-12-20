/**
 * The music's mood: calm between rounds and in menus, tense while fighting.
 */
export type TMood = "calm" | "tense";

/**
 * How loud each mood's track plays, from 0 to 1, as they crossfade.
 */
export type TMusicLevels = Readonly<Record<TMood, number>>;

/**
 * Both tracks silent, before any music starts.
 */
export const SILENT: TMusicLevels = { calm: 0, tense: 0 };

/**
 * Picks the music's mood.
 *
 * @param fighting Whether a round is being fought, rather than a break, a menu or the endless testing mode
 * @returns The mood
 */
export function musicMood(fighting: boolean): TMood {
  return fighting ? "tense" : "calm";
}

/**
 * Moves the tracks' levels toward the mood's: its track rises to full and the other falls silent,
 * each taking the fade's length to go all the way.
 *
 * @param levels The levels now
 * @param mood The mood to fade to
 * @param seconds The time passed
 * @param fadeSeconds How long a full fade takes
 * @returns The new levels
 */
export function crossfade(levels: TMusicLevels, mood: TMood, seconds: number, fadeSeconds: number): TMusicLevels {
  const step = fadeSeconds > 0 ? seconds / fadeSeconds : 1;
  const toward = (level: number, target: number): number => (level < target ? Math.min(target, level + step) : Math.max(target, level - step));

  return { calm: toward(levels.calm, mood === "calm" ? 1 : 0), tense: toward(levels.tense, mood === "tense" ? 1 : 0) };
}

/**
 * How the wind blows: its loudness, how much of that it swells and drops in gusts, and the
 * seconds a gust takes to come and go.
 */
export interface TGusts {
  readonly level: number;
  readonly gust: number;
  readonly gustSeconds: number;
}

/**
 * Gets the wind's loudness at a moment: two slow swells out of step with each other, so the gusts
 * never fall into an obvious rhythm. It stays between its level less the gust and its full level.
 *
 * @param time The seconds since the wind started
 * @param gusts How it blows
 * @returns Its loudness
 */
export function gustLevel(time: number, gusts: TGusts): number {
  const { level, gust, gustSeconds } = gusts;
  const swell = 0.5 + 0.3 * Math.sin((2 * Math.PI * time) / gustSeconds) + 0.2 * Math.sin((2 * Math.PI * time) / (gustSeconds * 0.37) + 1.3);

  return level * (1 - gust + gust * swell);
}

/**
 * Turns a volume setting into a gain. Ears hear loudness on a curve, so a slider at half sounds
 * about half as loud only when squared.
 *
 * @param volume The volume, from 0 to 1
 * @returns The gain, from 0 to 1
 */
export function loudness(volume: number): number {
  const clamped = Math.min(Math.max(volume, 0), 1);

  return clamped * clamped;
}

/**
 * Limits on how often a sound plays, so a hundred zombies hit at once don't make a hundred sounds.
 */
export interface TVoiceRules {
  /** The most copies playing at once */
  readonly maxVoices: number;
  /** The fewest seconds between two starts */
  readonly minGap: number;
  /** Whether a copy past the most cuts the oldest one short instead of staying silent, for sounds that must never drop, such as gunshots */
  readonly steal?: boolean;
}

/**
 * How a sound starts another copy: as well as those playing, in place of the oldest, or not at all.
 */
export type TVoiceStart = "play" | "steal" | "skip";

/**
 * Decides whether and how a sound starts another copy.
 *
 * @param playing How many copies are playing
 * @param lastStarted When the last copy started, in seconds
 * @param now The time now, in seconds
 * @param rules The sound's limits
 * @returns How it starts
 */
export function voiceStart(playing: number, lastStarted: number, now: number, rules: TVoiceRules): TVoiceStart {
  if (now - lastStarted < rules.minGap) {
    return "skip";
  }

  if (playing < rules.maxVoices) {
    return "play";
  }

  return rules.steal === true ? "steal" : "skip";
}

/**
 * Counts the footsteps taken over a stretch of walking: one every stride, carrying what's left
 * of a stride into the next stretch.
 *
 * @param carry How far into a stride the walker already is
 * @param moved How far it walked now
 * @param stride How long a stride is
 * @returns The steps taken, and how far into the next stride it is
 */
export function strides(carry: number, moved: number, stride: number): { readonly steps: number; readonly carry: number } {
  const walked = carry + moved;
  const steps = stride > 0 ? Math.floor(walked / stride) : 0;

  return { steps, carry: walked - steps * stride };
}

/**
 * How loud a sound is at a distance: full up close, fading to nothing at the edge of hearing.
 *
 * @param distance How far away it is
 * @param range How far it can be heard
 * @returns Its loudness, from 0 to 1
 */
export function falloff(distance: number, range: number): number {
  const near = Math.max(0, 1 - distance / range);

  return near * near;
}

/**
 * How a space echoes: its tail's length and fade, and the first echoes off nearby walls.
 */
export interface TEcho {
  /** How long the tail lasts, in seconds */
  readonly seconds: number;
  /** How fast the tail fades: higher is a smaller, drier space */
  readonly decay: number;
  /** When the first echoes off walls come back, in seconds, and how loud */
  readonly reflections: readonly { readonly at: number; readonly gain: number }[];
}

/**
 * Builds one channel of a space's impulse response: a few early echoes off walls, then a tail of
 * noise that fades and darkens as it goes, as high sounds die first.
 *
 * @param echo How the space echoes
 * @param rate Samples per second
 * @param random Noise from 0 up to 1
 * @returns The samples
 */
export function impulseResponse(echo: TEcho, rate: number, random: () => number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.max(1, Math.round(echo.seconds * rate)));
  let smoothed = 0;

  for (let index = 0; index < samples.length; index++) {
    const time = index / rate;
    // Smoothing grows with time, so the tail loses its highs as it fades.
    const smoothing = Math.min(0.92, time * 1.6);

    smoothed = smoothed * smoothing + (random() * 2 - 1) * (1 - smoothing);
    samples[index] = smoothed * Math.exp(-echo.decay * time);
  }

  for (const { at, gain } of echo.reflections) {
    const index = Math.round(at * rate);

    if (index < samples.length) {
      samples[index] = (samples[index] ?? 0) + gain;
    }
  }

  return samples;
}

/**
 * Sweeps between two frequencies by a share, evenly to the ear: halfway lands on the pitch midway
 * in octaves, not in hertz.
 *
 * @param share How far along, from 0 to 1
 * @param from The frequency at 0, in hertz
 * @param to The frequency at 1, in hertz
 * @returns The frequency
 */
export function sweep(share: number, from: number, to: number): number {
  const clamped = Math.min(Math.max(share, 0), 1);

  return from * (to / from) ** clamped;
}
