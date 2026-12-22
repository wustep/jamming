import { describe, expect, it } from "vitest";
import { buildFrame, keyAt, keyUp, liftAt } from "./form";
import { INSTRUMENTS, defaultMembers } from "./instruments";
import { defaultSettings, generateLocal } from "./local";
import { harmonyOf } from "./realize";
import { STANDARDS } from "./standards";
import { STYLES } from "./styles";
import { jamGuide } from "./teach";
import { mod, parseChord, pcOf } from "./theory";
import type { InstrumentId, Member, Score, StyleId, TroopSettings } from "./types";
import { buildModel, keyOf } from "../sheet/model";

const band = defaultMembers();
const leadBy = (instrument: InstrumentId): Member[] => band.map((m) => (m.id === "fox" ? { ...m, instrument } : m));
const pop = (o: Partial<TroopSettings> = {}): TroopSettings => ({ ...defaultSettings(band), style: "pop", key: { tonic: "C", mode: "major" }, bars: 24, leaderId: "fox", ...o });
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const takes = (o: Partial<TroopSettings> = {}, members = band): Score[] => SEEDS.map((seed) => generateLocal(pop({ ...o, seed }), members).score);
const lifted = (o: Partial<TroopSettings> = {}, members = band) => takes(o, members).filter((s) => s.frame.lift);

describe("the key change into the last chorus", () => {
  it("comes in some pop takes, by the seed, and in no other style", () => {
    const n = lifted().length;
    expect(n).toBeGreaterThan(SEEDS.length * 0.25);
    expect(n).toBeLessThan(SEEDS.length * 0.75);
    for (const style of (Object.keys(STYLES) as StyleId[]).filter((s) => s !== "pop")) for (const s of takes({ style })) expect(s.frame.lift, style).toBeUndefined();
    // the models' charts keep the one key they're told
    for (const seed of SEEDS) expect(buildFrame(pop({ seed }), band).lift).toBeUndefined();
  });

  it("starts the last chorus, on the new key's chords, and the bar before it leads there", () => {
    for (const mode of ["major", "minor"] as const)
      for (const { frame } of lifted({ key: { tonic: mode === "major" ? "C" : "A", mode } })) {
        const { bar, semis, key } = frame.lift!;
        expect(frame.sections.find((s) => s.start === bar)?.kind).toBe("out");
        expect(mod(pcOf(key.tonic) - pcOf(frame.key.tonic), 12)).toBe(semis);
        const before = parseChord(frame.chords[bar - 1].at(-1)!.symbol);
        expect([mod(before.root - pcOf(key.tonic), 12), before.quality]).toEqual([7, "dom"]);
        expect(parseChord(frame.chords[frame.bars - 1][0].symbol).root).toBe(pcOf(key.tonic));
        expect([keyAt(frame, bar - 1), keyAt(frame, bar)]).toEqual([frame.key, key]);
        expect([liftAt(frame, bar - 1), liftAt(frame, bar)]).toEqual([0, semis]);
      }
  });

  it("brings back the same tune, as much higher as the key, whoever leads", () => {
    let bars = 0;
    for (const instrument of ["trumpet", "sax", "flute", "violin", "clarinet"] as InstrumentId[])
      for (const { frame, plan, parts } of lifted({}, leadBy(instrument))) {
        const notes = (b: number) => parts.fox.filter((n) => Math.floor(n.start / 4 + 1e-9) === b).map((n) => [+(n.start - b * 4).toFixed(3), n.pitch]);
        for (let b = frame.lift!.bar; b < frame.bars; b++) {
          const src = /^@head (\d+)/.exec(plan[b].directives?.fox ?? "")?.[1];
          if (!src) continue;
          bars++;
          expect(notes(b), `${instrument} bar ${b + 1}`).toEqual(notes(+src - 1).map(([at, p]) => [at, p + frame.lift!.semis]));
        }
      }
    expect(bars).toBeGreaterThan(100);
  });

  it("takes a written song up with it, in one piece and in range", () => {
    let bars = 0;
    for (const std of STANDARDS.filter((s) => s.melody))
      for (const instrument of ["trumpet", "sax"] as InstrumentId[]) {
        const members = leadBy(instrument);
        const at = (seed: number) => pop({ standard: std.id, key: std.key, bars: std.bars.length * 2, seed, soloists: ["bear"] });
        const seeds = SEEDS.filter((seed) => buildFrame(at(seed), members, { lifts: 2 }).lift).slice(0, 1);
        for (const seed of seeds) {
          const { frame, plan, parts } = generateLocal(at(seed), members).score;
          if (!frame.lift) continue;
          const beats = frame.meter.beats;
          const top = (b: number) => parts.fox.filter((n) => n.written && Math.floor(n.start / beats + 1e-9) === b).map((n) => n.pitch);
          const [lo, hi] = INSTRUMENTS[instrument].range;
          for (let b = frame.lift.bar; b < frame.bars - 1; b++) {
            const d = plan[b].directives?.fox;
            const src = plan.findIndex((p, i) => i < frame.lift!.bar && p.directives?.fox === d);
            if (!d?.startsWith("@tune") || src < 0) continue;
            bars++;
            // (a note too low for the horn at home is played an octave up there; higher, it may fit as written)
            const home = top(src);
            expect(top(b).length).toBe(home.length);
            top(b).forEach((p, i) => {
              const up = p - home[i] - frame.lift!.semis;
              expect(up === 0 || (up === -12 && home[i] - 12 < lo), `${std.name} ${instrument} bar ${b + 1}: ${up}`).toBe(true);
            });
            for (const p of top(b)) expect(p >= lo && p <= hi).toBe(true);
          }
        }
      }
    expect(bars).toBeGreaterThan(50);
  });

  it("carries the whole band: bass on the new roots, nothing left behind in the old key", () => {
    for (const s of lifted()) {
      const H = harmonyOf(s.frame, s.plan);
      const from = s.frame.lift!.bar * 4;
      let on = 0;
      let all = 0;
      for (const m of s.members.filter((x) => x.instrument !== "drums"))
        for (const n of s.parts[m.id].filter((x) => x.start >= from && x.dur >= 0.9)) {
          const h = H.at(n.start + 0.26);
          all++;
          if (h.scale.includes(mod(n.pitch, 12)) || h.blue.includes(mod(n.pitch, 12))) on++;
        }
      expect(on / all).toBeGreaterThan(0.97);
      const bass = s.parts.frog.find((n) => n.start >= from - 1e-6)!;
      expect(mod(bass.pitch, 12)).toBe(H.at(from).chord.bass);
    }
  });

  it("is said by the band, named in the guide, and written with its new key signature", () => {
    for (const s of lifted()) {
      const { bar, key } = s.frame.lift!;
      expect(s.chat.some((c) => c.bar === bar && /step|key change/i.test(c.text))).toBe(true);
      const g = jamGuide(s).find((x) => x.section.start === bar)!;
      expect(g.what).toContain(`${key.tonic} major`);
      expect(g.moves[0]).toBe("key change");
      const sheet = buildModel(s);
      expect([keyOf(sheet, bar - 1).keySpec, keyOf(sheet, bar).keySpec]).toEqual(["C", key.tonic]);
    }
  });

  it("lands in keys people read", () => {
    expect(keyUp({ tonic: "E", mode: "major" }, 2).tonic).toBe("F#");
    expect(keyUp({ tonic: "C", mode: "major" }, 1).tonic).toBe("Db");
    expect(keyUp({ tonic: "B", mode: "minor" }, 2).tonic).toBe("C#");
    expect(keyUp({ tonic: "A", mode: "major" }, 1).tonic).toBe("Bb");
  });
});
