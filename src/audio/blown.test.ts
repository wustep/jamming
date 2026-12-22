import { describe, expect, it } from "vitest";
import { STYLES } from "@/music/styles";
import type { StyleId } from "@/music/types";
import { planBreath, type HornId } from "./blown";
import { evenOut, speaksAt, type LineContext, type LineNote, type NotePlan } from "./line";

const HORNS: HornId[] = ["trumpet", "sax", "trombone", "clarinet", "flute"];
const note = (dur: number, extra: Partial<LineNote> = {}): LineNote => ({ time: 10, dur, pitch: 67, vel: 0.7, ...extra });
const alone: LineContext = { join: "fresh", prevPitch: null, nextIn: null, nextSlur: false, style: "swing", articulation: 0.9 };
const plan = (n: LineNote, o: Partial<LineContext> = {}, horn: HornId = "trumpet") => planBreath(horn)(n, { ...alone, ...o });
const levelAt = (p: NotePlan, t: number) => {
  const e = p.env;
  if (t <= e[0][0]) return e[0][1];
  for (let i = 1; i < e.length; i++) if (t <= e[i][0]) return e[i - 1][1] + ((e[i][1] - e[i - 1][1]) * (t - e[i - 1][0])) / (e[i][0] - e[i - 1][0]);
  return 0;
};
/** The same note at many moments of a take: what happens now and then happens in some of them. */
const many = (n: LineNote, o: Partial<LineContext>, horn: HornId = "trumpet") => Array.from({ length: 300 }, (_, i) => plan({ ...n, time: i * 0.37 }, o, horn));

describe("a horn's voice", () => {
  it("never clicks: every plan starts and ends in silence, with no jump on the way", () => {
    for (const horn of HORNS)
      for (const style of Object.keys(STYLES) as StyleId[])
        for (const dur of [0.05, 0.1, 0.19, 0.45, 1.2, 4])
          for (const art of [undefined, "accent", "staccato"] as const)
            for (const o of [{}, { rest: 1 }, { join: "slur", prevPitch: 64, nextIn: dur, nextSlur: true }, { join: "change", prevPitch: 71, nextIn: dur, nextSlur: false }] as Partial<LineContext>[]) {
              const p = plan(note(dur, { art, time: dur * 7.1 }), { style, ...o }, horn);
              const at = `${horn} ${style} ${dur} ${art} ${JSON.stringify(o)}`;
              expect(p.env[0], at).toEqual([0, 0]);
              expect(p.env[p.env.length - 1][1], at).toBe(0);
              for (const points of [p.env, p.vib, p.tone!]) for (let i = 1; i < points.length; i++) expect(points[i][0], at).toBeGreaterThan(points[i - 1][0]);
              for (let i = 1; i < p.env.length; i++) expect(Math.abs(p.env[i][1] - p.env[i - 1][1]) / p.gain / (p.env[i][0] - p.env[i - 1][0]), at).toBeLessThan(1 / 0.015);
              expect(p.stop, at).toBeGreaterThan(p.env[p.env.length - 1][0]);
            }
  });

  it("a slur runs on under one breath; a tongued note is stopped just before the next", () => {
    const into = plan(note(0.3), { nextIn: 0.3, nextSlur: true });
    expect(levelAt(into, 0.3)).toBeGreaterThan(into.gain * 0.8);
    const tongued = plan(note(0.3), { nextIn: 0.3, nextSlur: false });
    expect(levelAt(tongued, 0.3)).toBeLessThan(tongued.gain * 0.6);
    // the slurred note comes in past its sample's attack, the tongued one right at it
    expect(plan(note(0.3), { join: "slur", prevPitch: 65 }).lead).toBeLessThan(0);
    expect(plan(note(0.3), { join: "change", prevPitch: 65 }).lead).toBeGreaterThan(0);
  });

  it("holds short notes as long as the feel does", () => {
    const len = (articulation: number) => plan(note(0.2), { nextIn: 0.2, articulation }).stop;
    expect(len(0.65)).toBeLessThan(len(0.95) - 0.02);
  });

  it("shakes late in jazz, early in a concert line, and hardly at all on a clarinet", () => {
    const from = (style: StyleId) => plan(note(2), { style }).vib[0][0];
    expect(from("swing")).toBeGreaterThan(0.7);
    expect(from("baroque")).toBeLessThan(0.3);
    const width = (horn: HornId) => Math.max(...plan(note(2), {}, horn).vib.map((x) => x[1]));
    expect(width("clarinet")).toBeLessThan(width("sax") * 0.5);
    expect(plan(note(0.3)).vib).toEqual([]);
  });

  it("falls off the end of a phrase now and then, out front, in styles that do", () => {
    const falls = (o: Partial<LineContext>, n = note(0.4), horn: HornId = "trumpet") => many(n, { rest: 1, ...o }, horn).filter((p) => p.fall).length;
    expect(falls({ style: "funk" })).toBeGreaterThan(80);
    expect(falls({ style: "funk" })).toBeLessThan(200);
    // not into another note, not behind the lead, not on a flute, not in a baroque line
    expect(falls({ style: "funk", rest: 0.1 })).toBe(0);
    expect(falls({ style: "funk" }, note(0.4, { vel: 0.44 }))).toBe(0);
    expect(falls({ style: "funk" }, note(0.4), "flute")).toBe(0);
    expect(falls({ style: "baroque" })).toBe(0);
  });

  it("slides through its slurs on a trombone, never on a trumpet", () => {
    const slides = (horn: HornId) => many(note(0.4), { join: "slur", prevPitch: 64, style: "neworleans" }, horn).filter((p) => p.slide).length;
    expect(slides("trombone")).toBeGreaterThan(150);
    expect(slides("trumpet")).toBe(0);
  });

  it("is darker when it's soft", () => {
    const top = (vel: number) => Math.max(...plan(note(0.4, { vel })).tone!.map((x) => x[1]));
    expect(top(0.35)).toBeLessThan(top(0.7) * 0.75);
    expect(top(0.7)).toBeLessThan(top(0.95));
  });
});

describe("when a sample speaks", () => {
  it("is found from how its level comes up", () => {
    const rate = 10000;
    const slow = Float32Array.from({ length: rate }, (_, i) => Math.sin(i) * Math.min(1, i / (rate * 0.2)));
    const quick = Float32Array.from({ length: rate }, (_, i) => Math.sin(i) * Math.min(1, i / (rate * 0.01)));
    expect(speaksAt(slow, rate)).toBeGreaterThan(0.07);
    expect(speaksAt(slow, rate)).toBeLessThan(0.13);
    expect(speaksAt(quick, rate)).toBeLessThan(0.02);
    expect(speaksAt(new Float32Array(rate), rate)).toBe(0);
  });
});

describe("evening out a soundfont's notes", () => {
  it("takes the step out of a scale where the recording changes, and leaves the slow drift", () => {
    const db = (midi: number) => (midi < 60 ? 0 : -8) + (midi - 60) * 0.1;
    const trims = evenOut(new Map(Array.from({ length: 24 }, (_, i) => [48 + i, 10 ** (db(48 + i) / 20)])));
    const after = (midi: number) => db(midi) + 20 * Math.log10(trims.get(midi)!);
    expect(db(59) - db(60)).toBeGreaterThan(7);
    expect(Math.abs(after(59) - after(60))).toBeLessThan(1.6);
    // far from the step nothing moves much
    expect(Math.abs(20 * Math.log10(trims.get(70)!))).toBeLessThan(0.5);
    expect(evenOut(new Map([[60, 0]])).size).toBe(0);
  });
});
