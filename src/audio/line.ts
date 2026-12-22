import type { Storage } from "smplr";
import { hashString } from "@/music/rng";
import type { NoteEvent, StyleId } from "@/music/types";

// The voice behind an instrument that sings a line: the strings' bow (bowed.ts) and the horns'
// breath (blown.ts). A soundfont played through smplr starts every note at full level with the
// sample's own attack, holds it flat and stops it with a fixed fade: each note sounds like a new
// one, slurred or not, with no swell and no vibrato. Here a planner gives each note its own
// envelope, joins, vibrato, slides and tone, and the voice plays the plan. The samples are the
// same soundfont (decoded once, and evened out); levels match smplr's at the envelope's plateau.

/** A note as the engine schedules it (times in context seconds). */
export interface LineNote {
  time: number;
  /** How long it's written to last (s): to the next note's onset when they join. */
  dur: number;
  pitch: number;
  /** 0..1, after the engine's touch (accent, metre, humanising). */
  vel: number;
  art?: NoteEvent["art"];
  slur?: boolean;
}

/** How a note is joined to the one before it: slurred, a new bow or tongue mid-line, or out of silence. */
export type LineJoin = "slur" | "change" | "fresh";

/** Where a note stands in its line. */
export interface LineContext {
  join: LineJoin;
  prevPitch: number | null;
  /** Seconds to the next note, when this one runs into it. */
  nextIn: number | null;
  nextSlur: boolean;
  /** Seconds of rest after it, when it doesn't (null: unknown, or the line's end). */
  rest?: number | null;
  style: StyleId;
  /** Fraction of a short note's written length that sounds (the feel's articulation). */
  articulation?: number;
  seed?: number;
}

/** Everything the voice does for one note, relative to its onset. */
export interface NotePlan {
  time: number;
  pitch: number;
  /** The voice's level at the envelope's plateau (smplr's velocity curve). */
  gain: number;
  /** Envelope points [s after onset, level × gain], ramped between, ending at 0. */
  env: [number, number][];
  /** When the sample stops (s after onset), once the envelope is at 0. */
  stop: number;
  /** Vibrato depth points [s after onset, cents]. */
  vib: [number, number][];
  /** Where the pitch starts (cents from the note) and how quickly it slides in (time constant, s). */
  slide: { from: number; tau: number } | null;
  /** A fall off the end of the note: from `at` (s after onset), `cents` down over `sec`. */
  fall?: { at: number; cents: number; sec: number } | null;
  /** Lowpass points [s after onset, Hz]: a horn is darker when it's soft. */
  tone?: [number, number][];
  /**
   * How much of the sample's own slow start to keep (s): it's entered this long before it speaks.
   * Negative goes in past the attack, for a slur. Absent = from the top.
   */
  lead?: number;
}

export type LinePlanner = (note: LineNote, ctx: LineContext) => NotePlan;

/** smplr's velocity curve (vel² over 127²). */
export const velGain = (vel: number) => {
  const v = Math.round(1 + Math.min(1, Math.max(0, vel)) * 126);
  return (v * v) / 16129;
};

/** 0..1, the same for the same note of the same take. */
export const noteRoll = (cur: LineNote, seed: number | undefined, salt = "") => (hashString(`${seed ?? 0}:${cur.time.toFixed(3)}:${cur.pitch}${salt}`) % 1000) / 1000;

/** Envelope points up to `at` (interpolating the level there), times strictly increasing. */
export function clipEnvelope(env: [number, number][], at: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < env.length; i++) {
    const [t, v] = env[i];
    if (t < at - 1e-6) {
      if (!out.length || t > out[out.length - 1][0] + 1e-6) out.push([t, v]);
      continue;
    }
    const prev = out[out.length - 1] ?? [0, v];
    const k = t - prev[0] > 1e-9 ? (at - prev[0]) / (t - prev[0]) : 1;
    out.push([at, prev[1] + (v - prev[1]) * Math.min(1, Math.max(0, k))]);
    return out;
  }
  // held at its last level until the release
  const last = out[out.length - 1];
  if (last && at > last[0] + 1e-6) out.push([at, last[1]]);
  return out;
}

// ─── The voice ───────────────────────────────────────────────────────────────

