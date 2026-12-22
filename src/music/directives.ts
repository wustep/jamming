import { chordSpans, dynamicLift, harmAt, shapePhrase, velFor, type BarCtx } from "./context";
import { holdable, nearestIn } from "./harmony";
import { keyPrefersFlats, mod, pitchName } from "./theory";
import { ENDINGS } from "./ending";
import { getStandard, pickupStart, tuneBar } from "./standards";
import { DRUM } from "./instruments";
import { parseMotifOps, realizeMotifBar } from "./motif";
import { looksLikeDrumGrid, parseDrumGrid, parseNotes } from "./notation";
import * as bass from "./patterns/bass";
import * as comp from "./patterns/comp";
import * as drums from "./patterns/drums";
import * as lines from "./patterns/lines";
import { bassFigure, compFigure, leftHandFigure } from "./patterns/signatures";
import { voiceChord } from "./patterns/voicing";
import type { NoteEvent } from "./types";

// The vocabulary planners use for each bar. Models see DIRECTIVE_HELP verbatim.

export const DIRECTIVE_HELP = `Each bar of each player's part is ONE of:
- explicit notes: "E4/8 G4/8 Bb4/4 r/4 [C4 E4 G4]/4" (pitch/duration; 1 2 4 8 16; "." dotted; "t" triplet; "r" rest; [..] chord; "~" tie; ">" accent; "'" staccato). Durations must add up to the bar: 4 = 1 beat, 8 = ½, 16 = ¼, 2 = 2. One bar per string, never two bars' worth. Busy 16ths: commas between beats, each group one beat.
- drum grid (drums only): "rd:x...x.x.x...x.x. ph:....x.......x... sd:..g.......X..... bd:x.......x......." lanes bd sd hh oh ph rd cr t1 t2 ft rim sh tamb cb; x hit, X accent, g ghost, . rest; 16 steps = 16ths in 4/4 (12 in 3/4).
- a directive the band's engine realizes in style:
  @motif [up N|down N|seq N|invert|retro|aug|dim|frag N|add N|displace 0.5|ornament|rhythm] [bar2]  — the shared motif or a transform of it (up/down/seq count scale steps: 7 = an octave; "add N" = its first N notes on repeat, the additive process; "bar2" = 2nd bar of a 2-bar statement)
  @head N  — play again exactly what the leader played in bar N of the chart (how a tune comes back: repeated A sections, the out head)
  @tune N  — play bar N of the standard's written melody, as written (the tune itself; only on standards that have one)
  @line [dense|sparse|run|long]  — improvise a line over the changes
  @answer  — open a solo by answering the previous soloist's last phrase (its rhythm, your register), then carry on
  @walk @two @bossa @funk @baroque @pedal @pump  — bass patterns (@pump: pop root 8ths)
  @comp [sparse|busy] @pulse [sparse|busy] @stride @arp @prelude @continuo @pad @shimmer @wash [sparse|busy] @hits  — chordal patterns (@pulse: pop block triads; @wash: post-rock open chords picked through a delay, tremolo at the crest)
  @pizz [sparse|busy] @arco  — bowed strings: plucked double-stop comping / sustained bowed tones
  @guide @harmony @canon @riff @counter @fill  — supporting lines (guide tones, 3rds under the lead, imitation, backing riff)
  @groove [light|peak|build] @solo @fill [setup|drag|run|toms|press|ghosts|hats|rim|roll]  — drums (build: a whole bar of snare into the next section; @fill: a fill at the bar's end into the next phrase, the one you name or the style's own)
  @end  — final chord / last note
  @rest  — tacet`;

export interface DirectiveResult {
  notes: NoteEvent[];
  issues: string[];
  kind: "notes" | "grid" | "directive" | "rest";
}

function parseDirective(text: string): { name: string; args: string[] } {
  const [head, ...args] = text.trim().slice(1).split(/\s+/);
  return { name: (head ?? "").toLowerCase(), args };
}

