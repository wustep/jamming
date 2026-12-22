import type { InstrumentId, StyleId } from "@/music/types";
import { clipEnvelope, noteRoll, velGain, type LineContext, type LineNote, type LinePlanner, type NotePlan } from "./line";

// How a horn plays a note (line.ts plays it): tongued notes speak at once, slurred ones run on
// under the same breath, a long note is laid down and blown up again, vibrato arrives late, a
// soft note is a darker one, and out front a player scoops into a note or falls off the end of
// a phrase now and then. The instrument decides what's easy, the style what's done.

export type HornId = Extract<InstrumentId, "trumpet" | "sax" | "trombone" | "clarinet" | "flute">;

interface Horn {
  /** Vibrato: full width (cents) and speed (Hz). */
  vib: number;
  hz: number;
  /** How readily it scoops into a note, falls off one, and slides through a slur (× the style's). */
  scoop: number;
  fall: number;
  glide: number;
  /** Where its tone rolls off, soft and loud (multiples of a middling harmonic). */
  tone: [number, number];
}

const HORNS: Record<HornId, Horn> = {
  trumpet: { vib: 13, hz: 5.4, scoop: 0.7, fall: 1, glide: 0, tone: [4.5, 20] },
  sax: { vib: 17, hz: 5.1, scoop: 1.2, fall: 0.8, glide: 0.25, tone: [5, 18] },
  // the slide: most of its slurs are heard on the way
  trombone: { vib: 14, hz: 4.7, scoop: 1, fall: 1, glide: 1, tone: [4.5, 18] },
  clarinet: { vib: 7, hz: 5.2, scoop: 0.8, fall: 0.3, glide: 0.3, tone: [6, 17] },
  flute: { vib: 13, hz: 5.3, scoop: 0.25, fall: 0, glide: 0, tone: [7, 17] },
};

interface Manner {
  /** How much of the horn's vibrato, and whether it waits for the end of the note (jazz) or sets in early. */
  vib: number;
  late: boolean;
  /** Chances, for a note that could. */
  scoop: number;
  fall: number;
  glide: number;
}

const MANNERS: Record<StyleId, Manner> = {
  swing: { vib: 1, late: true, scoop: 0.3, fall: 0.35, glide: 0.4 },
  neworleans: { vib: 1.35, late: true, scoop: 0.4, fall: 0.35, glide: 0.7 },
  bossa: { vib: 0.75, late: true, scoop: 0.18, fall: 0.05, glide: 0.3 },
  funk: { vib: 0.6, late: true, scoop: 0.2, fall: 0.45, glide: 0.2 },
  pop: { vib: 0.9, late: true, scoop: 0.22, fall: 0.12, glide: 0.25 },
  ambient: { vib: 0.6, late: false, scoop: 0.08, fall: 0, glide: 0.4 },
  postrock: { vib: 0.5, late: false, scoop: 0.05, fall: 0, glide: 0.2 },
  minimal: { vib: 0.35, late: false, scoop: 0, fall: 0, glide: 0 },
  baroque: { vib: 0.5, late: false, scoop: 0, fall: 0, glide: 0 },
};

/** Played at least this hard, a line is out front: only there does anyone bend a note. */
const OUT_FRONT = 0.55;
/** Notes shorter than this (s) are too quick to bend or shake. */
const BENDS = 0.3;
const SHAKES = 0.5;

export const hornHz = (horn: HornId) => HORNS[horn].hz;