export interface LineSample {
  buffer: AudioBuffer;
  /** Loop points (s), when the sample has them. */
  loop?: [number, number];
  /** When the sample speaks (s): half way up to the level it settles at. */
  speaks?: number;
  /** Brings it level with its neighbours (a gain; 1 = as recorded). */
  trim?: number;
}

interface Sounding {
  src: AudioBufferSourceNode;
  env: GainNode;
  end: number;
}

/** At most this many notes ring at once (a slur overlaps two; a fast run's tails a few more). */
export const LINE_VOICES = 4;
/** How fast a voice fades when it's cut (s): long enough never to click. */
const CUT = 0.03;
/** A held (played-along) note sounds at most this long (s) if it's never let go. */
const HOLD_SEC = 30;

export interface LineOptions {
  /** How the instrument plays a note. */
  plan: LinePlanner;
  /** Vibrato speed (Hz). */
  vibratoHz: number;
  /** Notes that may ring at once, when it plays more than one (a cello's double stops). */
  voices?: number;
}

export class LineVoice {
  private lfo: OscillatorNode;
  private sounding: Sounding[] = [];
  private voices: number;
  constructor(
    private ctx: BaseAudioContext,
    private out: AudioNode,
    private samples: Map<number, LineSample>,
    private o: LineOptions,
  ) {
    this.voices = o.voices ?? LINE_VOICES;
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = o.vibratoHz;
    this.lfo.start();
  }

  plan(note: LineNote, ctx: LineContext): NotePlan {
    return this.o.plan(note, ctx);
  }

  private sampleFor(pitch: number): [number, LineSample] | null {
    let best: [number, LineSample] | null = null;
    for (const [root, s] of this.samples) if (!best || Math.abs(root - pitch) < Math.abs(best[0] - pitch)) best = [root, s];
    return best;
  }

  /**
   * A note held until the returned function lets it go (playing along on the keys): it speaks,
   * its vibrato widens in, and letting go is a release, not a cut.
   */
  hold(pitch: number, vel: number, time: number, style: StyleId = "pop"): (at?: number) => void {
    const g = velGain(vel);
    const p = this.plan({ time, dur: HOLD_SEC, pitch, vel }, { join: "fresh", prevPitch: null, nextIn: null, nextSlur: false, style });
    // its own start, then level: nobody knows yet how long it'll be held
    const env: [number, number][] = [...p.env.filter(([t]) => t < 0.3), [0.4, g], [HOLD_SEC, g], [HOLD_SEC + 0.2, 0]];
    const tone = p.tone?.filter(([t]) => t < 0.3);
    const s = this.play({ ...p, env, tone, stop: HOLD_SEC + 0.21, slide: null, fall: null });
    return (at) => {
      if (s) this.cut(s, Math.max(this.ctx.currentTime, at ?? 0), 0.18);
    };
  }

