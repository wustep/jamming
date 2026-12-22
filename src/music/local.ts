import { DEFAULT_DIRECTOR_MODEL, DEFAULT_PLAYER_MODEL } from "@/ai/models";
import { ritFor } from "./ending";
import { buildFrame } from "./form";
import { INSTRUMENTS } from "./instruments";
import { generateMotif, motifFromText, transposeMotif } from "./motif";
import { narrateLocal } from "./narrate";
import { planLocal } from "./planner";
import { realize, type RealizeIssue } from "./realize";
import { makeRng } from "./rng";
import { getPreset } from "./presets";
import { getStandard } from "./standards";
import { STYLES, swingAt } from "./styles";
import { mod, pcOf } from "./theory";
import type { Frame, Member, Motif, NoteEvent, Score, StyleId, TroopSettings } from "./types";

export function defaultSettings(members: Member[]): TroopSettings {
  const style = STYLES.swing;
  const leader = members.find((m) => INSTRUMENTS[m.instrument].fn === "melodic") ?? members[0];
  return {
    mode: "improviser",
    style: "swing",
    bars: 16,
    tempo: style.tempo.default,
    key: { ...style.key },
    meter: { beats: 4 },
    standard: null,
    leaderId: leader?.id ?? "",
    soloists: members.filter((m) => m.id !== leader?.id && m.instrument !== "drums" && m.instrument !== "bass").map((m) => m.id).slice(0, 2),
    bestOf: 4,
    seed: 1,
    directorModel: DEFAULT_DIRECTOR_MODEL,
    playerModel: DEFAULT_PLAYER_MODEL,
    phraseBars: 4,
  };
}

export function motifForFrame(frame: Frame, members: Member[], rng = makeRng(1)): Motif {
  const std = getStandard(frame.standard);
  const leader = members.find((m) => m.id === frame.leaderId) ?? members[0];
  const inst = INSTRUMENTS[leader?.instrument ?? "trumpet"];
  const firstChord = frame.chords[0][0].symbol;
  if (std?.motif) {
    let m = motifFromText(std.motif, frame.meter.beats, firstChord, `${std.name} (the head)`);
    let semis = mod(pcOf(frame.key.tonic) - pcOf(std.key.tonic), 12);
    if (semis > 6) semis -= 12;
    if (semis) m = transposeMotif(m, semis, frame.key);
    // put it in the leader's register
    const center = m.notes.reduce((s, n) => s + n.pitch, 0) / Math.max(1, m.notes.length);
    const want = (inst.sweet[0] + inst.sweet[1]) / 2;
    const oct = Math.round((want - center) / 12) * 12;
    if (oct) m = transposeMotif(m, oct, frame.key);
    return m;
  }
  // the tune sits in the upper middle of the leader's voice, over the band. A melody instrument
  // whose comfortable range starts low sings it where its melodies live: from the bottom of that
  // range, a cello's tune sat under the piano's comping. (A keyboard voices its own hands.)
  // A post-rock tune sings near the top of the voice, over the guitars' wash (a guitar leads from
  // its solo register, not where it comps).
  const high = frame.style === "postrock";
  const voice = (inst.fn === "melodic" && inst.sweet[0] + 5 < 55) || (high && inst.id === "guitar") ? (inst.solo ?? inst.sweet) : inst.sweet;
  const range: [number, number] = high ? [voice[0] + 9, Math.min(voice[1], voice[0] + 26)] : [voice[0] + 5, Math.min(voice[1], voice[0] + 22)];
  return generateMotif(STYLES[frame.style], frame.key, firstChord, frame.meter.beats, range, rng);
}

export function newScoreId() {
  // A take's identity, not its music: two takes from the same seed are still two takes.
  // eslint-disable-next-line no-restricted-properties
  return `take-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export interface LocalResult {
  score: Score;
  issues: RealizeIssue[];
  timings: { frameMs: number; planMs: number; realizeMs: number };
}

/**
 * What a local take is called: its style, and the tune when it plays a standard. Played like an
 * artist, the take says who (the takes list does too), unless the caller names them itself.
 */
export function takeTitle(style: StyleId, standard: string | null, preset?: string | null): string {
  const tune = getStandard(standard)?.name;
  return `${getPreset(preset)?.name ?? STYLES[style].name}${tune ? ` · ${tune}` : ""}`;
}

/** The furthest a key change goes up: a whole step. */
const MOST_LIFT = 2;

/** How far the tune can go up before its top note runs off the leader's instrument (semitones). */
function headroom(frame: Frame, members: Member[], parts: Record<string, NoteEvent[]>): number {
  const leader = members.find((m) => m.id === frame.leaderId);
  if (!leader) return 0;
  const lead = (bar: number) => frame.slots[bar]?.[leader.id] === "lead" && bar < (frame.lift?.bar ?? frame.bars);
  const top = Math.max(0, ...(parts[leader.id] ?? []).filter((n) => lead(Math.floor(n.start / frame.meter.beats + 1e-9))).map((n) => n.pitch));
  return INSTRUMENTS[leader.instrument].range[1] - top;
}

/** The stub band: plays a full chart with no model calls. Same settings + seed = same take. */
export function generateLocal(settings: TroopSettings, members: Member[], lifts = MOST_LIFT): LocalResult {
  const t0 = performance.now();
  const frame = buildFrame(settings, members, { lifts });
  const t1 = performance.now();
  const rng = makeRng(settings.seed);
  const motif = motifForFrame(frame, members, rng.fork("motif"));
  const plan = planLocal(frame, members, motif, rng.fork("plan"));
  const t2 = performance.now();
  const res = realize({ frame, members, plan, motif, seed: settings.seed });
  // a tune already at the top of the horn has no step left to go up: a smaller one, or none
  const room = frame.lift ? headroom(frame, members, res.parts) : lifts;
  if (frame.lift && frame.lift.semis > room) return generateLocal(settings, members, Math.max(0, room));
  const style = STYLES[settings.style];
  const score: Score = {
    id: newScoreId(),
    title: takeTitle(settings.style, frame.standard, settings.preset),
    // eslint-disable-next-line no-restricted-properties -- when it was made, not what it plays
    createdAt: Date.now(),
    settings,
    members,
    frame,
    plan,
    motif,
    swing: swingAt(style, frame.tempo, settings.swingFeel),
    rit: ritFor(frame),
    parts: res.parts,
    chat: narrateLocal(frame, plan, members, rng.fork("narrate")),
    engine: "local",
    notes: [`Local engine, seed ${settings.seed}.`],
  };
  return { score, issues: res.issues, timings: { frameMs: t1 - t0, planMs: t2 - t1, realizeMs: res.ms } };
}