/** The planner for a horn. */
export const planBreath =
  (id: HornId): LinePlanner =>
  (cur: LineNote, o: LineContext): NotePlan => {
    const horn = HORNS[id];
    const manner = MANNERS[o.style];
    const d = Math.max(0.03, cur.dur);
    const accent = cur.art === "accent";
    const staccato = cur.art === "staccato";
    const front = cur.vel >= OUT_FRONT;
    const joined = o.nextIn !== null;
    const roll = (salt: string) => noteRoll(cur, o.seed, salt);

    // ── the start: the tongue lets the air go, or the air's already moving ──
    const env: [number, number][] = [[0, 0]];
    let lead: number;
    if (o.join === "slur") {
      env.push([0.03, 1]);
      lead = -0.03;
    } else if (accent) {
      env.push([0.018, 1.16], [0.11, 1]);
      lead = 0.012;
    } else if (o.join === "fresh" && d >= 0.8) {
      // a long note out of silence is breathed into
      env.push([0.045, 0.8], [0.13, 0.98]);
      lead = 0.05;
    } else {
      env.push([0.018, 0.96], [0.06, 1]);
      lead = 0.02;
    }

    // ── the body: laid down and blown up again, or a swell and a fade ──
    const lays = d >= 1.1 && manner.late && front && !staccato && roll("body") < 0.55;
    if (lays) env.push([0.3, 0.82], [d * 0.9, 1.1], [d, joined ? 1 : 0.9]);
    else if (d >= 0.9) env.push([d * 0.5, 1.1], [d, joined ? 0.92 : 0.72]);
    else if (d >= 0.4) env.push([d * 0.45, 1.04], [d, joined ? 0.96 : 0.86]);
    else env.push([d, joined ? 1 : 0.95]);

    // ── the end ──
    const rest = joined ? 0 : (o.rest ?? 0);
    const falls = !joined && rest >= 0.4 && d >= 0.16 && d <= 1.3 && front && !staccato && roll("fall") < manner.fall * horn.fall * (accent ? 1.6 : 1);
    // short notes are held as long as the feel holds them, a little longer than a plucked one
    const held = d < 0.5 ? 1 - (1 - (o.articulation ?? 0.9)) * 0.6 : 1;
    let releaseAt: number;
    let release: number;
    if (staccato) {
      releaseAt = Math.min(0.16, Math.max(0.055, d * 0.5));
      release = 0.05;
    } else if (joined && o.nextSlur) {
      releaseAt = Math.max(0.02, o.nextIn! + 0.01);
      release = 0.045;
    } else if (joined) {
      // the tongue touches the reed: it's stopped just before the next one starts
      releaseAt = Math.max(0.03, Math.min(o.nextIn! - 0.02, d * held));
      release = 0.04;
    } else if (falls) {
      releaseAt = Math.max(0.1, d - 0.06);
      release = 0.3;
    } else {
      releaseAt = Math.max(0.03, d * held);
      release = d >= 0.4 ? 0.14 : 0.07;
    }
    const g = velGain(cur.vel);
    const shaped = clipEnvelope(env, releaseAt).map(([t, v]) => [t, v * g] as [number, number]);
    shaped.push([releaseAt + release, 0]);

    // ── vibrato: at the end of a held note in jazz and pop, soon after it speaks elsewhere ──
    const vib: [number, number][] = [];
    if (!staccato && d >= SHAKES) {
      // (never kept waiting more than a second or so: a held key has no end in sight)
      const from = manner.late ? Math.min(1.1, Math.max(0.26, d * 0.42)) : 0.22;
      const full = Math.min(releaseAt, manner.late ? Math.min(from + 1, Math.max(from + 0.25, d * 0.85)) : from + 0.45);
      const cents = horn.vib * manner.vib * Math.min(1, 0.6 + 0.4 * (d - SHAKES));
      if (full > from + 0.05) vib.push([from, 0], [(from + full) / 2, cents * 0.45], [full, cents]);
      if (vib.length && releaseAt > full + 1e-3) vib.push([releaseAt, cents]);
      if (vib.length) vib.push([releaseAt + release, 0]);
    }

    // ── bends ──
    const leap = o.prevPitch === null ? 0 : cur.pitch - o.prevPitch;
    let slide: NotePlan["slide"] = null;
    if (o.join === "slur") {
      if (leap && Math.abs(leap) <= 7 && d >= 0.12 && roll("glide") < manner.glide * horn.glide) slide = { from: -leap * 100 * 0.6, tau: 0.016 + 0.003 * Math.abs(leap) };
    } else if (front && d >= BENDS && roll("scoop") < manner.scoop * horn.scoop * (leap >= 3 ? 1.5 : 1)) {
      slide = { from: -60 - 60 * roll("depth"), tau: 0.03 + 0.02 * roll("tau") };
    }
    const fall = falls ? { at: releaseAt, cents: 300 + 300 * roll("drop"), sec: release } : null;

    // ── tone: brighter with the air behind it ──
    const [dark, bright] = horn.tone;
    const middling = Math.sqrt(440 * 2 ** ((cur.pitch - 69) / 12) * 440);
    const hz = (k: number) => Math.min(16000, Math.max(1200, middling * (dark + (bright - dark) * Math.min(1, cur.vel) ** 1.6) * k));
    const tone: [number, number][] = [
      [0, hz(o.join === "slur" ? 0.9 : 0.6)],
      [0.05, hz(accent ? 1.3 : 1)],
    ];
    if (d >= 0.9) tone.push(...((lays ? [[0.3, hz(0.75)], [d * 0.9, hz(1.25)]] : [[d * 0.5, hz(1.15)], [d, hz(0.8)]]) as [number, number][]));

    return { time: cur.time, pitch: cur.pitch, gain: g, env: shaped, stop: releaseAt + release + 0.01, vib, slide, fall, tone: tone.filter(([t], i) => !i || (t > tone[i - 1][0] && t < releaseAt + release)), lead };
  };
