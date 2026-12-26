import { ANIMALS, ANIMAL_LIST, DRUM, INSTRUMENTS } from "@/music/instruments";
import { tremolo } from "@/music/patterns/lines";
import { makeRng, type Rng } from "@/music/rng";
import { SCALES, mod } from "@/music/theory";
import type { AnimalId, Member, NoteEvent } from "@/music/types";
import { GUIDE, type Guide, type Lead } from "./settings";

export const BAND: Member[] = ANIMAL_LIST.map((animal) => ({
  id: animal,
  animal,
  name: ANIMALS[animal].name,
  instrument: ["fox", "cat", "elephant"].includes(animal) ? "guitar" : ANIMALS[animal].defaultInstrument,
}));

export type VoiceNote = NoteEvent & { animal: AnimalId; loop?: true };

/** The first lap is live. The pedal plays back from start + length up to (but excluding) end. */
export interface Loop {
  animal: AnimalId;
  start: number;
  length: number;
  end: number;
}

export interface Movement {
  tempo: number;
  beats: number;
  notes: VoiceNote[];
  loops: Loop[];
  energy: number[];
  /** Whoever the listener asked to carry the tune, bar by bar. */
  leads: (Lead | null)[];
}

/** Bars in a phrase. The band only changes direction at the top of one. */
export const PHRASE = 4;

/** Where the band was heading when the movement began, then each turn it was asked to
 * take. Composing the same seed again with one more turn leaves every note before that
 * turn exactly as it was, so a movement can change course while it's being played. */
export interface Course {
  from: Guide;
  turns: { bar: number; to: Guide }[];
}

export const steady = (from: Guide): Course => ({ from, turns: [] });
export const heading = ({ from, turns }: Course, bar: number) => turns.findLast((t) => t.bar <= bar)?.to ?? from;

/** Players and textures change at the turn. Their dynamics take the whole phrase to get there. */
function energyAt({ from, turns }: Course, bar: number) {
  const i = turns.findLastIndex((t) => t.bar <= bar);
  if (i < 0) return from.energy;
  const before = (turns[i - 1]?.to ?? from).energy;
  return before + (turns[i].to.energy - before) * Math.min(1, (bar - turns[i].bar + 1) / PHRASE);
}

/** Scale the written arc down to a murmur, or lift its quiet stretches toward the crest. */
const shape = (level: number, energy: number) =>
  energy <= 0.5 ? level * (1 + (energy - 0.5) * 1.1) : level + (1 - level) * (energy - 0.5) * 0.9;

/** Trade a chord for its relative minor or major. The two share all but one note, so
 * whatever is still going round on a pedal belongs to the new harmony too. */
function shade(root: number, mood: number) {
  if (mood < 0.4 && root === 0) return -2;
  if (mood < 0.2) return root === 3 ? 1 : root === -3 ? 2 : root;
  if (mood > 0.6 && root === -2) return 0;
  if (mood > 0.8 && root === 1) return 3;
  return root;
}

const RANGES = new Map(BAND.map((m) => [m.animal, INSTRUMENTS[m.instrument].range]));

/** Move a line by octaves until it suits whoever has been handed it. */
function fit(animal: AnimalId, pitch: number) {
  const [low, high] = RANGES.get(animal)!;
  while (pitch < low) pitch += 12;
  while (pitch > high) pitch -= 12;
  return pitch;
}

/** Capture the actual performance, including the player's touch and timing. Keep the returns
 * separate from the live takes so the pedal never records its own output or drives the paws. */
function playback(notes: VoiceNote[], { animal, start, length, end }: Loop): VoiceNote[] {
  const tape = notes.filter((n) => n.animal === animal && n.start >= start && n.start < start + length);
  const repeats: VoiceNote[] = [];
  for (let offset = length; start + offset < end; offset += length) {
    // Ease the tape out under the new line over its final pass.
    for (const n of tape) {
      const remaining = end - (n.start + offset);
      const gain = 0.72 * Math.min(1, remaining / length);
      repeats.push({ ...n, start: n.start + offset, vel: n.vel * gain, loop: true });
    }
  }
  return repeats;
}

