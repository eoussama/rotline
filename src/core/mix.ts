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
}

/**
 * Checks whether a sound may start another copy.
 *
 * @param playing How many copies are playing
 * @param lastStarted When the last copy started, in seconds
 * @param now The time now, in seconds
 * @param rules The sound's limits
 * @returns Whether it may play
 */
export function voiceAllowed(playing: number, lastStarted: number, now: number, rules: TVoiceRules): boolean {
  return playing < rules.maxVoices && now - lastStarted >= rules.minGap;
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