function pianoSoloLeftHand(ctx: BarCtx, right: NoteEvent[] = []): NoteEvent[] {
  // an artist whose left hand is the sound keeps it under their own tune: a note that would
  // reach up to the right hand drops an octave (or out), so the hands never cross
  const own = leftHandFigure(ctx, ctx.feel.sig);
  if (own) {
    const under = (n: NoteEvent) => right.filter((r) => r.start < n.start + n.dur - 1e-6 && r.start + r.dur > n.start + 1e-6).every((r) => r.pitch > n.pitch + 2);
    return own.map((n) => (under(n) ? n : { ...n, pitch: n.pitch - 12 })).filter((n) => n.pitch >= 33 && under(n));
  }
  // sparse shells under a piano solo
  const out: NoteEvent[] = [];
  const vel = velFor(ctx, 0.45);
  for (const s of chordSpans(ctx)) {
    // a step low down is mud (a sus shell's 4th against its 5th): the lower note keeps it open
    // Evans's left hand plays his rootless A/B voicings, Monk's his crunch; everyone else shells
    const own = ctx.feel.sig?.voicing;
    const fam = own === "evans" ? "rootless" : own === "monk" ? "monk" : "shell";
    const v = [...voiceChord(s.chord, fam, 43, 62, ctx.mem.lastVoicing)].sort((a, b) => a - b);
    const clear = v.filter((p, i) => i === 0 || !(p - v[i - 1] <= 2 && v[i - 1] < 52));
    const pos = s.start + (ctx.style.swing > 0.55 && ctx.rng.chance(0.5) ? 0.5 : 0);
    for (const p of clear) out.push({ pitch: p, start: pos, dur: Math.min(1.2, s.end - pos), vel });
  }
  return out;
}

/**
 * Written notes (usually from a model) get one rehearsal pass: a held note (a dotted 8th
 * or longer) that clashes with the chord under it — outside the chord and the colors this
 * style can hold, like a major 7th over a dominant or the 4th held over a major chord —
 * bends to the nearest chord tone in the direction the line was moving. Passing tones,
 * chromatic runs and the blues #9 stay as written.
 */
function rehearse(ctx: BarCtx, notes: NoteEvent[], issues: string[]): NoteEvent[] {
  if (ctx.inst.fn === "rhythm") return notes;
  const flats = keyPrefersFlats(ctx.key);
  let prev: number | null = ctx.mem.lastPitch;
  return notes.map((n) => {
    // only notes long enough to be heard as harmony; short chromatic notes (even on the
    // beat, like bebop enclosures) are left alone
    const held = n.dur >= 0.75;
    const from = prev;
    prev = n.pitch;
    if (!held) return n;
    const h = harmAt(ctx, n.start);
    const pc = mod(n.pitch, 12);
    // a short-ish scale tone that isn't an avoid note is fine; anything held long must be holdable
    const inScale = h.scale.includes(pc) && !h.avoid.includes(pc);
    if (holdable(h, pc, ctx.style.id) || (inScale && n.dur < 1.5)) return n;
    const dir = (from === null ? -1 : Math.sign(n.pitch - from) || -1) as 1 | -1;
    const fixed = nearestIn(n.pitch, h.tones, dir);
    issues.push(`held ${pitchName(n.pitch, flats)} clashed with ${h.chord.symbol}; played ${pitchName(fixed, flats)}`);
    prev = fixed;
    return { ...n, pitch: fixed };
  });
}

/** The directives an artist's bass figure or comping figure stands in for. */
const BASS_PATTERNS = new Set(["walk", "two", "bossa", "funk", "baroque", "pedal", "pump"]);
const COMP_PATTERNS = new Set(["comp", "pulse", "pump", "stride", "arp", "prelude", "continuo", "pad", "shimmer", "wash", "bossa", "funk", "groove"]);

/** Bowed strings pluck these patterns. */
const PLUCKED = new Set(["walk", "two", "bossa", "funk", "pizz"]);

export function realizeDirective(ctx: BarCtx, text: string): DirectiveResult {
  const res = realizeRaw(ctx, text);
  if (ctx.inst.bowed && res.kind === "directive") {
    const name = text.trim().slice(1).split(/\s+/)[0]?.toLowerCase() ?? "";
    // funk cellists pluck their solos too
    const plucked = PLUCKED.has(name) || (ctx.style.id === "funk" && (name === "line" || name === "motif" || name === "riff"));
    if (plucked) res.notes = res.notes.map((n) => ({ ...n, art: "pizz" as const, dur: Math.min(n.dur, 1) }));
  }
  return res;
}

