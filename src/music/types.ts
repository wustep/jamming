// Core contract for the troop. Everything (local engine, AI pipelines, audio,
// sheet music, animation rig) speaks in these types.
//
// Time is measured in beats (quarter notes) from the start of the chart.
// Bars are 0-indexed internally and 1-indexed anywhere a human or model sees them.

import type { BookId } from "./harmony-books";
import type { FeelId } from "./playing";
import type { PresetId } from "./presets";

export type InstrumentId =
  | "piano"
  | "bass"
  | "drums"
  | "trumpet"
  | "sax"
  | "trombone"
  | "clarinet"
  | "flute"
  | "violin"
  | "cello"
  | "guitar"
  | "vibes"
  | "organ"
  | "pad";

export type AnimalId =
  | "bear"
  | "fox"
  | "bunny"
  | "frog"
  | "owl"
  | "cat"
  | "elephant"
  | "penguin"
  | "sheep"
  | "raccoon"
  | "deer";

export type StyleId =
  | "pop"
  | "swing"
  | "bossa"
  | "funk"
  | "neworleans"
  | "minimal"
  | "baroque"
  | "ambient"
  | "postrock";

export type Mode = "improviser" | "composer";

/** What a player is doing in a bar. Locked slots (lead/solo) come from the frame. */
export type Role =
  | "lead" // states / restates the motif (the head)
  | "solo" // improvises on transforms of the motif
  | "comp" // chordal accompaniment
  | "bass" // bass line
  | "groove" // drums keeping time
  | "counter" // counter-line / guide tones / riff under the lead
  | "pad" // sustained harmony
  | "fill" // short fill at a phrase end
  | "trade" // trading short phrases (drums or horns)
  | "rest";

export type Dynamic = "pp" | "p" | "mp" | "mf" | "f" | "ff";

/** Instrument family decides default role and which patterns apply. */
export type InstrumentFunction = "rhythm" | "bass" | "chordal" | "melodic";

export interface Member {
  id: string;
  animal: AnimalId;
  name: string;
  instrument: InstrumentId;
}

export interface NoteEvent {
  /** MIDI pitch. For drums, General MIDI percussion numbers (36 kick, 38 snare, 42 hat, 51 ride...). */
  pitch: number;
  /** Absolute start in beats (straight grid; swing is applied at playback). */
  start: number;
  /** Duration in beats. */
  dur: number;
  /** Velocity 0..1 */
  vel: number;
  /**
   * "pizz" = plucked (bowed strings); "roll" = a roll (on a cymbal, soft mallets swelling up to
   * the note's end, where it peaks); everything else is a dynamic/length articulation.
   */
  art?: "accent" | "staccato" | "ghost" | "legato" | "pizz" | "roll";
  /** A note of a tune's written melody: the band's own fixes never move it. */
  written?: true;
  /** Slurred to the note before it, under one bow or on one breath: no new attack. */
  slur?: true;
  /** Part of a drum fill or roll, by name (patterns/drums.ts marks them, so teach.ts can say which). */
  move?: DrumMove;
}

/**
 * The fills and rolls a drummer plays at the end of a phrase, and the cymbal roll under a big
 * last chord ("ring"). Each is a technique with a name (teach.ts).
 */
export type DrumMove = "run" | "setup" | "drag" | "toms" | "press" | "ghosts" | "hats" | "rim" | "roll" | "ring";

export interface ChordChange {
  /** Beat offset within the bar (0 = downbeat). */
  beat: number;
  /** Chord symbol, e.g. "Cm7", "F7b9", "Bbmaj7", "G7/B". */
  symbol: string;
}

export type SectionKind = "intro" | "head" | "solo" | "trade" | "vamp" | "out" | "tag";

export interface Section {
  name: string; // "Head", "Solo · Fox", "Out chorus"
  kind: SectionKind;
  start: number; // bar index
  length: number; // bars
  /** For solo/trade sections: who is featured (a trade: the horns in turn, then the drummer). */
  featured?: string[];
  /** For trade sections: bars per turn (trading 4s or 2s). */
  turn?: number;
}

export type Texture =
  | "sparse"
  | "groove"
  | "build"
  | "peak"
  | "breakdown"
  | "tutti"
  | "stoptime"
  | "ostinato";

export interface BarPlan {
  index: number;
  section: string;
  chords: ChordChange[];
  roles: Record<string, Role>;
  texture: Texture;
  dynamic: Dynamic;
  /** Short human note shown in the debug view, e.g. "Fox answers the motif a 3rd up". */
  cue?: string;
  /** What each member plays in this bar: a directive ("@walk", "@motif invert"), compact notes, or a drum grid. */
  directives?: Record<string, string>;
}

/** A short melodic cell everybody refers back to. Stored as concrete notes relative to beat 0. */
export interface Motif {
  notes: NoteEvent[]; // start relative to motif start
  /** Length in beats (may include trailing rest). */
  length: number;
  /** Chord the motif was written over (for re-harmonising transforms). */
  chord: string;
  /** Compact text form, as the model or generator wrote it. */
  text: string;
  description?: string;
}

export type MotifTransform =
  | "state"
  | "transpose"
  | "sequence"
  | "invert"
  | "retrograde"
  | "augment"
  | "diminish"
  | "fragment"
  | "additive"
  | "displace"
  | "ornament"
  | "rhythm";

export interface ChatMessage {
  id: string;
  from: string; // member id, or "director" / "critic" / "system"
  to?: string; // member id or "band"
  text: string;
  /** Bar where this was "said" during playback (speech bubble timing). */
  bar?: number;
  phase: "setup" | "count-off" | "jam" | "review";
}

export interface CriticScore {
  candidate: number;
  score: number; // 0..10
  distinctiveness: number;
  coherence: number;
  notes: string;
}

