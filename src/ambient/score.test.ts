import { describe, expect, it } from "vitest";
import { ANIMAL_LIST, DRUM, INSTRUMENTS } from "@/music/instruments";
import { makeRng } from "@/music/rng";
import { BAND, compose, heading, PHRASE, steady, type Course } from "./score";
import { GUIDE, LEADS, type Guide } from "./settings";

describe("the endless score", () => {
  it("develops new phrases on the same pulse, reproducibly", () => {
    const first = compose(2319, 0);
    expect(compose(2319, 0)).toEqual(first);
    const movements = Array.from({ length: 10 }, (_, i) => compose(2319, i));
    expect(movements.every((m) => m.tempo === first.tempo)).toBe(true);
    const openings = movements.map(({ notes }) =>
      notes.filter((n) => n.start < 8 && n.animal === "fox").map((n) => n.pitch).join(),
    );
    expect(new Set(openings).size).toBeGreaterThan(1);
    expect(compose(8121, 0).notes).not.toEqual(first.notes);
  });

  it("hands the next guitar figure from piano to swells at half speed over the next harmony", () => {
    let current = compose(71, 0);
    for (let i = 1; i <= 10; i++) {
      const next = compose(71, i);
      const start = current.beats - 16;
      const coda = current.notes.filter((n) => n.start >= start);
      const phrase = coda.filter((n) => n.animal === "bear" || n.animal === "elephant");
      const opening = next.notes.filter((n) => n.start < 8 && n.animal === "fox");
      expect(phrase.map((n) => n.pitch)).toEqual(opening.map((n) => n.pitch));
      expect(phrase[0].animal).toBe("bear");
      expect(phrase.at(-1)).toMatchObject({ animal: "elephant", art: "legato" });
      // Both players are nudged up to 0.014 beats off the grid.
      phrase.forEach((n, j) => expect(Math.abs(n.start - start - opening[j].start * 2)).toBeLessThan(0.03));
      const pad = coda.filter((n) => n.animal === "deer").map((n) => n.pitch).sort();
      expect(pad).toEqual(next.notes.filter((n) => n.start === 0 && n.animal === "deer").map((n) => n.pitch).sort());
      current = next;
    }
  });

  it("varies the climb and accents and leaves half a beat clear before each crest", () => {
    const arrivals = new Set<number>();
    const crests = new Set<number>();
    const accents = new Set<string>();
    for (let i = 0; i < 16; i++) {
      const { notes, energy } = compose(31, i);
      const starts = energy.flatMap((e, b) => e >= 0.9 && energy[b - 1] < 0.9 ? [b * 4] : []);
      arrivals.add(starts[0]);
      crests.add(starts.length);
      for (const start of starts) {
        const roll = notes.filter((n) => n.start >= start - 4 && n.start < start);
        const snares = roll.filter((n) => n.animal === "owl" && n.pitch === DRUM.snare);
        expect(snares).toHaveLength(14);
        expect(snares[13].vel).toBeGreaterThan(3 * snares[0].vel);
        expect(roll.every((n) => n.start < start - 0.5)).toBe(true);
        const bass = notes.filter((n) => n.start >= start && n.start < start + 4 && n.animal === "frog");
        accents.add(bass.map((n) => n.vel > 0.7 ? "x" : ".").join(""));
      }
    }
    expect(arrivals.size).toBeGreaterThan(2);
    expect(crests).toEqual(new Set([1, 2]));
    expect(accents).toEqual(new Set(["x.x.x.x.", "x..x..x."]));
  });

  it("schedules all eleven players inside their ranges, in time order", () => {
    const ranges = new Map(BAND.map((m) => [m.animal, INSTRUMENTS[m.instrument].range]));
    for (let seed = 1; seed <= 32; seed++) {
      const { beats, notes, energy } = compose(seed, seed);
      expect(energy).toHaveLength(beats / 4);
      expect(energy.every((e) => e >= 0 && e <= 1)).toBe(true);
      expect(new Set(notes.filter((n) => !n.loop).map((n) => n.animal))).toEqual(new Set(ANIMAL_LIST));
      const invalid = notes.find(({ start, dur, vel, pitch, animal }, i) => {
        const [lo, hi] = ranges.get(animal)!;
        return !(start >= (notes[i - 1]?.start ?? 0) && dur > 0 && start + dur <= beats
          && vel > 0 && vel <= 1 && Number.isInteger(pitch) && pitch >= lo && pitch <= hi);
      });
      expect(invalid, `seed ${seed}`).toBeUndefined();
    }
  });

  it("records the live phrase, repeats the performance under fresh playing, then clears it", () => {
    const { loops, notes, tempo } = compose(617, 0);
    expect(loops[0].start).toBe(0);
    expect(loops[0].length * 60 / tempo).toBeLessThan(12);
    expect(new Set(loops.map((l) => l.animal))).toEqual(new Set(["fox", "cat", "elephant"]));
    expect(loops.some((a) => loops.some((b) => a !== b && b.start + b.length < a.end && a.start + a.length < b.end))).toBe(true);
    let count = 0;
    for (const { animal, start, length, end } of loops) {
      const window = notes.filter((n) => n.animal === animal && n.start >= start && n.start < end);
      const tape = window.filter((n) => n.start < start + length);
      expect(tape.length).toBeGreaterThan(1);
      expect(tape.every((n) => !n.loop)).toBe(true);
      expect(window.some((n) => !n.loop && n.start >= start + length)).toBe(true);
      const repeats = window.filter((n) => n.loop);
      expect(repeats).toHaveLength(tape.length * ((end - start) / length - 1));
      expect(repeats.at(-1)!.vel).toBeLessThan(repeats[tape.length - 1].vel);
      repeats.forEach((n, i) => {
        const original = tape[i % tape.length];
        expect(n.pitch).toBe(original.pitch);
        expect(n.art).toBe(original.art);
        expect(n.dur).toBe(original.dur);
        expect(n.start).toBeCloseTo(original.start + length * (1 + Math.floor(i / tape.length)));
        expect(n.vel).toBeLessThan(original.vel);
      });
      count += repeats.length;
    }
    expect(notes.filter((n) => n.loop)).toHaveLength(count);
  });

  it("climbs from ringing strings into tremolo and a full kit, then lets the room empty", () => {
    const { tempo, energy, notes, beats } = compose(435, 2);
    expect(beats * 60 / tempo).toBeGreaterThan(240);
    const crest = energy.findIndex((e) => e >= 0.9) * 4;
    expect(crest).toBeGreaterThan(beats / 2);
    expect(notes.filter((n) => n.start === 0).map((n) => n.animal)).toEqual(expect.arrayContaining(["fox", "deer"]));
    expect(notes.some((n) => n.start < 32 && n.animal === "owl")).toBe(false);
    const peak = notes.filter((n) => n.start >= crest && n.start < crest + 16);
    const tremolo = peak.filter((n) => n.animal === "fox" && n.dur === 0.25);
    expect(tremolo.length).toBeGreaterThan(48);
    expect(tremolo.some((n, i) => tremolo[i + 7]?.pitch === n.pitch && tremolo[i + 7].start - n.start < 1.8)).toBe(true);
    expect(peak.some((n) => n.animal === "owl" && n.vel > 0.8)).toBe(true);
    const tail = notes.filter((n) => n.start >= beats - 16);
    expect(tail.length).toBeLessThan(peak.length / 10);
    expect(tail.some((n) => n.start + n.dur === beats)).toBe(true);
  });
});

