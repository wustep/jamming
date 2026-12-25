import { expect, it } from "vitest";
import { Pulse } from "./pulse";

it("spreads a change of tempo over the phrase, and reads the same both ways", () => {
  const pulse = new Pulse(3, 0.8);
  expect(pulse.time(10)).toBeCloseTo(11);
  pulse.turn(16, 1, 16);
  pulse.turn(48, 0.7, 16);
  expect(pulse.time(16)).toBeCloseTo(3 + 16 * 0.8); // nothing before the turn moves
  expect(pulse.spb(24)).toBeCloseTo(0.9);
  expect(pulse.time(32)).toBeCloseTo(pulse.time(16) + 16 * 0.9);
  expect(pulse.spb(40)).toBe(1);
  expect(pulse.spb(90)).toBe(0.7);
  let last = pulse.spb(0);
  for (let beat = 0; beat < 100; beat += 0.25) {
    expect(pulse.beat(pulse.time(beat))).toBeCloseTo(beat, 8);
    expect(Math.abs(pulse.spb(beat) - last)).toBeLessThan(0.006);
    last = pulse.spb(beat);
  }
  expect(pulse.beat(1)).toBeLessThan(0); // still waiting for the downbeat
});