type Play = (animal: AnimalId, at: number, pitch: number, dur: number, vel: number, art?: NoteEvent["art"]) => void;

function drums(play: Play, bar: number, level: number, roll: boolean, grouped: boolean, rng: Rng) {
  const hit = (pitch: number, at: number, vel: number) => play("owl", bar * 4 + at, pitch, 0.25, vel);
  if (roll) {
    // A rising roll and half a beat of empty air before the guitars arrive.
    for (let i = 0; i < 14; i++) hit(DRUM.snare, i / 4, 0.2 + 0.053 * i);
    return;
  }
  if (level < 0.38) return;
  const peak = level >= 0.9;
  const fill = bar % 8 === 7 && level > 0.5;
  const stop = fill ? 3 : 4;
  hit(DRUM.kick, 0, level * 0.93);
  if (level < 0.53) {
    for (const at of [0, 1.5, 2, 3.5]) hit(DRUM.floorTom, at, level * (at % 1 ? 0.56 : 1));
    if (bar % 2) hit(DRUM.lowTom, 3, level);
    return;
  }
  const drive = level > 0.71;
  const cymbal = drive ? DRUM.ride : DRUM.hatClosed;
  for (let at = 0; at < stop; at += 0.5) {
    const downbeat = at === 0 && (peak || bar % 4 === 0);
    const accent = at === (grouped ? 1.5 : 2) || (grouped && at === 3 && bar % 4 === 0);
    const crash = downbeat || (peak && accent);
    hit(crash ? DRUM.crash : cymbal, at, level * (crash ? 0.8 : at % 1 ? 0.38 : 0.55));
  }
  for (const at of drive ? [1, 3] : [2]) if (at < stop) hit(DRUM.snare, at, level * 0.95);
  for (const at of grouped ? [1.5, 3] : peak ? [1.5, 2, 3, 3.5] : [1.5, 2.5]) {
    if (at < stop && (grouped || at <= 2 || rng.chance(0.5))) hit(DRUM.kick, at, level * (at % 1 ? 0.7 : 0.9));
  }
  if (fill) {
    [DRUM.snare, DRUM.highTom, DRUM.midTom, DRUM.floorTom].forEach((p, i) => hit(p, 3 + i / 4, level * (0.68 + 0.08 * i)));
  }
}

// Give the opening its own random stream. The previous movement can borrow this
// phrase for its coda without generating (or retaining) the rest of the score.
function theme(rng: Rng) {
  const home = rng.pick([[0, 0, -2, 3], [0, -2, 3, 3], [-2, 3, 0, 0], [-2, -2, 0, 3]]);
  const opening = home[0] === 0
    ? rng.pick([[0, 4, 7, 9, 8, 4, 7], [0, 7, 8, 4, 9, 7, 4], [0, 4, 8, 7, 5, 9, 7]])
    : rng.pick([[-2, 2, 5, 7, 4, 2, 7], [-2, 5, 7, 2, 9, 8, 4], [-2, 2, 7, 9, 5, 4, 2]]);
  const pulse = rng.pick([[0, 1, 1.5, 2.5, 4, 5, 6.5], [0, 0.75, 1.5, 3, 4, 5.5, 6], [0, 1, 2, 2.5, 4, 5.5, 7]]);
  return { home, opening, pulse };
}

/** Keep one tuning and tempo. Stretch each climb and the quiet space between
 * them independently, sometimes pulling the band out for a second, higher crest.
 * The form never depends on the course, only how each phrase of it is played. */