function realizeRaw(ctx: BarCtx, text: string): DirectiveResult {
  const t = (text ?? "").trim();
  // a cellist covering the bass chair speaks the bass vocabulary
  const fn = ctx.role === "bass" && ctx.inst.bassCapable ? "bass" : ctx.inst.fn;
  if (!t || t === "@rest" || t === "rest" || /^r(\/1)?$/i.test(t)) return { notes: [], issues: [], kind: "rest" };

  if (!t.startsWith("@")) {
    if (looksLikeDrumGrid(t)) {
      if (fn !== "rhythm") return { ...realizeDirective(ctx, "@line"), issues: ["drum grid given to a pitched player; improvised instead"] };
      const r = parseDrumGrid(t, ctx.beats);
      const kit = drums.playableKit(r.notes);
      const issues = kit.dropped ? [...r.errors, `${kit.dropped} hit${kit.dropped > 1 ? "s" : ""} more than two sticks can play; dropped`] : r.errors;
      return { notes: kit.notes.map((n) => ({ ...n, vel: n.vel * velFor(ctx, 1) })), issues, kind: "grid" };
    }
    if (fn === "rhythm") {
      return { ...realizeDirective(ctx, "@groove"), issues: ["pitched notes given to drums; grooved instead"] };
    }
    const r = parseNotes(t, ctx.beats);
    const issues = [...r.errors];
    if (r.covered < ctx.beats - 1e-6) issues.push(`bar short by ${(ctx.beats - r.covered).toFixed(2)} beats (padded with rest)`);
    const vel = velFor(ctx, 0.8);
    const notes = shapePhrase(
      rehearse(
        ctx,
        r.notes.map((n) => ({
          ...n,
          // an accent is marked, not pre-boosted: the audio engine lifts every accent once
          vel: n.art === "ghost" ? vel * 0.4 : vel,
        })),
        issues,
      ),
      ctx.style,
    );
    if (notes.length) ctx.mem.lastPitch = notes[notes.length - 1].pitch;
    return { notes, issues, kind: "notes" };
  }

  const { name, args } = parseDirective(t);
  const c = { ...ctx, args };
  const issues: string[] = [];
  const done = (notes: NoteEvent[]): DirectiveResult => ({ notes, issues, kind: "directive" });

  // ── drums ──
  if (fn === "rhythm") {
    switch (name) {
      case "solo":
      case "trade":
      case "motif":
      case "line":
      case "answer":
        return done(drums.drumSolo(c));
      case "end":
        return done(drums.endDrums(c));
      case "fill":
        // asked for, so it comes for sure (the style's own fills are only likely)
        return done(drums.groove({ ...c, args: [...args, "fill"], phraseEnd: true, sectionEnd: true }));
      case "hits":
        return done([
          { pitch: DRUM.crash, start: 0, dur: 1, vel: velFor(c, 0.9), art: "accent" },
          { pitch: DRUM.kick, start: 0, dur: 0.2, vel: velFor(c, 0.9) },
        ]);
      case "groove":
        return done(drums.groove(c));
      default:
        issues.push(`@${name} isn't a drum directive; grooving`);
        return done(drums.groove(c));
    }
  }

  // the string machine holds the harmony whatever the comping figure would have been
  if (ctx.inst.id === "pad" && ["comp", "stride", "arp", "prelude", "continuo", "shimmer", "wash", "pizz", "arco", "bossa", "funk", "riff"].includes(name)) return done(comp.pad(c));

  // an artist's own figures, where the style's bass line or comping would have been
  const sig = ctx.feel.sig;
  if (sig?.bass && fn === "bass" && BASS_PATTERNS.has(name)) {
    const notes = bassFigure(c, sig.bass);
    if (notes) return done(notes);
  }
  if (sig?.comp && fn === "chordal" && ctx.inst.id !== "pad" && COMP_PATTERNS.has(name)) {
    const notes = compFigure(c, sig.comp);
    if (notes) return done(notes);
  }

  switch (name) {
    case "head": {
      // the tune comes back: replay the leader's notes from that bar
      const src = parseInt(args[0] ?? "", 10) - 1;
      const played = Number.isFinite(src) && src >= 0 && src < ctx.bar ? ctx.playedIn(src) : null;
      if (played?.length) {
        // the same notes, at this bar's dynamic (an out head can be louder or softer than the head)
        // (and up with the band, when the key has changed since)
        const lift = dynamicLift(ctx.energy, ctx.energyIn(src));
        const up = ctx.liftOf(ctx.bar) - ctx.liftOf(src);
        const notes = played.map((n) => ({ ...n, pitch: n.pitch + up, vel: Math.min(1, n.vel * lift) }));
        ctx.mem.lastPitch = notes[notes.length - 1].pitch;
        ctx.mem.phrase = null;
        return done(notes);
      }
      issues.push(`@head ${args[0] ?? ""}: nothing to replay; stating the motif`);
      return done(realizeMotifBar(c, []));
    }
    case "tune": {
      // the standard's written melody, as written (in this key, in this player's register)
      // "@tune N": bar N; "@tune N cut": bar N without the pickup at its end (the head going
      // into a solo); "@tune N stop": bar N with nothing held over into the next bar (the tune stops
      // there); "@tune N alone": bar N as written, its ties over the barlines left off (a tag going
      // round on it); "@tune pickup": just the pickup, in the bar before the head comes in
      const std = getStandard(ctx.standard);
      const [slo, shi] = ctx.inst.solo ?? ctx.inst.sweet;
      const which = args[0] === "pickup" ? "pickup" : parseInt(args[0] ?? "", 10) - 1;
      let notes = std ? tuneBar(std, which, ctx.home.tonic, ctx.beats, (slo + shi) / 2, ctx.inst.range, { alone: args.includes("alone"), stop: args.includes("stop") }) : null;
      // after a key change the whole tune goes up with the band (its pickup is already in the new key)
      const up = ctx.liftOf(ctx.bar + (which === "pickup" ? 1 : 0));
      if (up) notes = notes?.map((n) => ({ ...n, pitch: n.pitch + up })) ?? null;
      const cutAt = std && args.includes("cut") ? pickupStart(std, ctx.beats) : null;
      if (notes && cutAt !== null) notes = notes.filter((n) => n.start < cutAt - 1e-6).map((n) => ({ ...n, dur: Math.min(n.dur, cutAt - n.start) }));
      if (notes && !notes.length && which !== "pickup") return done([]);
      if (!notes) {
        issues.push(`@tune ${args[0] ?? ""}: no written melody here; stating the motif`);
        return done(realizeMotifBar(c, []));
      }
      const vel = velFor(ctx, 0.8);
      const out = shapePhrase(
        notes.map((n) => ({ ...n, vel: n.art === "ghost" ? vel * 0.4 : vel, written: true as const })),
        ctx.style,
      );
      if (out.length) ctx.mem.lastPitch = out[out.length - 1].pitch;
      ctx.mem.phrase = null;
      return done(out);
    }
    case "motif": {
      // "bar2" or "bar 2": which bar of a multi-bar statement
      const words = args.flatMap((a, i) => (/^bar$/i.test(a) && /^\d$/.test(args[i + 1] ?? "") ? [] : /^\d$/.test(a) && /^bar$/i.test(args[i - 1] ?? "") ? [`bar${a}`] : [a]));
      const bar2 = words.find((a) => /^bar\d$/i.test(a));
      const unknown: string[] = [];
      const ops = parseMotifOps(words.filter((a) => a !== bar2), unknown);
      if (unknown.length) issues.push(`@motif: ignored "${unknown.join(" ")}"`);
      let offset = bar2 ? parseInt(bar2.slice(3), 10) - 1 : 0;
      let notes = realizeMotifBar(c, ops, offset);
      // a bar the statement doesn't have (bar2 of a one-bar motif): play its last bar instead.
      // (A bar the statement has but leaves silent stays silent.)
      const statementBeats = ctx.motif.length * (ops.some((o) => o.op === "augment") ? 2 : 1);
      while (!notes.length && offset > 0 && offset * ctx.beats >= statementBeats - 1e-6) {
        offset--;
        issues.push(`@motif ${bar2}: the statement has no bar ${offset + 2}; playing bar ${offset + 1}`);
        notes = realizeMotifBar(c, ops, offset);
      }
      if (comp.twoHanded(ctx)) notes.push(...pianoSoloLeftHand(c, notes));
      return done(notes);
    }
    case "answer": {
      const notes = lines.answer(c);
      if (comp.twoHanded(ctx)) notes.push(...pianoSoloLeftHand(c, notes));
      return done(notes);
    }
    case "line":
    case "solo": {
      const notes = lines.line(c);
      if (comp.twoHanded(ctx)) notes.push(...pianoSoloLeftHand(c, notes));
      return done(notes);
    }
    case "walk":
      return done(bass.walk(c));
    case "two":
      return done(bass.two(c));
    case "bossa":
      return done(fn === "chordal" ? comp.comp(c) : bass.bossa(c));
    case "funk":
      return done(fn === "chordal" ? comp.comp(c) : bass.funk(c));
    case "baroque":
      return done(bass.baroque(c));
    case "pump":
      return done(fn === "chordal" ? comp.pulse(c) : bass.pump(c));
    case "pulse":
      if (fn === "bass") return done(bass.pump(c));
      return done(fn === "melodic" ? lines.guide(c) : comp.pulse(c));
    case "pedal":
      return done(bass.pedal(c));
    case "groove":
      if (fn === "bass") return realizeDirective(ctx, ctx.style.section.head.bass ?? "@walk");
      if (fn === "chordal") return done(comp.comp(c));
      return done(lines.riff(c));
    case "comp":
      if (fn === "bass") return realizeDirective(ctx, ctx.style.section.head.bass ?? "@walk");
      if (ctx.inst.id === "cello") return done(comp.pizz(c));
      if (fn === "melodic") return done(lines.guide(c));
      return done(comp.comp(c));
    case "pizz":
      if (fn === "bass") return realizeDirective(ctx, ctx.style.section.head.bass ?? "@walk");
      if (ctx.inst.bowed || fn === "melodic") return done(comp.pizz(c));
      return done(comp.comp(c));
    case "arco":
      return done(ctx.inst.id === "cello" ? lines.celloPad(c) : lines.melodicPad(c));
    case "stride":
      return done(fn === "melodic" ? lines.guide(c) : comp.stride(c));
    case "arp":
      return done(comp.arp(c));
    case "prelude":
      return done(fn === "melodic" ? lines.line(c) : comp.prelude(c));
    case "continuo":
      return done(fn === "melodic" ? lines.guide(c) : comp.continuo(c));
    case "pad":
      if (fn === "chordal") return done(comp.pad(c));
      if (fn === "bass") return done(bass.pedal(c));
      if (ctx.inst.id === "cello") return done(lines.celloPad(c));
      return done(lines.melodicPad(c));
    case "shimmer":
      return done(fn === "chordal" ? comp.shimmer(c) : lines.melodicPad(c));
    case "wash":
      if (fn === "bass") return done(bass.pedal(c));
      return done(fn === "chordal" ? comp.wash(c) : ctx.inst.id === "cello" ? lines.celloPad(c) : lines.melodicPad(c));
    case "hits":
      if (fn === "chordal") return done(comp.hits(c));
      return done(lines.guide(c).slice(0, 1).map((n) => ({ ...n, dur: 0.35, art: "accent" as const })));
    case "guide":
      return done(lines.guide(c));
    case "harmony":
      return done(lines.harmony(c));
    case "canon":
      return done(lines.canon(c));
    case "riff":
      return done(lines.riff(c));
    case "counter":
      return done(ctx.inst.id === "cello" ? lines.celloCounter(c) : lines.counter(c));
    case "fill":
      return done(lines.melodicFill(c));
    case "end": {
      const held = fn === "chordal" ? comp.endChord(c) : fn === "bass" ? bass.pedal({ ...c, style: { ...c.style, id: "ambient" } }) : lines.endNote(c);
      // a button ending: everyone hits the downbeat together, short and accented, and stops
      if (ENDINGS[c.style.id]?.kind === "button") {
        return done(held.filter((n) => n.start < 1e-6).map((n) => ({ ...n, dur: Math.min(n.dur, 0.5), art: "accent" as const })));
      }
      return done(held);
    }
    default:
      issues.push(`unknown directive @${name}; using the style default`);
      if (fn === "bass") return realizeDirective(ctx, ctx.style.section.head.bass ?? "@walk");
      if (fn === "chordal") return done(comp.comp(c));
      return done(lines.line(c));
  }
}
