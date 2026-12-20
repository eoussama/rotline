import type { TNullable } from "@eoussama/core";
import type { TSoundId } from "../content/sounds";
import type { TMood, TMusicLevels } from "../core/mix";
import type { TRandom } from "../core/random";

import { isDefined, tryCatch } from "@eoussama/core";

import { BED, MUSIC, SOUNDS } from "../content/sounds";
import { crossfade, gustLevel, impulseResponse, loudness, SILENT, voiceStart } from "../core/mix";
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
 * How long a copy cut short takes to fade out, in seconds, so it stops without a click.
 */
const CUT_FADE = 0.03;

/**
 * How the effects are squeezed before the speakers, so a pile of shots and blasts hits hard
 * without clipping.
 */
const COMPRESSOR = { threshold: -14, knee: 10, ratio: 4, attack: 0.003, release: 0.15 } as const;

/**
 * One copy of a sound playing, with its own loudness so it can be faded out.
 */
interface TVoice {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

/**
 * Cuts a copy of a sound short, fading it out quickly so it stops without a click.
 *
 * @param voice The copy
 * @param now The time now, in seconds
 */
function cut(voice: TVoice, now: number): void {
  voice.gain.gain.setTargetAtTime(0, now, CUT_FADE / 3);
  voice.source.stop(now + CUT_FADE);
}

/**
 * A sound's copies playing now, oldest first, and when the last one started.
 */
interface TVoices {
  readonly playing: TVoice[];
  lastStarted: number;
}

/**
 * How a stinger sounds: the root of its chord, how hard its boom lands, how loud its grit is, how
 * bright it starts and how dull it rings out, and the chord itself: each note's ratio to the root,
 * its waveform and its loudness.
 */
const STING = {
  root: 110,
  boom: 0.8,
  grit: 0.3,
  bright: 3400,
  dull: 420,
  chord: [
    { ratio: 1, type: "sawtooth", level: 0.16 },
    { ratio: 1.5, type: "triangle", level: 0.22 },
    { ratio: 2, type: "square", level: 0.07 },
    { ratio: 3.01, type: "triangle", level: 0.1 },
  ],
} as const satisfies { readonly chord: readonly { readonly ratio: number; readonly type: OscillatorType; readonly level: number }[]; readonly [key: string]: unknown };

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
  /** The wind's loudness, swelling and dropping in gusts */
  readonly bed: GainNode;
  /** Each sound's own loudness, feeding the effects, and the street's echo for those that echo */
  readonly sounds: ReadonlyMap<TSoundId, GainNode>;
  readonly tracks: Readonly<Record<TMood, TTrack>>;
}

/**
 * Plays sound effects and the ambiance: the music, the wind under it and far-off sounds of the
 * town. Effects and ambiance each have a volume; the music crossfades between a calm and a tense
 * track, and the wind gusts. Sounds play only once their files are loaded, and a sound
 * without a file, or whose file fails to load, stays silent.
 */