describe("following directions", () => {
  const ranges = new Map(BAND.map((m) => [m.animal, INSTRUMENTS[m.instrument].range]));
  const played = (guide: Partial<Guide>, seed = 71) =>
    compose(seed, 1, steady({ ...GUIDE, ...guide }));

  it("keeps every note before a turn, and playable parts after it, wherever the turns fall", () => {
    const rng = makeRng(8);
    const anywhere = (): Guide => ({
      energy: rng.next(), mood: rng.next(), pace: rng.next(), lead: rng.pick([null, ...LEADS]),
    });
    for (let seed = 1; seed <= 24; seed++) {
      let course: Course = steady(anywhere());
      let music = compose(seed, seed, course);
      for (let bar = 0; bar < music.beats / 4; bar += rng.int(1, 5) * PHRASE) {
        course = { ...course, turns: [...course.turns, { bar, to: anywhere() }] };
        const next = compose(seed, seed, course);
        const kept = music.notes.filter((n) => n.start < bar * 4);
        expect(JSON.stringify(next.notes.slice(0, kept.length)) === JSON.stringify(kept), `seed ${seed} bar ${bar}`).toBe(true);
        expect([next.beats, next.tempo, next.loops.length]).toEqual([music.beats, music.tempo, music.loops.length]);
        music = next;
      }
      expect(music.energy.every((e) => e >= 0 && e <= 1)).toBe(true);
      const invalid = music.notes.find(({ start, dur, vel, pitch, animal }, i) => {
        const [lo, hi] = ranges.get(animal)!;
        return !(start >= (music.notes[i - 1]?.start ?? 0) && dur > 0 && start + dur <= music.beats
          && vel > 0 && vel <= 1 && Number.isInteger(pitch) && pitch >= lo && pitch <= hi);
      });
      expect(invalid, `seed ${seed}`).toBeUndefined();
    }
  });

  it("swells or settles across the phrase instead of switching level", () => {
    const { beats, energy } = played({});
    const crest = energy.findIndex((e) => e >= 0.9);
    const course: Course = { from: GUIDE, turns: [{ bar: crest, to: { ...GUIDE, energy: 0 } }] };
    const calmed = compose(71, 1, course).energy;
    expect(calmed.slice(0, crest)).toEqual(energy.slice(0, crest));
    const phrase = calmed.slice(crest, crest + PHRASE + 1);
    phrase.forEach((e, i) => i && expect(phrase[i - 1] - e).toBeLessThan(0.2));
    expect(phrase[PHRASE]).toBeLessThan(0.5);
    expect(heading(course, crest - 1)).toBe(GUIDE);
    expect(heading(course, beats / 4).energy).toBe(0);
  });

  it("goes from a murmur without a drum roll to a band that hardly rests", () => {
    const count = (energy: number) => played({ energy }).notes.filter((n) => !n.loop);
    const sizes = [0, 0.25, 0.5, 0.75, 1].map((energy) => count(energy).length);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes[0]).toBeLessThan(sizes[2] / 2);
    expect(count(0).some((n) => n.pitch === DRUM.snare && n.animal === "owl")).toBe(false);
    expect(Math.max(...count(0).filter((n) => n.animal === "owl").map((n) => n.vel))).toBeLessThan(0.5);
    expect(new Set(count(0).map((n) => n.animal)).size).toBeGreaterThan(8);
  });

  it("turns the harmony to the relative minor or major, over a pedal that keeps its notes", () => {
    // Count bass notes on the minor degrees: ii, iii and vi.
    const minor = (mood: number) => {
      const { notes } = played({ mood });
      const bass = notes.filter((n) => n.animal === "frog").map((n) => n.pitch % 12);
      const tonic = [48, 50, 52, 53, 55][makeRng(71).int(0, 4)] % 12;
      return bass.filter((p) => [2, 4, 9].includes((p - tonic + 12) % 12)).length / bass.length;
    };
    const shades = [0, 0.25, 0.5, 0.75, 1].map(minor);
    expect(shades).toEqual([...shades].sort((a, b) => b - a));
    expect(shades[0]).toBeGreaterThan(0.8);
    expect(shades[4]).toBeLessThan(0.2);
    const tape = (mood: number) => played({ mood }).notes.filter((n) => n.animal === "fox" && n.start < 8);
    expect(tape(0)).toEqual(tape(1));
  });

  it("hands the tune to whoever was picked, within a phrase and all the way through", () => {
    for (const lead of LEADS) {
      const { notes, energy, leads } = played({ lead });
      expect(new Set(leads)).toEqual(new Set([lead]));
      const line = notes.filter((n) => n.animal === lead && !n.loop);
      for (let bar = 16; bar < energy.length - 16; bar += PHRASE) {
        const phrase = line.filter((n) => n.start >= bar * 4 && n.start < (bar + PHRASE) * 4);
        expect(phrase.length, `${lead}, bar ${bar}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
