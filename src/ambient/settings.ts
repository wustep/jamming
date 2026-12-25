import type { AnimalId } from "@/music/types";

/** Who can carry the tune, each in their own register. */
export const LEADS = ["fox", "bear", "bunny", "penguin"] as const satisfies readonly AnimalId[];
export type Lead = (typeof LEADS)[number];

/** Directions for the players. They finish the phrase they're in, then follow.
 * At 0.5 (and with nobody singled out) they play the piece as written. */
export interface Guide {
  energy: number;
  mood: number;
  pace: number;
  lead: Lead | null;
}

/** Faders for whatever is sounding now. At 0.5 the mix is as it was balanced. */
export interface Mix {
  space: number;
  tone: number;
  drums: number;
}

export const GUIDE: Guide = { energy: 0.5, mood: 0.5, pace: 0.5, lead: null };
export const MIX: Mix = { space: 0.5, tone: 0.5, drums: 0.5 };

export const sameGuide = (a: Guide, b: Guide) =>
  a.energy === b.energy && a.mood === b.mood && a.pace === b.pace && a.lead === b.lead;

export interface Settings {
  volume: number;
  guide: Guide;
  mix: Mix;
}

const KEY = "jamming:ambient:v1";

/** Anything missing, damaged or from another version falls back to its default. */
export function readSettings(raw: string | null): Settings {
  let saved: { volume?: unknown; guide?: Record<string, unknown>; mix?: Record<string, unknown> } | null = null;
  try {
    saved = JSON.parse(raw ?? "null");
  } catch { /* start again from the defaults */ }
  const level = (value: unknown, otherwise: number) =>
    typeof value === "number" && value >= 0 && value <= 1 ? value : otherwise;
  const { guide, mix } = saved ?? {};
  return {
    // A visitor who left on mute would otherwise come back to a silent page.
    volume: level(saved?.volume, 0) || 0.8,
    guide: {
      energy: level(guide?.energy, GUIDE.energy),
      mood: level(guide?.mood, GUIDE.mood),
      pace: level(guide?.pace, GUIDE.pace),
      lead: LEADS.find((animal) => animal === guide?.lead) ?? null,
    },
    mix: {
      space: level(mix?.space, MIX.space),
      tone: level(mix?.tone, MIX.tone),
      drums: level(mix?.drums, MIX.drums),
    },
  };
}

export function loadSettings(): Settings {
  try {
    return readSettings(localStorage.getItem(KEY));
  } catch {
    return readSettings(null); // storage can be blocked altogether
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* private window or full: they last for this visit */ }
}
