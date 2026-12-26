import { describe, expect, it } from "vitest";
import { ANIMAL_LIST } from "@/music/instruments";
import { compose, steady } from "./score";
import { GUIDE } from "./settings";
import { framesFor, pedalAt, stageLayout } from "./stage";

describe("the lakeside stage", () => {
  it.each([[1440, 900], [390, 844], [320, 568], [844, 390], [768, 1024], [820, 820], [1536, 864], [375, 812]])(
    "seats all eleven players in view at %i × %i",
    (width, height) => {
      const { players, horizon } = stageLayout(width, height);
      expect(players.map(({ member }) => member.animal).sort()).toEqual([...ANIMAL_LIST].sort());
      for (const { x, feet, size } of players) {
        expect(x - size / 2).toBeGreaterThanOrEqual(0);
        expect(x + size / 2).toBeLessThanOrEqual(width);
        expect(feet - size * 248 / 240).toBeGreaterThan(0);
        expect(feet).toBeGreaterThan(horizon);
        const bottom = feet + size * 22 / 240;
        expect(bottom).toBeLessThan(height > 810 ? height - 80 : height);
      }
    },
  );

  it("poses every live attack on the audio clock with the movement's dynamics", () => {
    const music = compose(31, 0);
    const frames = framesFor(music);
    const spb = 60 / music.tempo;
    for (const { animal, pitch, start, vel, loop } of music.notes) {
      if (loop) continue;
      const frame = frames.compute(animal, start, true, spb);
      const attack = frame.active.find((n) => n.pitch === pitch && n.age === 0);
      expect(attack?.vel).toBeCloseTo(vel, 5);
      expect(frame.energy).toBe(music.energy[Math.floor(start / 4)]);
    }
    const crest = music.energy.findIndex((e) => e >= 0.9) * 4;
    expect(frames.compute("fox", crest + 1, true, spb).featured).toBe(true);
  });

  it("leaves the hands free when the pedal takes over", () => {
    const music = compose(928, 0);
    const frames = framesFor(music);
    const spb = 60 / music.tempo;
    const { start, length, end } = music.loops[0];
    expect(pedalAt(music, "fox", start)).toEqual({ recording: true, phase: 0, tapeBeat: start });
    expect(frames.compute("fox", start, true, spb).active).toHaveLength(1);
    expect(pedalAt(music, "fox", start + length)).toEqual({ recording: false, phase: 0, tapeBeat: start });
    // The last live note may still ring across the boundary. Two beats in,
    // there are fresh notes on the tape but no new attacks from the player.
    const beat = start + length + 2;
    expect(pedalAt(music, "fox", beat)?.tapeBeat).toBe(start + 2);
    expect(music.notes.some((n) => n.animal === "fox" && n.loop && n.start <= beat && n.start + n.dur > beat)).toBe(true);
    expect(frames.compute("fox", beat, true, spb).active).toHaveLength(0);
    expect(pedalAt(music, "fox", end)).toBeNull();
  });

  it("looks to the player the listener picked out", () => {
    const music = compose(31, 0, steady({ ...GUIDE, lead: "penguin" }));
    const frames = framesFor(music);
    for (let beat = 0; beat < music.beats; beat += 4) {
      expect(frames.compute("penguin", beat, true, 1).featured).toBe(true);
      expect(frames.compute("fox", beat, true, 1).featured).toBe(false);
    }
  });
});
