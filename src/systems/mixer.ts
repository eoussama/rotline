import type { TNullable } from "@eoussama/core";
import type { TSoundId } from "../content/sounds";
import type { TMood, TMusicLevels } from "../core/mix";
import type { TRandom } from "../core/random";

import { isDefined, tryCatch } from "@eoussama/core";

import { MUSIC, SOUNDS } from "../content/sounds";
import { crossfade, loudness, SILENT, voiceAllowed } from "../core/mix";
import { SETTINGS } from "../settings";



/**
 * Page events that count as the player's gesture, which browsers require before sound can start.
 */
const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchend"] as const;

/**
 * Where sound files live, relative to the page.
 */
const AUDIO_FOLDER = `${import.meta.env.BASE_URL}audio/`;

/**
 * A sound's copies playing now, and when the last one started.
 */
interface TVoices {
  playing: number;
  lastStarted: number;
}

/**
 * The audio graph, built on the first gesture.
 */
interface TGraph {
  readonly context: AudioContext;
  readonly effects: GainNode;
  readonly music: GainNode;
  readonly tracks: Readonly<Record<TMood, GainNode>>;
}

/**
 * Plays sound effects and the music. Effects and music each have a volume; the music crossfades
 * between a calm and a tense track. Sounds play only once their files are loaded, and a sound
 * without a file, or whose file fails to load, stays silent.
 */
export class Mixer {
  readonly #random: TRandom;
  readonly #buffers = new Map<string, AudioBuffer>();
  readonly #voices = new Map<TSoundId, TVoices>();
  #graph: TNullable<TGraph> = null;
  #levels: TMusicLevels = SILENT;
  #musicVolume = 0;
  #effectsVolume = 0;

  /**
   * Waits for the player's first gesture to start sound.
   *
   * @param random The random generator that picks among a sound's files and varies its pitch
   */
  constructor(random: TRandom) {
    this.#random = random;

    const unlock = (): void => {
      this.#unlock();

      for (const type of UNLOCK_EVENTS) {
        window.removeEventListener(type, unlock, true);
      }
    };

    for (const type of UNLOCK_EVENTS) {
      window.addEventListener(type, unlock, true);
    }
  }

  /**
   * Sets the volumes.
   *
   * @param music The music volume, from 0 to 1
   * @param effects The effects volume, from 0 to 1
   */
  setVolumes(music: number, effects: number): void {
    this.#musicVolume = music;
    this.#effectsVolume = effects;

    if (isDefined(this.#graph)) {
      this.#graph.music.gain.value = loudness(music);
      this.#graph.effects.gain.value = loudness(effects);
    }
  }

  /**
   * Plays a sound effect, unless it is playing too often already or has no file.
   *
   * @param id The sound
   * @param volume Scales its loudness, such as for distant sounds
   */
  play(id: TSoundId, volume = 1): void {
    const graph = this.#graph;
    const sound = SOUNDS[id];
    const file = sound.files[Math.floor(this.#random() * sound.files.length)];
    const buffer = isDefined(file) ? this.#buffers.get(file) : undefined;

    if (!isDefined(graph) || !isDefined(buffer) || this.#effectsVolume === 0) {
      return;
    }

    const now = graph.context.currentTime;
    const voices = this.#voices.get(id) ?? { playing: 0, lastStarted: -Infinity };

    if (!voiceAllowed(voices.playing, voices.lastStarted, now, sound)) {
      return;
    }

    const source = graph.context.createBufferSource();
    const gain = graph.context.createGain();

    source.buffer = buffer;
    source.playbackRate.value = 1 + (this.#random() * 2 - 1) * sound.pitchSpread;
    gain.gain.value = sound.volume * volume;
    source.connect(gain).connect(graph.effects);
    source.addEventListener("ended", () => {
      voices.playing--;
      gain.disconnect();
    });
    voices.playing++;
    voices.lastStarted = now;
    this.#voices.set(id, voices);
    source.start();
  }

  /**
   * Crossfades the music toward a mood. Runs on real time, so it keeps going while paused.
   *
   * @param mood The mood to play
   * @param seconds The real time passed
   */
  update(mood: TMood, seconds: number): void {
    const graph = this.#graph;

    if (!isDefined(graph)) {
      return;
    }

    this.#levels = crossfade(this.#levels, mood, seconds, SETTINGS.audio.fadeSeconds);
    graph.tracks.calm.gain.value = this.#levels.calm;
    graph.tracks.tense.gain.value = this.#levels.tense;
  }

  /**
   * Builds the audio graph and starts loading every file, on the player's first gesture.
   */
  #unlock(): void {
    if (isDefined(this.#graph)) {
      return;
    }

    const context = new AudioContext();
    const bus = (): GainNode => {
      const gain = context.createGain();

      gain.connect(context.destination);

      return gain;
    };
    const music = bus();
    const track = (): GainNode => {
      const gain = context.createGain();

      gain.gain.value = 0;
      gain.connect(music);

      return gain;
    };

    this.#graph = { context, effects: bus(), music, tracks: { calm: track(), tense: track() } };
    this.setVolumes(this.#musicVolume, this.#effectsVolume);
    void context.resume();
    // Fall silent while the game can't be seen, such as in another tab.
    document.addEventListener("visibilitychange", () => void (document.hidden ? context.suspend() : context.resume()));

    for (const file of new Set(Object.values(SOUNDS).flatMap(sound => sound.files))) {
      void this.#load(context, file);
    }

    for (const [mood, file] of Object.entries(MUSIC) as [TMood, TNullable<string>][]) {
      if (isDefined(file)) {
        this.#startTrack(context, this.#graph, mood, file);
      }
    }
  }

  /**
   * Loads and decodes a sound file. A file that fails to load is left out, and its sound stays silent.
   *
   * @param context The audio context
   * @param file The file, under the audio folder
   * @returns When it has loaded, or failed to
   */
  async #load(context: AudioContext, file: string): Promise<void> {
    const [error, buffer] = await tryCatch((async () => {
      const response = await fetch(`${AUDIO_FOLDER}${file}`);

      if (!response.ok) {
        throw new Error(`${file} answered ${response.status}`);
      }

      return context.decodeAudioData(await response.arrayBuffer());
    })());

    if (error || !isDefined(buffer)) {
      console.warn(`The sound ${file} could not be loaded.`, error);

      return;
    }

    this.#buffers.set(file, buffer);
  }

  /**
   * Streams a mood's music on a loop, silent until its mood fades it in. Tracks are long, so they
   * stream rather than decode whole into memory as effects do.
   *
   * @param context The audio context
   * @param graph The audio graph
   * @param mood The mood
   * @param file The track, under the audio folder
   */
  #startTrack(context: AudioContext, graph: TGraph, mood: TMood, file: string): void {
    const track = new Audio(`${AUDIO_FOLDER}${file}`);

    track.loop = true;
    context.createMediaElementSource(track).connect(graph.tracks[mood]);
    void track.play().catch((error: unknown) => console.warn(`The music ${file} could not be played.`, error));
  }
}