export class Mixer {
  readonly #random: TRandom;
  /** White noise for stingers' grit, made once */
  #noise: AudioBuffer | undefined;
  readonly #buffers = new Map<string, AudioBuffer>();
  readonly #voices = new Map<TSoundId, TVoices>();
  #graph: TNullable<TGraph> = null;
  #levels: TMusicLevels = SILENT;
  /** Seconds since sound started, which the wind's gusts follow */
  #clock = 0;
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
   * Plays a sound effect, unless it is playing too often already or has no file. A sound that
   * must never drop cuts its oldest copy short instead.
   *
   * @param id The sound
   * @param volume Scales its loudness, such as for far-off sounds
   * @param rate How fast it plays, as a share of its own rate: higher sounds higher
   */
  play(id: TSoundId, volume = 1, rate = 1): void {
    const graph = this.#graph;
    const output = graph?.sounds.get(id);
    const sound = SOUNDS[id];
    // Far-off sounds belong to the ambiance, so its volume governs them rather than the effects'.
    const governing = sound.distant ? this.#musicVolume : this.#effectsVolume;

    if (!isDefined(graph) || !isDefined(output) || governing === 0 || volume <= 0) {
      return;
    }

    const now = graph.context.currentTime;
    const voices = this.#voices.get(id) ?? { playing: [], lastStarted: -Infinity };
    const start = voiceStart(voices.playing.length, voices.lastStarted, now, sound);
    const file = start === "skip" ? null : pickOne(sound.files, this.#random);
    const buffer = isDefined(file) ? this.#buffers.get(file) : undefined;

    if (!isDefined(buffer)) {
      return;
    }

    const oldest = start === "steal" ? voices.playing.shift() : undefined;

    if (oldest) {
      cut(oldest, now);
    }

    if (isDefined(sound.thump)) {
      this.#thump(graph, sound.thump * sound.volume * volume, now);
    }

    const source = graph.context.createBufferSource();
    const gain = graph.context.createGain();
    const voice: TVoice = { source, gain };

    source.buffer = buffer;
    source.playbackRate.value = (sound.rate ?? 1) * rate * (1 + (this.#random() * 2 - 1) * sound.pitchSpread);
    gain.gain.value = volume;
    source.connect(gain);

    // Each far-off sound comes from somewhere off to one side.
    if (sound.distant) {
      const { spread } = SETTINGS.audio.distant;

      gain.connect(new StereoPannerNode(graph.context, { pan: (this.#random() * 2 - 1) * spread })).connect(output);
    }
    else {
      gain.connect(output);
    }
    source.addEventListener("ended", () => {
      const index = voices.playing.indexOf(voice);

      if (index !== -1) {
        voices.playing.splice(index, 1);
      }

      gain.disconnect();
    });
    voices.playing.push(voice);
    voices.lastStarted = now;
    this.#voices.set(id, voices);
    source.start();
  }

  /**
   * Stops every copy of a sound playing, fading each out quickly so it doesn't click.
   *
   * @param id The sound
   */
  stop(id: TSoundId): void {
    const voices = this.#voices.get(id);

    if (!isDefined(this.#graph) || !isDefined(voices)) {
      return;
    }

    for (const voice of voices.playing.splice(0)) {
      cut(voice, this.#graph.context.currentTime);
    }
  }

  /**
   * Crossfades the music toward a mood, streaming only the tracks that can be heard, and gusts
   * the wind. Runs on real time, so it keeps going while paused.
   *
   * @param mood The mood to play
   * @param seconds The real time passed
   */
  update(mood: TMood, seconds: number): void {
    const graph = this.#graph;
    const levels = crossfade(this.#levels, mood, seconds, SETTINGS.audio.fadeSeconds);

    if (!isDefined(graph)) {
      return;
    }

    this.#clock += seconds;
    graph.bed.gain.value = gustLevel(this.#clock, SETTINGS.audio.bed);

    if (levels.calm === this.#levels.calm && levels.tense === this.#levels.tense) {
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
    const compressor = new DynamicsCompressorNode(context, COMPRESSOR);
    const effects = gain(compressor, 1);
    const music = gain(context.destination, 1);
    // The street's echo comes back into the effects, so their volume governs it too.
    const echo = new ConvolverNode(context, { buffer: this.#echo(context) });
    // Far-off sounds come muffled, on the ambiance volume.
    const far = new BiquadFilterNode(context, { type: "lowpass", frequency: SETTINGS.audio.distant.muffle, Q: 0.5 });
    const sound = (id: TSoundId): GainNode => {
      const { volume, echo: send = 0, distant = false } = SOUNDS[id];
      const node = gain(distant ? far : effects, volume);

      if (send > 0) {
        node.connect(gain(echo, send));
      }

      return node;
    };

    compressor.connect(context.destination);
    far.connect(music);
    echo.connect(gain(effects, SETTINGS.audio.echoReturn));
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
      bed: gain(music, 0),
      sounds: new Map((Object.keys(SOUNDS) as TSoundId[]).map(id => [id, sound(id)])),
      tracks: { calm: track("calm"), tense: track("tense") },
    };
    this.setVolumes(this.#musicVolume, this.#effectsVolume);
    void context.resume();
    // Fall silent while the game can't be seen, such as in another tab.
    document.addEventListener("visibilitychange", () => void (document.hidden ? context.suspend() : context.resume()));

    for (const file of new Set(Object.values(SOUNDS).flatMap(sound => sound.files))) {
      void this.#load(context, file);
    }

    void this.#load(context, BED).then(() => this.#blow());
  }

  /**
   * Starts the wind, looping for good once its file has loaded. A file that failed leaves it still.
   */
  #blow(): void {
    const graph = this.#graph;
    const buffer = this.#buffers.get(BED);

    if (!isDefined(graph) || !isDefined(buffer)) {
      return;
    }

    const source = new AudioBufferSourceNode(graph.context, { buffer, loop: true });

    source.connect(graph.bed);
    source.start();
  }

  /**
   * Builds the street's echo, in stereo: each side's noise differs, so the tail feels wide.
   *
   * @param context The audio context
   * @returns The impulse response
   */
  #echo(context: AudioContext): AudioBuffer {
    const buffer = context.createBuffer(2, Math.round(SETTINGS.audio.echo.seconds * context.sampleRate), context.sampleRate);

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      buffer.copyToChannel(impulseResponse(SETTINGS.audio.echo, context.sampleRate, this.#random), channel);
    }

    return buffer;
  }

  /**
   * Hits a low thump under a heavy sound: a sine that drops in pitch and dies fast, felt more
   * than heard.
   *
   * @param graph The audio graph
   * @param strength How hard, from 0 to 1
   * @param now The time now, in seconds
   */
  #thump(graph: TGraph, strength: number, now: number): void {
    const { from, to, seconds } = SETTINGS.audio.thump;
    const oscillator = new OscillatorNode(graph.context, { frequency: from });
    const gain = new GainNode(graph.context, { gain: 0 });

    // Ramps need a starting point to ramp from, or some browsers jump straight to the end.
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(strength, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(graph.effects);
    oscillator.addEventListener("ended", () => gain.disconnect());
    oscillator.start(now);
    oscillator.stop(now + seconds);
  }

  /**
   * Plays an electric crackle, such as a hit arcing on: a short burst of bright grit.
   */
  zap(): void {
    const graph = this.#graph;

    if (!isDefined(graph) || this.#effectsVolume === 0) {
      return;
    }

    const { context } = graph;
    const now = context.currentTime;
    const crackle = new AudioBufferSourceNode(context, { buffer: this.#grit(context), playbackRate: 1.6 });
    const band = new BiquadFilterNode(context, { type: "bandpass", frequency: 3200, Q: 1.4 });
    const fade = new GainNode(context, { gain: 0.35 });

    fade.gain.setValueAtTime(0.35, now);
    fade.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    crackle.connect(band).connect(fade).connect(graph.effects);
    crackle.addEventListener("ended", () => fade.disconnect());
    crackle.start(now);
    crackle.stop(now + 0.1);
  }

  /**
   * Plays a stinger for a big moment: a sub boom, a burst of grit, and a struck metal chord that
   * rings out as its brightness fades, pitched up a step for each step of the moment, or bending
   * down for a fall.
   *
   * @param step How big the moment is: each step pitches it up a minor third
   * @param fall Whether the chord bends down instead, such as when the run is lost
   */
  sting(step: number, fall = false): void {
    const graph = this.#graph;

    if (!isDefined(graph) || this.#effectsVolume === 0) {
      return;
    }

    const { context } = graph;
    const now = context.currentTime;
    const ring = fall ? 1.8 : 1.1;
    const root = STING.root * 2 ** ((step * 3) / 12);

    this.#thump(graph, STING.boom, now);

    for (const { ratio, type, level } of STING.chord) {
      const oscillator = new OscillatorNode(context, { type, frequency: root * ratio });
      const filter = new BiquadFilterNode(context, { type: "lowpass", frequency: STING.bright, Q: 2 });
      const gain = new GainNode(context, { gain: 0 });

      if (fall) {
        oscillator.frequency.setValueAtTime(root * ratio, now);
        oscillator.frequency.exponentialRampToValueAtTime(root * ratio * 0.5, now + ring);
      }

      filter.frequency.setValueAtTime(STING.bright, now);
      filter.frequency.exponentialRampToValueAtTime(STING.dull, now + ring);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + ring);
      oscillator.connect(filter).connect(gain).connect(graph.effects);
      oscillator.addEventListener("ended", () => gain.disconnect());
      oscillator.start(now);
      oscillator.stop(now + ring + 0.05);
    }

    const grit = new AudioBufferSourceNode(context, { buffer: this.#grit(context) });
    const band = new BiquadFilterNode(context, { type: "highpass", frequency: 1400 });
    const fade = new GainNode(context, { gain: STING.grit });

    fade.gain.setValueAtTime(STING.grit, now);
    fade.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    grit.connect(band).connect(fade).connect(graph.effects);
    grit.addEventListener("ended", () => fade.disconnect());
    grit.start(now);
    grit.stop(now + 0.25);
  }

  /**
   * Gets a quarter second of white noise, made the first time it's needed.
   *
   * @param context The audio context
   * @returns The noise
   */
  #grit(context: BaseAudioContext): AudioBuffer {
    if (!this.#noise) {
      const noise = context.createBuffer(1, Math.round(context.sampleRate * 0.25), context.sampleRate);
      const samples = noise.getChannelData(0);

      for (let index = 0; index < samples.length; index++) {
        samples[index] = this.#random() * 2 - 1;
      }

      this.#noise = noise;
    }

    return this.#noise;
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
