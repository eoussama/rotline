import type { TNullable } from "@eoussama/core";
import type { TSoundId } from "../content/sounds";
import type { TMood, TMusicLevels } from "../core/mix";
import type { TRandom } from "../core/random";

import { isDefined, tryCatch } from "@eoussama/core";

import { MUSIC, SOUNDS } from "../content/sounds";
import { crossfade, loudness, SILENT, voiceAllowed } from "../core/mix";
import { pickOne } from "../core/random";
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
 * A mood's music: its loudness in the crossfade, and the stream, once it is set up.
 */
interface TTrack {
  readonly gain: GainNode;
  readonly stream: TNullable<HTMLAudioElement>;
}

/**
 * The audio graph, built on the first gesture.
 */
interface TGraph {
  readonly context: AudioContext;
  readonly effects: GainNode;
  readonly music: GainNode;
  /** Each sound's own loudness, feeding the effects */
  readonly sounds: ReadonlyMap<TSoundId, GainNode>;
  readonly tracks: Readonly<Record<TMood, TTrack>>;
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
   * @param volume Scales its loudness, such as for far-off sounds
   */
  play(id: TSoundId, volume = 1): void {
    const graph = this.#graph;
    const output = graph?.sounds.get(id);

    if (!isDefined(graph) || !isDefined(output) || this.#effectsVolume === 0 || volume <= 0) {
      return;
    }

    const sound = SOUNDS[id];
    const now = graph.context.currentTime;
    const voices = this.#voices.get(id) ?? { playing: 0, lastStarted: -Infinity };
    const file = voiceAllowed(voices.playing, voices.lastStarted, now, sound) ? pickOne(sound.files, this.#random) : null;
    const buffer = isDefined(file) ? this.#buffers.get(file) : undefined;

    if (!isDefined(buffer)) {
      return;
    }

    const source = graph.context.createBufferSource();

    source.buffer = buffer;
    source.playbackRate.value = (sound.rate ?? 1) * (1 + (this.#random() * 2 - 1) * sound.pitchSpread);

    // A quieter play goes through a gain of its own; a full one straight to the sound's.
    const gain = volume < 1 ? graph.context.createGain() : null;

    if (gain) {
      gain.gain.value = volume;
      source.connect(gain).connect(output);
    }
    else {
      source.connect(output);
    }

    source.addEventListener("ended", () => {
      voices.playing--;
      gain?.disconnect();
    });
    voices.playing++;
    voices.lastStarted = now;
    this.#voices.set(id, voices);
    source.start();
  }

  /**
   * Crossfades the music toward a mood, streaming only the tracks that can be heard. Runs on real
   * time, so it keeps going while paused.
   *
   * @param mood The mood to play
   * @param seconds The real time passed
   */
  update(mood: TMood, seconds: number): void {
    const graph = this.#graph;
    const levels = crossfade(this.#levels, mood, seconds, SETTINGS.audio.fadeSeconds);

    if (!isDefined(graph) || (levels.calm === this.#levels.calm && levels.tense === this.#levels.tense)) {
      return;
    }

    this.#levels = levels;

    for (const [name, track] of Object.entries(graph.tracks) as [TMood, TTrack][]) {
      track.gain.gain.value = levels[name];

      // A silent track stops streaming until its mood comes back.
      if (levels[name] === 0) {
        track.stream?.pause();
      }
      else if (track.stream?.paused) {
        this.#resume(track.stream);
      }
    }
  }

  /**
   * Builds the audio graph and starts loading every file, on the player's first gesture.
   */
  #unlock(): void {
    if (isDefined(this.#graph)) {
      return;
    }

    const context = new AudioContext();
    const gain = (into: AudioNode, value: number): GainNode => {
      const node = context.createGain();

      node.gain.value = value;
      node.connect(into);

      return node;
    };
    const effects = gain(context.destination, 1);
    const music = gain(context.destination, 1);
    const track = (mood: TMood): TTrack => {
      const file = MUSIC[mood];
      const node = gain(music, 0);

      if (!isDefined(file)) {
        return { gain: node, stream: null };
      }

      // Tracks are long, so they stream rather than decode whole into memory as effects do.
      const stream = new Audio(`${AUDIO_FOLDER}${file}`);

      stream.loop = true;
      context.createMediaElementSource(stream).connect(node);

      return { gain: node, stream };
    };

    this.#graph = {
      context,
      effects,
      music,
      sounds: new Map((Object.keys(SOUNDS) as TSoundId[]).map(id => [id, gain(effects, SOUNDS[id].volume)])),
      tracks: { calm: track("calm"), tense: track("tense") },
    };
    this.setVolumes(this.#musicVolume, this.#effectsVolume);
    void context.resume();
    // Fall silent while the game can't be seen, such as in another tab.
    document.addEventListener("visibilitychange", () => void (document.hidden ? context.suspend() : context.resume()));

    for (const file of new Set(Object.values(SOUNDS).flatMap(sound => sound.files))) {
      void this.#load(context, file);
    }
  }

  /**
   * Streams a track again, warning if the browser can't play it, such as an OGG on an older iPhone.
   *
   * @param stream The track
   */
  #resume(stream: HTMLAudioElement): void {
    void tryCatch(stream.play()).then(([error]) => {
      if (error) {
        console.warn(`The music ${stream.src} could not be played.`, error);
      }
    });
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
}