  play(p: NotePlan): Sounding | null {
    const found = this.sampleFor(p.pitch);
    if (!found) return null;
    const [root, sample] = found;
    const ctx = this.ctx;
    const t = Math.max(p.time, ctx.currentTime);
    // too many ringing: the oldest lets go (quickly, but with a fade)
    this.sounding = this.sounding.filter((s) => s.end > t);
    while (this.sounding.length >= this.voices) this.cut(this.sounding.shift()!, t);

    const src = ctx.createBufferSource();
    src.buffer = sample.buffer;
    if (sample.loop && sample.loop[1] > sample.loop[0]) {
      src.loop = true;
      src.loopStart = sample.loop[0];
      src.loopEnd = sample.loop[1];
    }
    const cents = (p.pitch - root) * 100;
    src.detune.setValueAtTime(cents + (p.slide?.from ?? 0), t);
    if (p.slide) src.detune.setTargetAtTime(cents, t + 0.005, p.slide.tau);
    if (p.fall) {
      // it lets go slowly and then drops
      const { at, cents: down, sec } = p.fall;
      src.detune.setValueAtTime(cents, t + at);
      src.detune.linearRampToValueAtTime(cents - down * 0.25, t + at + sec * 0.4);
      src.detune.linearRampToValueAtTime(cents - down, t + at + sec);
    }
    let vib: GainNode | null = null;
    if (p.vib.length) {
      vib = ctx.createGain();
      vib.gain.setValueAtTime(0, t);
      for (const [at, c] of p.vib) vib.gain.linearRampToValueAtTime(c, t + at);
      this.lfo.connect(vib).connect(src.detune);
    }
    const env = ctx.createGain();
    const trim = sample.trim ?? 1;
    env.gain.setValueAtTime(p.env[0][1] * trim, t);
    for (const [at, v] of p.env.slice(1)) env.gain.linearRampToValueAtTime(v * trim, t + at);
    const wired: AudioNode[] = vib ? [src, env, vib] : [src, env];
    if (p.tone?.length) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.value = 0.4;
      lp.frequency.setValueAtTime(p.tone[0][1], t);
      for (const [at, hz] of p.tone.slice(1)) lp.frequency.linearRampToValueAtTime(hz, t + at);
      src.connect(lp).connect(env);
      wired.push(lp);
    } else src.connect(env);
    env.connect(this.out);
    src.start(t, p.lead === undefined ? 0 : Math.max(0, (sample.speaks ?? 0) - p.lead));
    src.stop(t + p.stop);
    const s: Sounding = { src, env, end: t + p.stop };
    src.onended = () => {
      try {
        for (const n of wired) n.disconnect();
        if (vib) this.lfo.disconnect(vib);
      } catch {
        /* already gone */
      }
      this.sounding = this.sounding.filter((x) => x !== s);
    };
    this.sounding.push(s);
    return s;
  }

  /** Fade a voice out from `at` (never a click), and stop it. */
  private cut(s: Sounding, at: number, fade = CUT) {
    if (s.end <= at) return;
    try {
      const g = s.env.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at);
      else {
        g.cancelScheduledValues(at);
        g.setValueAtTime(g.value, at);
      }
      g.linearRampToValueAtTime(0, at + fade);
      s.src.stop(at + fade + 0.005);
      s.end = at + fade;
    } catch {
      /* already stopped */
    }
  }

  /** Every note lets go now (the take stopped, or the player was muted). */
  stopAll(): void {
    const now = this.ctx.currentTime;
    for (const s of this.sounding) this.cut(s, now);
    this.sounding = [];
  }

  dispose(): void {
    this.stopAll();
    try {
      this.lfo.stop();
      this.lfo.disconnect();
    } catch {
      /* already gone */
    }
  }
}

/** The line voice behind a smplr instrument (its channel carries the pan, level and reverb). */
const VOICES = new WeakMap<object, LineVoice>();
export const lineOf = (inst: object | null | undefined): LineVoice | undefined => (inst ? VOICES.get(inst) : undefined);
export const setLine = (inst: object, voice: LineVoice) => VOICES.set(inst, voice);

/**
 * When a sample speaks (s): the first 10 ms window at half the level it has over its first half
 * second. The flute's and the trombone's take 100 to 300 ms to get there, so a run of eighths
 * was mostly their slow starts.
 */
export function speaksAt(data: Float32Array, rate: number): number {
  const w = Math.max(1, Math.round(rate * 0.01));
  const env: number[] = [];
  for (let i = 0; i + w <= data.length && env.length < 60; i += w) {
    let s = 0;
    for (let j = i; j < i + w; j++) s += data[j] * data[j];
    env.push(Math.sqrt(s / w));
  }
  const settled = [...env].sort((a, b) => a - b)[Math.floor(env.length * 0.7)] ?? 0;
  const i = env.findIndex((v) => v >= settled * 0.5);
  return i > 0 ? i * 0.01 : 0;
}

/** How loud a sample is once it's speaking (RMS, 0.05 to 1.2 s in). */
function levelOf(data: Float32Array, rate: number): number {
  const from = Math.min(data.length - 1, Math.round(rate * 0.05));
  const to = Math.min(data.length, Math.round(rate * 1.2));
  let s = 0;
  for (let i = from; i < to; i++) s += data[i] * data[i];
  return Math.sqrt(s / Math.max(1, to - from));
}

/** Notes this far apart (semitones) are heard as neighbours; none is moved by more than this (dB). */
const NEIGHBOURS = 6;
const MOST = 7;

/**
 * Gains that bring each note level with its neighbours. The soundfonts were recorded a few notes
 * at a time, so a scale steps up or down where the recordings change: by 8 dB in the middle of
 * the cello, 6 at the top of the trombone. The slow drift across the range is the instrument's
 * own, and stays.
 */
