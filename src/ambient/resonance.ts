import { DRUM } from "@/music/instruments";
import { makeRng } from "@/music/rng";

// Build the struck and plucked sounds as the band needs them. Each sample
// serves three adjacent frets, keeping the bank bounded across movements.
export const SAMPLE_RATE = 24000;
export const hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** Two previous samples suffice to continue this damped sinusoid. The inner
 * loop avoids trig even for very long string and cymbal tails. */
function ring(out: Float32Array, frequency: number, level: number, decay: number) {
  if (frequency > 9600) return;
  const phase = (2 * Math.PI * frequency) / SAMPLE_RATE;
  const loss = Math.exp(-1 / (decay * SAMPLE_RATE));
  const a = 2 * Math.cos(phase) * loss;
  const b = loss * loss;
  let prev = 0;
  let current = level * Math.sin(phase);
  const length = Math.min(out.length, Math.ceil(7 * decay * SAMPLE_RATE));
  for (let i = 0; i < length; i++) {
    out[i] += current;
    const next = a * current - b * prev;
    prev = current;
    current = next;
  }
}

// An overtone dies when its node falls at the pick (or hammer) or the pickup.
// Rusty plays by the neck, Mochi near the bridge.
const STRINGS = {
  fox:      { pick: 0.19, pickup: 0.24, stiffness: 0.000045, decay: 1.58 },
  cat:      { pick: 0.14, pickup: 0.17, stiffness: 0.000072, decay: 1.36 },
  elephant: { pick: 0.23, pickup: 0.21, stiffness: 0.000032, decay: 1.74 },
  frog:     { pick: 0.29, pickup: 0.33, stiffness: 0.00012, decay: 1.6 },
  bear:     { pick: 0.12, pickup: 0,    stiffness: 0.00028, decay: 1.7 },
};

export type Stroke = "down" | "up" | "swell";

export function pluck(animal: keyof typeof STRINGS | "penguin", pitch: number, stroke: Stroke = "down") {
  // Upstrokes occur only in sixteenth-note tremolo. Cache just enough
  // for the note and its release, even when played back a fret lower.
  const out = new Float32Array((stroke === "up" ? 0.6 : 6) * SAMPLE_RATE);
  const f = hz(pitch);
  if (animal === "penguin") {
    // The first overtone of a tuned vibraphone bar is two octaves up.
    ring(out, f, 0.68, 1.45);
    ring(out, 4 * f, 0.21, 0.15);
    ring(out, 9.87 * f, 0.07, 0.055);
    return out;
  }

  const { pick, pickup, stiffness, decay } = STRINGS[animal];
  // Across the return stroke the pick lands closer to the bridge. A volume
  // pedal swell hides the pick and lets the string sing under compression.
  const contact = stroke === "up" ? pick - 0.035 : pick;
  const sustain = stroke === "swell" ? decay * 2.4 : decay;
  const piano = animal === "bear";
  const rng = makeRng(pitch);
  for (let n = 1; n <= 24; n++) {
    // Stiff steel goes progressively sharp as it rings higher. The brightest
    // harmonics dissipate first, leaving a much rounder sound behind the pick.
    const partial = f * n * Math.sqrt(1 + stiffness * (n * n - 1));
    const weight = Math.sin(Math.PI * contact * n) * (piano ? 1 : Math.sin(Math.PI * pickup * n));
    const amp = weight / n ** (piano ? 1.45 : 1.35);
    const tau = sustain / (1 + 0.055 * (n * n - 1) + partial / 2100);
    ring(out, partial, amp, tau);
    // A piano's second string, or the much weaker second plane of vibration
    // of a single string. Small differences of tuning give a slow shimmer.
    if (n <= 5) ring(out, partial * (1 + (rng.next() + 0.5) * 0.0014), amp * (piano ? 0.7 : 0.23), tau);
  }

  let power = 0;
  const attack = SAMPLE_RATE / 10;
  for (let i = 0; i < attack; i++) power += out[i] ** 2;
  const scale = 0.38 / Math.sqrt(power / attack);
  // Short, aperiodic contact with the string before it settles.
  let pickNoise = 0;
  const fade = SAMPLE_RATE * (stroke === "swell" ? 0.85 : 0.05);
  for (let i = 0; i < out.length; i++) {
    out[i] *= scale * Math.min(1, (out.length - i) / fade);
    if (stroke === "swell") {
      const t = Math.min(1, i / (0.68 * SAMPLE_RATE));
      out[i] *= t * t * (3 - 2 * t);
    } else if (i < 900) {
      pickNoise = 0.72 * pickNoise + (rng.next() - 0.5);
      out[i] += pickNoise * (piano ? 0.05 : 0.12) * Math.exp(-i / 180);
    }
  }
  return out;
}

const SKINS: Record<number, number> = {
  [DRUM.kick]: 54, [DRUM.snare]: 186, [DRUM.floorTom]: 82,
  [DRUM.lowTom]: 103, [DRUM.midTom]: 127, [DRUM.highTom]: 153,
};

export function strike(pitch: number) {
  const rng = makeRng(pitch);
  const f = SKINS[pitch];
  const kick = pitch === DRUM.kick;
  const snare = pitch === DRUM.snare;
  const crash = pitch === DRUM.crash;
  const ride = pitch === DRUM.ride;
  const decay = f ? (kick ? 0.14 : snare ? 0.09 : 0.23)
    : crash ? 0.74 : ride ? 0.48 : pitch === DRUM.hatOpen ? 0.2 : 0.038;
  const out = new Float32Array(Math.ceil(7 * decay * SAMPLE_RATE));
  if (f) {
    // A skin has non-harmonic modes and a short impact. The wires under the
    // snare keep rattling for most of its decay.
    ring(out, f, kick ? 0.97 : 0.68, decay);
    ring(out, f * 1.59, kick ? 0.19 : 0.42, decay * 0.77);
    ring(out, f * 2.14, 0.22, 0.038);
    ring(out, f * 3.72, 0.15, 0.027);
    ring(out, 1750, 0.17, 0.0045);
  } else {
    // Different modes of the metal die away independently. A ride has a small
    // distinct bell, a crash takes longer to open out.
    for (let i = 0; i < 45; i++) {
      ring(out, rng.int(ride || crash ? 780 : 3400, 9500), 0.026, decay * (0.22 + rng.next()));
    }
    if (ride) ring(out, 2870, 0.21, 0.058);
  }
  let low = 0;
  const noiseDecay = snare ? 0.113 : f ? 0.008 : decay;
  const volume = snare ? 0.95 : f ? 0.32 : crash ? 0.64 : 0.42;
  for (let i = 0; i < out.length; i++) {
    const noise = rng.next() * 2 - 1;
    low += (noise - low) * (f ? 0.14 : 0.67);
    out[i] += (noise - low) * volume * Math.exp(-i / (noiseDecay * SAMPLE_RATE));
    out[i] *= Math.min(1, i / (crash ? 460 : 28));
  }
  return out;
}
