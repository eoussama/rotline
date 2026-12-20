import { describe, expect, it } from "vitest";

import { crossfade, falloff, gustLevel, impulseResponse, loudness, musicMood, SILENT, strides, sweep, voiceStart } from "../src/core/mix";



describe("music", () => {
  it("plays tense music while fighting and calm music otherwise", () => {
    expect(musicMood(true)).toBe("tense");
    expect(musicMood(false)).toBe("calm");
  });

  it("fades the mood's track in and the other out over the fade's length", () => {
    const halfway = crossfade({ calm: 1, tense: 0 }, "tense", 1, 2);

    expect(halfway).toEqual({ calm: 0.5, tense: 0.5 });
    expect(crossfade(halfway, "tense", 5, 2)).toEqual({ calm: 0, tense: 1 });
  });

  it("starts from silence and cuts at once without a fade", () => {
    expect(crossfade(SILENT, "calm", 0.1, 0)).toEqual({ calm: 1, tense: 0 });
  });
});

describe("volume", () => {
  it("squares the volume into a gain, within 0 and 1", () => {
    expect(loudness(0.5)).toBe(0.25);
    expect(loudness(2)).toBe(1);
    expect(loudness(-1)).toBe(0);
  });
});

describe("voices", () => {
  const rules = { maxVoices: 2, minGap: 0.05 };

  it("lets a sound play while it has voices and enough time has passed", () => {
    expect(voiceStart(0, -Infinity, 0, rules)).toBe("play");
    expect(voiceStart(1, 1, 1.1, rules)).toBe("play");
  });

  it("refuses too many copies or starts too close together", () => {
    expect(voiceStart(2, 0, 5, rules)).toBe("skip");
    expect(voiceStart(0, 1, 1.01, rules)).toBe("skip");
  });

  it("cuts the oldest copy short for a sound that must never drop, but still keeps starts apart", () => {
    expect(voiceStart(2, 0, 5, { ...rules, steal: true })).toBe("steal");
    expect(voiceStart(1, 0, 5, { ...rules, steal: true })).toBe("play");
    expect(voiceStart(2, 1, 1.01, { ...rules, steal: true })).toBe("skip");
  });
});

describe("footsteps", () => {
  it("steps once a stride, carrying the rest", () => {
    expect(strides(0, 25, 30)).toEqual({ steps: 0, carry: 25 });
    expect(strides(25, 40, 30)).toEqual({ steps: 2, carry: 5 });
    expect(strides(0, 10, 0)).toEqual({ steps: 0, carry: 10 });
  });

  it("fades with distance to silence at the edge of hearing", () => {
    expect(falloff(0, 200)).toBe(1);
    expect(falloff(100, 200)).toBe(0.25);
    expect(falloff(300, 200)).toBe(0);
  });
});

describe("echo", () => {
  const echo = { seconds: 1, decay: 4, reflections: [{ at: 0.05, gain: 0.5 }] };
  const random = (): number => 0.9;
  const samples = impulseResponse(echo, 1000, random);

  it("lasts as long as the space echoes", () => {
    expect(samples.length).toBe(1000);
  });

  it("brings the first echo back off a wall", () => {
    expect(samples[50]).toBeGreaterThan(0.5);
  });

  it("fades its tail away", () => {
    const loudness = (from: number, to: number): number => samples.slice(from, to).reduce((sum, sample) => sum + Math.abs(sample), 0);

    expect(loudness(800, 1000)).toBeLessThan(loudness(100, 300));
  });
});

describe("wind", () => {
  const gusts = { level: 0.6, gust: 0.5, gustSeconds: 10 };

  it("blows between its level less the gust and its full level", () => {
    for (let time = 0; time < 120; time += 0.37) {
      const level = gustLevel(time, gusts);

      expect(level).toBeGreaterThanOrEqual(0.6 * 0.5 - 1e-9);
      expect(level).toBeLessThanOrEqual(0.6 + 1e-9);
    }
  });

  it("swells and drops over time rather than holding still", () => {
    const levels = Array.from({ length: 40 }, (_, index) => gustLevel(index * 0.5, gusts));

    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.15);
  });

  it("holds steady with no gusts", () => {
    expect(gustLevel(3, { ...gusts, gust: 0 })).toBeCloseTo(0.6);
  });
});

describe("filter sweeps", () => {
  it("runs from one frequency to the other, halfway landing midway in octaves", () => {
    expect(sweep(0, 400, 1600)).toBe(400);
    expect(sweep(1, 400, 1600)).toBe(1600);
    expect(sweep(0.5, 400, 1600)).toBeCloseTo(800);
  });

  it("stays within its ends", () => {
    expect(sweep(-1, 400, 1600)).toBe(400);
    expect(sweep(2, 400, 1600)).toBe(1600);
  });
});
