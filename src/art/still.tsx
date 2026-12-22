// One musician caught in the middle of a note, as a plain picture: for the link cards, which are
// drawn on a server with no page to play on. It's the stage's own player (puppet.tsx), given half a
// second of music to settle into and then written out as it stands.

import { INSTRUMENTS } from "@/music/instruments";
import type { AnimalId, InstrumentId, MemberFrameState } from "@/music/types";
import { IDLE_STATE, Puppet, VB_H, VB_W } from "./puppet";
import { hash } from "./sketch";
import { mountRefs, svgString } from "./svgString";

/** The picture's box, in the sprite's coordinates: its own, and room for ears above it and a slide or a bell beside it. */
export const STILL_BOX = { x: -20, y: -36, w: VB_W + 40, h: VB_H + 36 };

const FPS = 60;
const BPM = 96;
/** How long the note they're caught in has been going, and how long it lasts, in seconds. */
const HELD = 0.3;
const LONG = 0.7;

/** What they're playing: a drummer's ride and kick, a chord under two hands, or one good note. */
function notesFor(animal: AnimalId, instrument: InstrumentId): number[] {
  const def = INSTRUMENTS[instrument];
  if (def.fn === "rhythm") return [51, 36];
  const [lo, hi] = def.sweet;
  // two animals on the same instrument don't stand like twins
  const lift = hash(animal) % 4;
  if (instrument === "piano" || instrument === "organ" || instrument === "pad") return [48 + lift, 55 + lift, 67 + lift, 71 + lift, 74 + lift];
  if (instrument === "vibes") return [62 + lift, 69 + lift, 74 + lift, 81 + lift];
  if (instrument === "guitar") return [52 + lift, 59 + lift, 64 + lift];
  return [Math.round(lo + (hi - lo) * 0.55) + lift];
}

/** The player as SVG markup, `STILL_BOX` in size, feet at the bottom. `shade` colours their shadow. */
export function playerSvg(animal: AnimalId, instrument: InstrumentId, { featured = false, shade = "#b9ab8c" }: { featured?: boolean; shade?: string } = {}): string {
  const puppet = new Puppet(animal, instrument);
  const drawing = (
    <svg viewBox={`${STILL_BOX.x} ${STILL_BOX.y} ${STILL_BOX.w} ${STILL_BOX.h}`} width={STILL_BOX.w} height={STILL_BOX.h}>
      {puppet.render()}
    </svg>
  );
  const handles = mountRefs(drawing);
  const pitches = notesFor(animal, instrument);
  const drummer = INSTRUMENTS[instrument].fn === "rhythm";
  const frames = Math.round((HELD + 0.4) * FPS);
  for (let i = 0; i <= frames; i++) {
    // the hands go to the note, play it, and hold it: only the last frame is kept
    const age = i / FPS - 0.4;
    const beat = 4 + (age * BPM) / 60;
    const on = age >= 0;
    const state: MemberFrameState = {
      ...IDLE_STATE,
      playing: true,
      beat,
      beatPhase: beat % 1,
      bpm: BPM,
      active: on && !drummer ? pitches.map((pitch) => ({ pitch, vel: 0.7, age, progress: age / LONG, durSec: LONG })) : [],
      recent: on ? pitches.map((pitch) => ({ pitch, vel: 0.7, age })) : [],
      nextOnsetIn: on ? LONG - age : -age,
      nextPitch: pitches[0],
      upcoming: on ? [] : pitches.map((pitch) => ({ pitch, vel: 0.7, inSec: -age })),
      role: featured ? "solo" : "comp",
      energy: 0.6,
      featured,
      stroke: { id: 1, dir: 1, progress: on ? age / LONG : 0, durSec: LONG, inSec: Math.max(0, -age) },
    };
    puppet.step(state, { t: 100 + i / FPS });
  }
  return svgString(drawing, handles).replace(/var\(--stage-shade[^)]*\)/g, shade);
}