export interface KeySig {
  tonic: string; // "C", "Bb", "F#"
  mode: "major" | "minor";
}

export interface Meter {
  beats: number; // beats per bar (4 or 3)
}

export interface TroopSettings {
  mode: Mode;
  style: StyleId;
  bars: number; // locked length
  tempo: number;
  key: KeySig;
  meter: Meter;
  standard: string | null; // id from standards.ts
  leaderId: string;
  soloists: string[]; // member ids in solo order
  bestOf: number; // composer critic candidates (1 = off)
  seed: number;
  directorModel: string;
  playerModel: string;
  phraseBars: number; // improviser: bars per conversational round
  /** How hard swung 8ths lean (swing and New Orleans; absent = the style's own). */
  swingFeel?: SwingFeel;
  /** How it's played (touch, rubato, a line's habits; see playing.ts). Absent = the style's own. */
  feel?: FeelId;
  /** The harmony book a free chart's changes are built from (harmony-books.ts). Absent = the style's own. */
  harmony?: BookId;
  /** The artist preset these settings came from, if any (presets.ts). */
  preset?: PresetId;
  /**
   * The style was picked (a style, an artist, or asked for in words): a new tune is played in it.
   * Until then a tune comes in its own style (Girl from Ipanema as a bossa).
   */
  styleChosen?: boolean;
  /** The key was picked: a new style or artist keeps it rather than bringing its own. */
  keyChosen?: boolean;
}

export type SwingFeel = "light" | "medium" | "hard";

/** The locked, code-built skeleton: length, form, harmony, and lead/solo slots. */
export interface Frame {
  bars: number;
  meter: Meter;
  tempo: number;
  key: KeySig;
  style: StyleId;
  /** The playing feel, when the chart picked one other than its style's. */
  feel?: FeelId;
  standard: string | null;
  sections: Section[];
  chords: ChordChange[][]; // per bar
  leaderId: string;
  /** Locked role per bar per member for lead/solo/trade slots; others decided by planner. */
  slots: Record<string, Role>[];
  /** Bars of rhythm-section intro before a standard's first chorus (the form starts after them). */
  intro?: number;
  /** The key change into the last chorus: from `bar` on, everything is `semis` higher, in `key`. */
  lift?: Lift;
}

export interface Lift {
  bar: number;
  semis: number;
  key: KeySig;
}

/** One generated, playable chart. */
export interface Score {
  id: string;
  title: string;
  createdAt: number;
  settings: TroopSettings;
  members: Member[];
  frame: Frame;
  plan: BarPlan[];
  motif: Motif;
  swing: number; // 0.5 straight .. 0.68 hard swing (fraction of the beat given to the first 8th)
  parts: Record<string, NoteEvent[]>;
  chat: ChatMessage[];
  engine: "local" | "ai";
  critic?: { scores: CriticScore[]; chosen: number; summary: string };
  /** Free-form generation notes visible in debug. */
  notes: string[];
  /**
   * Ritardando into the ending (beats): the beat gets longer from `from` until it's `slow`
   * times its length at `to`, and stays there. Absent = in tempo throughout.
   */
  rit?: { from: number; to: number; slow: number };
}

// ─── Animation contract ──────────────────────────────────────────────────────

export interface ActiveNote {
  pitch: number;
  vel: number;
  /** Seconds since onset. */
  age: number;
  /** 0..1 progress through the note's duration. */
  progress: number;
  /** Duration in seconds. */
  durSec: number;
  art?: NoteEvent["art"];
}

/** An onset that hasn't sounded yet. */
export interface UpcomingOnset {
  pitch: number;
  vel: number;
  /** Seconds until it sounds. */
  inSec: number;
  art?: NoteEvent["art"];
}

export interface OnsetInfo {
  pitch: number;
  vel: number;
  /** Seconds since onset. */
  age: number;
  art?: NoteEvent["art"];
}

/** Computed every animation frame for each member and handed to their sprite. */
export interface MemberFrameState {
  playing: boolean; // transport running
  beat: number; // absolute beat (float), negative during count-in
  beatPhase: number; // 0..1 inside current beat
  bpm: number;
  beatsPerBar: number;
  /** Notes sounding right now. */
  active: ActiveNote[];
  /** Most recent onsets, newest first (up to ~6), including ones that have ended. */
  recent: OnsetInfo[];
  /** Seconds until the next onset for this member (Infinity if none). Lets the rig anticipate (lift a stick, take a breath). */
  nextOnsetIn: number;
  nextPitch: number | null;
  /**
   * Every onset in the next ~0.6 s, soonest first (chords included). Lets a rig give each
   * hand its own next note, instead of only the very next onset of the whole part.
   */
  upcoming?: UpcomingOnset[];
  role: Role;
  /** 0..1 loudness of the current bar. */
  energy: number;
  /** True during this member's solo/lead slot. */
  featured: boolean;
  /**
   * Where the spotlight is, relative to this player, in SCREEN terms: negative = toward the
   * left of the screen (lower x), positive = toward the right; magnitude 0..1 grows with distance.
   * 0 when they are the featured player or nobody is. Listeners glance that way.
   */
  lookX?: number;
  /**
   * A bowed line's bow stroke (bowing.ts), from its first note to the end of its last: which way
   * it goes and how far through it the bow is. Between strokes it's the next one (`inSec` until
   * it starts, progress 0), so the bow can be set for it. Absent for parts bowed note by note.
   */
  stroke?: { id: number; dir: 1 | -1; progress: number; durSec: number; inSec: number };
  /** The phrase a bowed line is in: how far through it (0..1), and where its high point falls. */
  phrase?: { progress: number; peak: number; durSec: number };
  /** A drummer holding soft mallets instead of sticks (the style plays them). */
  mallets?: boolean;
}