export function evenOut(levels: ReadonlyMap<number, number>): Map<number, number> {
  const db = [...levels].filter(([, v]) => v > 0).map(([midi, v]) => [midi, 20 * Math.log10(v)] as const);
  return new Map(
    db.map(([midi, own]) => {
      let sum = 0;
      let weight = 0;
      for (const [other, v] of db) {
        const w = Math.max(0, 1 - Math.abs(other - midi) / (NEIGHBOURS + 1));
        sum += v * w;
        weight += w;
      }
      return [midi, 10 ** (Math.max(-MOST, Math.min(MOST, sum / weight - own)) / 20)];
    }),
  );
}

// ─── Loading: a MIDI.js soundfont, decoded once ──────────────────────────────

const NOTE = /^([A-G])(b|#)?(-?\d)$/;
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a MIDI.js note name ("Bb3" → 58). */
export function noteMidi(name: string): number | null {
  const m = NOTE.exec(name);
  if (!m) return null;
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === "b" ? -1 : m[2] === "#" ? 1 : 0);
}

/** The note → data-URL map in a MIDI.js soundfont file (the same reading smplr does). */
export function parseMidiJs(source: string): Record<string, string> {
  const header = source.indexOf("MIDI.Soundfont.");
  if (header < 0) throw new Error("not a MIDI.js soundfont");
  const start = source.indexOf("=", header) + 2;
  const end = source.lastIndexOf(",");
  return JSON.parse(source.slice(start, end) + "}");
}

function oggOk(): boolean {
  try {
    return typeof document !== "undefined" && document.createElement("audio").canPlayType('audio/ogg; codecs="vorbis"') !== "";
  } catch {
    return false;
  }
}

function base64Buffer(dataUrl: string): ArrayBuffer {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/**
 * Decode a soundfont's notes in [lo, hi] (the gleitz MIDI.js files smplr loads, through the same
 * storage), with the loop points the plain soundfont would use (`loopUrl`; goldst.dev's otherwise).
 */
export async function loadLineSamples(
  ctx: BaseAudioContext,
  storage: Storage,
  name: string,
  kit: "MusyngKite" | "FluidR3_GM",
  [lo, hi]: [number, number],
  onProgress?: (loaded: number, total: number) => void,
  loopUrl = `https://goldst.dev/midi-js-soundfonts/${kit}/${name}-loop.json`,
): Promise<Map<number, LineSample>> {
  const format = oggOk() ? "ogg" : "mp3";
  const res = await storage.fetch(`https://gleitz.github.io/midi-js-soundfonts/${kit}/${name}-${format}.js`);
  if (res.status !== 200) throw new Error(`soundfont ${name} (${res.status})`);
  const notes = Object.entries(parseMidiJs(await res.text()))
    .map(([k, url]) => [noteMidi(k), url] as const)
    .filter((x): x is readonly [number, string] => x[0] !== null && x[0] >= lo - 2 && x[0] <= hi + 2);
  let loops: Record<string, [number, number]> = {};
  try {
    const l = await fetch(loopUrl);
    if (l.ok) loops = await l.json();
  } catch {
    /* no loop points: notes hold as long as the samples do */
  }
  const out = new Map<number, LineSample>();
  const levels = new Map<number, number>();
  let done = 0;
  onProgress?.(0, notes.length);
  await Promise.all(
    notes.map(async ([midi, url]) => {
      try {
        const buffer = await ctx.decodeAudioData(base64Buffer(url));
        const name = Object.keys(loops).find((k) => noteMidi(k) === midi);
        const lp = name ? loops[name] : undefined;
        const data = buffer.getChannelData(0);
        out.set(midi, { buffer, loop: lp ? [lp[0] / 44100, lp[1] / 44100] : undefined, speaks: speaksAt(data, buffer.sampleRate) });
        levels.set(midi, levelOf(data, buffer.sampleRate));
      } catch {
        /* that note falls back to its neighbour */
      }
      onProgress?.(++done, notes.length);
    }),
  );
  if (!out.size) throw new Error(`soundfont ${name}: nothing decoded`);
  for (const [midi, trim] of evenOut(levels)) out.get(midi)!.trim = trim;
  return out;
}