export function compose(seed: number, movement: number, course = steady(GUIDE)): Movement {
  const piece = makeRng(seed);
  const tonic = piece.pick([48, 50, 52, 53, 55]);
  const tempo = piece.int(68, 80);
  const rng = piece.fork(movement);
  const { home, opening, pulse } = theme(rng.fork("theme"));
  const next = theme(piece.fork(movement + 1).fork("theme"));
  const rest = rng.pick([24, 32, 40]);
  const turn = rest + rng.pick([8, 16]);
  const crest = turn + rng.pick([24, 32]);
  const release = crest + rng.pick([16, 24]);
  const reprise = release - crest === 24 ? crest + 12 : undefined;
  const grouped = rng.chance(0.5);
  const beats = (release + 16) * 4;
  const energy: number[] = [];
  const leads: Movement["leads"] = [];
  const live: VoiceNote[] = [];
  const play: Play = (animal, at, pitch, dur, vel, art) => {
    const start = at + (at === 0 ? 0 : rng.next() * 0.014);
    live.push({ animal, start, pitch, art, dur: Math.min(dur, beats - start), vel: Math.min(1, vel * (0.96 + 0.08 * rng.next())) });
  };
  const loops: Loop[] = [
    { animal: "fox", start: 0, length: 8, end: 16 * 4 },
    { animal: "cat", start: 8 * 4, length: 16, end: 24 * 4 },
    { animal: "elephant", start: (turn - 4) * 4, length: 16, end: (crest - 8) * 4 },
    { animal: "fox", start: turn * 4, length: 8, end: (crest - 4) * 4 },
  ];

  // Zero-based major scale degrees. The low vi doubles as the relative minor tonic.
  // Suspended V leaves room for the same open strings to ring across every change.
  const pitch = (d: number) => tonic + SCALES.major[mod(d, 7)] + Math.floor(d / 7) * 12;
  const away = rng.pick([[3, 0, -2, -3], [1, 3, -2, -3], [-2, 0, 3, 3]]);
  const rise = rng.pick([[3, 3, 0, -3], [-2, -3, 3, 3], [3, -2, 0, 0]]);
  const coda = [3, -2, 3, next.home[0]];
  // Move the answering voice in pentatonic steps. It can sing below the tape or climb
  // almost an octave above it at the peak without having to fold individual notes.
  const ladder = [0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 14, 15, 16];
  const answer = [
    ...rng.pick([[8, 9, 7], [7, 8, 6], [6, 8, 7], [5, 6, 8]]),
    ...rng.pick([[6, 5, 6], [5, 4, 5], [9, 8, 7], [7, 6, 5]]),
  ];
  const reply = rng.pick([[0.5, 2, 3.5, 5, 8.5, 11], [0.5, 1.5, 3, 6, 9, 10.5]]);

  for (let bar = 0; bar < beats / 4; bar++) {
    const at = bar * 4;
    const { energy: aim, mood, lead } = heading(course, bar);
    leads.push(lead);
    // Asked for calm, the band reaches its crest without breaking into the full kit and
    // tremolo. Asked for more, it leaves fewer gaps on the way there.
    const full = shape(0.9, aim) > 0.75;
    const landing = full ? 1 : 0.45;
    const spare = aim < 0.25;
    const lively = aim > 0.75;
    const tail = bar >= release;
    const firstClimb = bar >= 16 && bar < rest;
    const lull = bar >= rest && bar < turn;
    const dropout = reprise !== undefined && bar >= reprise - 4 && bar < reprise;
    const roll = full && (bar + 1 === crest || bar + 1 === reprise);
    const crested = bar >= crest && !dropout && !tail;
    const peak = crested && full;
    const turning = bar >= turn && (bar < crest || (crested && !full));
    const level = shape(tail ? 0.3 - (bar - release) * 0.014
      : dropout ? 0.23 + 0.04 * (bar - crest - 8)
      : crested ? 0.9 + 0.1 * (bar - crest) / (release - crest - 1)
      : turning ? 0.31 + 0.54 * (bar - turn) / (crest - turn)
      : lull ? 0.13 + 0.16 * (bar - rest) / (turn - rest)
      : firstClimb ? 0.38 + 0.29 * (bar - 16) / (rest - 16)
      : 0.14 + 0.015 * bar, energyAt(course, bar));
    energy.push(level);
    const cycle = peak ? ((bar - crest) % 16 < 8 ? rise : home)
      : turning ? rise : bar >= 16 ? away : home;
    const span = peak || (turning && full && bar >= crest - 8) ? 1 : tail || lull || dropout ? 4 : 2;
    const root = shade(tail ? coda[Math.floor((bar - release) / 4)] : cycle[Math.floor(bar / span) % 4], mood);
    const third = root === -3 && mood <= 0.8 ? 0 : root + 2;
    const fifth = root + 4;
    const ring = (animal: AnimalId, time: number, degree: number, dur: number, vel: number, art?: NoteEvent["art"]) =>
      play(animal, at + time, pitch(degree), dur, vel, art);
    // Darker melodies sit lower in the same scale, brighter ones higher.
    const tilt = Math.round((mood - 0.5) * 4);
    const rung = (i: number) => ladder[Math.max(0, Math.min(ladder.length - 1, i + tilt))];

    // Rusty opens the pedal on beat one. Tuck takes the same figure in reverse after the
    // first crescendo, stretching it to four bars. Rusty's second pass adds a higher layer.
    if (bar === 0 || bar === turn - 4 || bar === turn) {
      pulse.forEach((t, i) => {
        const touch = i % 4 === 0 ? 0.55 : 0.46;
        if (lull) ring("elephant", t * 2, opening[opening.length - 1 - i], 3.5, touch, "legato");
        else ring("fox", t, opening[i] + (turning ? 7 : 0), 2.2, touch);
      });
    }
    // First two pitches of the answer, then a closer, quicker reply to Rusty.
    if (bar === 1) ring("cat", 0.5, rung(answer[0]), 3, 0.47);
    if (bar === 3) ring("cat", 1.5, rung(answer[1]), 2, 0.43);
    if (bar === 5) {
      ring("cat", 0.5, rung(answer[1]), 1.25, 0.4);
      ring("cat", grouped ? 2 : 1.5, rung(answer[2]), 3, 0.47);
    }
    if (bar === 7) ring("cat", 0.5, rung(answer[3]), 2.5, 0.42);
    if (bar === 4 || bar === 12) {
      ring("fox", 0.5, rung(answer[2]), 2.5, 0.49);
      ring("fox", 3.5, rung(answer[3]), 2, 0.46);
    }

    // Mochi records the answer high on the right. It changes hands, rises, and finally
    // breaks into sixteenths. At the very end, piano remembers the first few notes.
    const answerBar = (firstClimb || turning) && bar % 8 === 0;
    if (bar === 8 || answerBar || ((peak || dropout) && bar % 4 === 0) || bar === release + 8) {
      const written = bar === 8 || turning ? "cat" : tail ? "bear" : dropout ? "elephant" : "fox";
      const lift = peak ? (bar === release - 4 ? 3 : ((bar - crest) / 4) % 3)
        : bar === 16 ? -2 : turning ? Math.min(3, (bar - turn) / 8) : 0;
      // Mochi's first answer is going onto tape, so a chosen leader doubles it.
      const singers = !lead || lead === written ? [written] as const : bar === 8 ? [written, lead] as const : [lead];
      for (const animal of singers) reply.forEach((t, i) => {
        if (tail && i >= 4) return;
        // At alternate peaks, answer from the far end of the phrase.
        const reverse = peak && (bar - crest) % 8 === 4;
        const p = fit(animal, pitch(rung(answer[reverse ? answer.length - 1 - i : i] + lift)));
        const dur = (reply[i + 1] ?? 15) - t;
        const vel = (0.36 + 0.46 * level) * (animal === lead ? 1.2 : 1);
        if (dropout) play(animal, at + t, p, dur + 0.75, vel, animal === "elephant" || animal === "fox" ? "legato" : undefined);
        else if (!peak || animal === "bunny") play(animal, at + t, p, dur, vel);
        else if (animal !== "fox") {
          // Hammers and mallets die away under a full kit. Rock in octaves to keep the note up.
          const octave = fit(animal, p + 12);
          for (let i = 0; i * 0.5 < dur; i++) play(animal, at + t + i * 0.5, i % 2 ? octave : p, 1, vel * (i ? 0.88 : 1));
        } else {
          for (const n of tremolo({ pitch: p, start: t, dur, vel })) play(animal, at + n.start, p, n.dur, n.vel);
        }
      });
    } else if (lead && bar % PHRASE === 0 && !tail && bar > 0 && !(lead === "fox" && bar < 16)) {
      // Between answers the leader holds the thread, half of the line at a time.
      const half = bar % 8 ? 3 : 0;
      for (let i = 0; i < 3; i++) {
        play(lead, at + 0.5 + 4 * i, fit(lead, pitch(rung(answer[half + i]))), i < 2 ? 4 : 6, (0.34 + 0.4 * level) * 1.2);
      }
    }

    // Some movements lean into 3+3+2 across the straight eighths. Displace
    // the picking a sixteenth behind the accents in the kick and bass.
    const accent = (t: number) => t % (grouped ? 1.5 : 1) === 0;
    const stop = roll ? 3.5 : 4;
    if (firstClimb || (turning && bar >= turn + 4) || peak || (lively && (lull || (bar >= 12 && bar < 16)))) {
      const step = level > 0.6 ? 0.5 : spare ? 2 : 1;
      const picking = grouped
        ? [root, fifth, third + 7, root + 7, fifth, root, fifth, root + 7]
        : [root, fifth, root + 7, third + 7, root + 7, fifth, third + 7, fifth];
      for (let t = 0; t < stop; t += step) {
        const touch = (0.34 + 0.32 * level) * (accent(t) ? 1 : 0.78);
        ring(turning && lead !== "fox" ? "fox" : "cat", t + step / 2, picking[t / step], step * 2.8, touch);
      }
    }
    if (peak || (bar >= 8 && bar < crest && !lull && bar % 2 === 0)) {
      for (const t of peak ? [0, 2.5] : [0]) {
        ring("elephant", t, root, 2.8, 0.31 + 0.4 * level);
        ring("elephant", t + 0.025, fifth, 2.7, 0.27 + 0.37 * level);
      }
    }
    if (bar === release || bar === rest) {
      play("owl", at, DRUM.kick, 0.25, (bar === rest ? 0.55 : 0.82) * landing);
      play("owl", at, DRUM.crash, 0.25, (bar === rest ? 0.46 : 0.78) * landing);
    }
    if (bar === release) {
      for (const degree of [root, fifth, third + 7]) ring("elephant", 0, degree, 6, 0.68 * landing);
    }
    if (bar >= 4 && (!lull || lively) && !dropout && bar <= release) {
      const step = peak ? 0.5 : level > 0.68 ? 1 : level > 0.42 ? 2 : 4;
      for (let t = 0; t < stop; t += step) {
        const pickup = peak && t === 3.5 && bar % 4 === 3;
        ring("frog", t, (pickup ? fifth : root) - 7, 0.94 * step, (0.3 + 0.53 * level) * (accent(t) ? 1 : 0.74));
      }
    }
    drums(play, bar, level, roll, grouped, rng);

    // Slow-moving inner voices leave the guitar registers clear. The strings trade the
    // sustained line while the hammers and mallets catch just the ends of phrases.
    if (bar % span === 0) {
      const keys = level > 0.47 ? "raccoon" : "deer";
      ring(keys, 0, fifth, 4 * span, 0.26 + 0.23 * level);
      ring(keys, 0, root + 7, 4 * span, 0.25 + 0.2 * level);
      if (bar >= 8 && bar < release + 12) {
        if (bar % 8 < 4 || peak) ring("sheep", 0, third, 4 * span, 0.29 + 0.29 * level);
        else ring("bunny", 0, third + 7, 4 * span, 0.28 + 0.31 * level);
      }
    }
    if (bar % 4 === 2 && bar < crest) {
      ring("bear", 0, root, 3, 0.33 + 0.24 * level);
      ring("bear", 0.5, third + 7, 2.5, 0.3 + 0.24 * level);
    }
    if (bar % 4 === 3 && !roll && !peak && bar < release + 12) {
      ring("penguin", rng.pick([1.5, 2.5, 3]), fifth + 7, 3, 0.3 + 0.22 * level);
    }
    // Bruno and Tuck anticipate the next tape at half speed, its last swell
    // still ringing through the same delay when Rusty picks up the motif.
    if (bar === release + 12) {
      next.pulse.forEach((t, i) => {
        if (i < 3) ring("bear", t * 2, next.opening[i], 3, 0.35);
        else ring("elephant", t * 2, next.opening[i], 4, 0.42, "legato");
      });
    }
  }

  const notes = live.concat(loops.flatMap((loop) => playback(live, loop)));
  notes.sort((a, b) => a.start - b.start);
  return { tempo, beats, notes, loops, energy, leads };
}
