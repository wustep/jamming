import { BREATH, joinNotes, markSlurs, shapeDynamics, type BowOpts, type PhraseShape } from "./bowing";
import { INSTRUMENTS } from "./instruments";
import type { InstrumentId, NoteEvent, StyleId } from "./types";

// How a horn player plays a line: which notes are tongued and which are slurred, where they
// breathe, and how a phrase swells. realize() writes it into the part and the audio engine plays
// it (blown.ts), the way bowing.ts does for the violin. Pitches and onsets never move.

/** Lines blown this way: anyone who has to breathe. */
export const blowsLines = (inst: InstrumentId | undefined) => !!inst && INSTRUMENTS[inst].breath !== undefined;

/** A lungful, in seconds of playing. */
const LUNGS = 7;
/** A quick breath between two joined notes (s), and at most this share of the note before it. */
const SIP = 0.28;
const SIP_SHARE = 0.35;

/** How the tongue groups short notes, by style: jazz slurs the offbeat into the beat; a baroque line goes in twos. */
const TONGUE: Record<StyleId, number | "swing"> = { swing: "swing", neworleans: "swing", funk: 0.5, baroque: 0.5, minimal: 1, bossa: 2, pop: 2, ambient: 2, postrock: 2 };

/** A horn swells less than a bow, and leans on the notes it tongues. */
const BLOWN: PhraseShape = { ends: 0.9, swell: 0.17, keep: 0.5, slurred: 0.94, accents: false };

/**
 * A horn part played like a horn player: the writer's gaps closed so the line runs on one
 * breath, a breath taken before the lungs run out (after a long note where there is one, snatched
 * between short ones where there isn't, and never out of a written tune, which has its own
 * rests), notes slurred in small groups and the rest tongued, and each phrase swelling toward
 * its high point.
 */
export function breathLine(notes: readonly NoteEvent[], o: BowOpts): NoteEvent[] {
  const out = joinNotes(notes);
  const spb = 60 / Math.max(30, o.tempo);
  let air = 0;
  for (let i = 0; i < out.length; i++) {
    const n = out[i];
    const prev = out[i - 1];
    if (prev) {
      const gap = n.start - (prev.start + prev.dur);
      if (gap >= BREATH - 1e-6) air = 0;
      else if (gap < 1e-4 && !prev.written && air + n.dur * spb > (prev.dur * spb >= 0.5 ? LUNGS : 1.6 * LUNGS)) {
        prev.dur -= Math.min(SIP / spb, prev.dur * SIP_SHARE);
        air = 0;
      }
    }
    air += n.dur * spb;
  }
  markSlurs(out, o, TONGUE[o.style]);
  shapeDynamics(out, o, BLOWN);
  return out;
}
