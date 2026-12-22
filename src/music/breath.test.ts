import { describe, expect, it } from "vitest";
import { blowsLines, breathLine } from "./breath";
import { INSTRUMENT_LIST, defaultMembers } from "./instruments";
import { defaultSettings, generateLocal } from "./local";
import { STYLES } from "./styles";
import type { Member, NoteEvent, StyleId } from "./types";

const n = (start: number, dur: number, pitch: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({ pitch, start, dur, vel: 0.8, ...extra });
const opts = (style: StyleId, tempo = 100) => ({ beats: 4, tempo, style, seed: 1 });

describe("a horn line, blown", () => {
  it("is for the ones who breathe", () => {
    expect(INSTRUMENT_LIST.filter(blowsLines)).toEqual(["trumpet", "sax", "trombone", "clarinet", "flute"]);
  });

  it("runs on one breath: the writer's gaps close, real rests, pitches and onsets stay", () => {
    const line = [n(0, 0.47, 67), n(0.5, 0.47, 69), n(1, 0.95, 70), n(2, 0.47, 74), n(3.5, 0.5, 72)];
    const out = breathLine(line, opts("swing", 160));
    expect(out.map((x) => [x.start, x.pitch])).toEqual(line.map((x) => [x.start, x.pitch]));
    expect(out.map((x) => x.dur)).toEqual([0.5, 0.5, 1, 0.47, 0.5]);
  });

  it("tongues the offbeat and slurs it into the beat in swing", () => {
    const out = breathLine(Array.from({ length: 8 }, (_, i) => n(i * 0.5, 0.47, 67 + (i % 4))), opts("swing", 160));
    expect(out.filter((x) => x.slur).map((x) => x.start)).toEqual([1, 2, 3]);
  });

  it("goes two by two in a baroque run, and keeps funk's stabs short and separate", () => {
    const run = breathLine(Array.from({ length: 16 }, (_, i) => n(i * 0.25, 0.23, 62 + (i % 8))), opts("baroque", 96));
    for (const x of run) expect(!!x.slur).toBe((x.start * 2) % 1 !== 0 && x.pitch !== 62);
    const stabs = breathLine([0, 0.25, 0.5].map((s) => n(s, 0.23, 60 + s * 8, { art: "staccato" })), opts("funk"));
    expect(stabs.map((x) => [x.dur, !!x.slur])).toEqual([[0.23, false], [0.23, false], [0.23, false]]);
  });

  it("takes a breath before the lungs run out, after a long note, but not out of a written tune's", () => {
    // whole notes at 80 bpm: 3 s each, written nearly touching
    const pad = Array.from({ length: 6 }, (_, i) => n(i * 4, 3.8, 60 + i));
    const breaths = (line: NoteEvent[]) => line.filter((x, i) => line[i + 1] && line[i + 1].start - (x.start + x.dur) > 0.05).length;
    expect(breaths(breathLine(pad, opts("ambient", 80)))).toBeGreaterThanOrEqual(2);
    expect(breaths(breathLine(pad.map((x) => ({ ...x, written: true as const })), opts("ambient", 80)))).toBe(0);
  });

  it("swells toward the top of the phrase and leans on what it tongues", () => {
    const out = breathLine([64, 65, 67, 69, 71, 72, 74, 76, 74, 72, 71, 69].map((p, i) => n(i * 0.5, 0.47, p)), opts("swing", 160));
    const v = out.map((x) => x.vel);
    expect(v[7]).toBeGreaterThan(v[1] + 0.05);
    expect(v[7]).toBeGreaterThan(v[11] + 0.03);
    // an offbeat (tongued) is a touch louder than the beat it's slurred into
    expect(v[5]).toBeGreaterThan(v[6] * 0.99);
  });
});

describe("the horns in real takes", () => {
  it("join up their lines, breathe, and never sit at the ceiling", () => {
    const band: Member[] = [...defaultMembers(), { id: "cat", animal: "cat", name: "Mochi", instrument: "sax" }, { id: "elephant", animal: "elephant", name: "Tuck", instrument: "trombone" }];
    for (const style of Object.keys(STYLES) as StyleId[]) {
      const { score } = generateLocal({ ...defaultSettings(band), style, seed: 3, bars: 32, leaderId: "fox", soloists: ["cat", "bear"] }, band);
      const spb = 60 / score.frame.tempo;
      for (const id of ["fox", "cat", "elephant"]) {
        const part = score.parts[id];
        let air = 0;
        let longest = 0;
        for (let i = 0; i < part.length; i++) {
          if (i && part[i].start - (part[i - 1].start + part[i - 1].dur) > 0.05) air = 0;
          air += part[i].dur * spb;
          longest = Math.max(longest, air);
          expect(part[i].vel, `${style} ${id}`).toBeLessThan(1);
          if (i) expect(part[i].start - (part[i - 1].start + part[i - 1].dur), `${style} ${id} overlaps`).toBeGreaterThan(-1e-6);
        }
        expect(longest, `${style} ${id} seconds on one breath`).toBeLessThan(16);
      }
    }
  });
});
