import { VIBRATO_CURVE, vibratoAt } from "@/music/bowing";
import type { StyleId } from "@/music/types";
import { clipEnvelope, noteRoll, velGain, type LineContext, type LineNote, type NotePlan } from "./line";

// How a bowed string plays a note (the violin and the cello; line.ts plays it): a new bow speaks,
// a slurred note crossfades in under the one before it with no new attack, a long note swells and
// eases off, vibrato comes in once the note has spoken, and a slurred shift slides a little into
// the new note.

/** Vibrato depth (cents) at full width, by style: barely there in baroque, wide in a ballad. */
const VIB_CENTS: Record<StyleId, number> = { baroque: 7, minimal: 9, funk: 8, swing: 13, neworleans: 14, bossa: 12, pop: 13, ambient: 15, postrock: 11 };
/** Styles that slide between notes (portamento) now and then. */
const SLIDES: Partial<Record<StyleId, number>> = { swing: 0.35, neworleans: 0.4, bossa: 0.35, pop: 0.4, ambient: 0.5 };

/**
 * Plan one bowed note: how it starts (`join` to the note before), how it swells, when it lets
 * go (into the next note's onset when they join, `nextIn` seconds after this one starts), its
 * vibrato and any slide into it.
 */
export function planBow(cur: LineNote, o: LineContext): NotePlan {
  const d = Math.max(0.03, cur.dur);
  const env: [number, number][] = [];
  const accent = cur.art === "accent";
  const staccato = cur.art === "staccato";
  // ── the start ──
  if (o.join === "slur") {
    // no new bow: it fades in under the note before as that one lets go
    env.push([0, 0], [0.045, 1]);
  } else if (o.join === "change") {
    // a change of bow mid-line: quick and soft, never a gap
    env.push([0, 0.3], [0.035, accent ? 1.08 : 0.97], [0.08, 1]);
  } else if (accent || staccato) {
    env.push([0, 0.55], [0.018, accent ? 1.1 : 1], [0.07, 1]);
  } else if (d >= 0.8) {
    // a long note out of silence: the bow sets in and the note speaks
    env.push([0, 0], [0.07, 0.62], [0.17, 0.92]);
  } else {
    env.push([0, 0], [0.035, 0.8], [0.09, 1]);
  }
  // ── the body: a long note swells toward its middle and eases off ──
  const joined = o.nextIn !== null;
  const endLevel = joined ? 0.9 : d >= 0.9 ? 0.7 : 0.85;
  if (d >= 0.9) env.push([d * 0.55, 1.15], [d, endLevel]);
  else if (d >= 0.4) env.push([d * 0.5, 1.06], [d, joined ? 0.95 : 0.85]);
  else env.push([d, joined ? 1 : 0.95]);
  // ── the end ──
  let releaseAt: number;
  let release: number;
  if (staccato) {
    releaseAt = Math.max(0.05, d * 0.5);
    release = 0.06;
  } else if (joined && o.nextSlur) {
    // let go as the next note fades in under it: a slur with no gap and no bump
    releaseAt = Math.max(0.02, o.nextIn! + 0.012);
    release = 0.08;
  } else if (joined) {
    releaseAt = Math.max(0.02, o.nextIn! + 0.008);
    release = 0.045;
  } else {
    // the bow comes off and the string rings a moment
    releaseAt = d;
    release = d >= 0.4 ? 0.22 : 0.12;
  }
  const g = velGain(cur.vel);
  const shaped = clipEnvelope(env, releaseAt).map(([t, v]) => [t, v * g] as [number, number]);
  shaped.push([releaseAt + release, 0]);

  // ── vibrato: none on short notes; on a held one it waits, then widens in ──
  const vib: [number, number][] = [];
  const cents = VIB_CENTS[o.style] ?? 12;
  if (!staccato && d >= VIBRATO_CURVE.min) {
    const { delay, rise } = VIBRATO_CURVE;
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      const t = delay + rise * k;
      if (t >= releaseAt) break;
      vib.push([t, cents * vibratoAt(d, t)]);
    }
    if (vib.length) {
      const last = vib[vib.length - 1];
      if (releaseAt > last[0]) vib.push([releaseAt, last[1]]);
      vib.push([releaseAt + release, 0]);
    }
  }

  // ── a slide into the note: a slurred shift, now and then, in styles that do it ──
  let slide: NotePlan["slide"] = null;
  const leap = o.prevPitch === null ? 0 : cur.pitch - o.prevPitch;
  const roll = noteRoll(cur, o.seed);
  const chance = SLIDES[o.style] ?? 0;
  if (o.join === "slur" && Math.abs(leap) >= 3 && d >= 0.3 && roll < chance * (Math.abs(leap) >= 5 ? 1 : 0.5)) {
    slide = { from: -leap * 100 * 0.55, tau: 0.018 + 0.003 * Math.min(12, Math.abs(leap)) };
  } else if (o.join === "fresh" && leap >= 4 && d >= 0.9 && roll < chance * 0.3) {
    // a scoop up into a long note at the top of a leap
    slide = { from: -110, tau: 0.03 };
  }
  return { time: cur.time, pitch: cur.pitch, gain: g, env: shaped, stop: releaseAt + release + 0.01, vib, slide };
}

/** The cello's bow: the same, with its samples' slow starts skipped (they take a third of a second to speak). */
export function planCello(cur: LineNote, o: LineContext): NotePlan {
  const p = planBow(cur, o);
  // entered part way in, a sample isn't at zero: the note has to fade up from silence
  p.env[0] = [0, 0];
  return { ...p, lead: o.join === "fresh" && cur.dur >= 0.8 ? 0.1 : 0.04 };
}
