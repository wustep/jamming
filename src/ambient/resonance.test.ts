import { describe, expect, it } from "vitest";
import { DRUM } from "@/music/instruments";
import { hz, pluck, SAMPLE_RATE, strike } from "./resonance";

function rms(data: Float32Array) {
  let sum = 0;
  for (const x of data) sum += x * x;
  return Math.sqrt(sum / data.length);
}

// Measure the energy in one frequency over the first half-second of a pluck.
function power(data: Float32Array, frequency: number) {
  let re = 0, im = 0;
  const step = 2 * Math.PI * frequency / SAMPLE_RATE;
  for (let i = 0; i < SAMPLE_RATE / 2; i++) {
    re += data[i] * Math.cos(step * i);
    im += data[i] * Math.sin(step * i);
  }
  return re * re + im * im;
}

describe("synthesized instrument bank", () => {
  it("keeps the fundamental in tune from the bass through the high strings", () => {
    for (const [animal, pitch] of [["frog", 33], ["fox", 48], ["cat", 84], ["elephant", 57], ["penguin", 72], ["bear", 60]] as const) {
      const data = pluck(animal, pitch);
      const fundamental = power(data, hz(pitch));
      expect(fundamental).toBeGreaterThan(20 * Math.max(power(data, hz(pitch - 1)), power(data, hz(pitch + 1))));
      expect(rms(data.subarray(0, SAMPLE_RATE / 10))).toBeGreaterThan(0.2);
      expect(rms(data.subarray(-SAMPLE_RATE / 10))).toBeLessThan(0.02);
    }
  });

  it("alternates the colour of tremolo without a jump in level", () => {
    const down = pluck("fox", 60);
    const up = pluck("fox", 60, "up");
    const attack = (samples: Float32Array) => rms(samples.subarray(0, SAMPLE_RATE / 10));
    expect(attack(up)).toBeCloseTo(attack(down), 2);
    // The regular pick falls near the node of the fifth harmonic.
    expect(power(up, 5 * hz(60))).toBeGreaterThan(2 * power(down, 5 * hz(60)));
    expect(up.length / SAMPLE_RATE).toBeGreaterThan(0.25 * 60 / 68 + 0.16);
  });

  it("hides the pick on volume swells, sustains through a bar, then fades cleanly", () => {
    const swell = pluck("elephant", 57, "swell");
    const window = (seconds: number) =>
      rms(swell.subarray(seconds * SAMPLE_RATE, (seconds + 0.1) * SAMPLE_RATE));
    expect(window(0)).toBeLessThan(0.02);
    expect(window(0.65)).toBeGreaterThan(0.15);
    expect(window(3.5)).toBeGreaterThan(0.06);
    expect(window(5.9)).toBeLessThan(0.01);
  });

  it("gives a crash time to open and ring after the closed hat has faded", () => {
    const hat = strike(DRUM.hatClosed);
    const crash = strike(DRUM.crash);
    expect(rms(hat)).toBeGreaterThan(0.01);
    expect(hat.length).toBeLessThan(SAMPLE_RATE / 2);
    expect(rms(crash.subarray(SAMPLE_RATE, SAMPLE_RATE * 2))).toBeGreaterThan(0.01);
    expect(rms(crash.subarray(-SAMPLE_RATE / 10))).toBeLessThan(0.005);
  });
});
