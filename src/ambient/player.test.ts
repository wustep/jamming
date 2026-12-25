import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Player } from "./player";
import { createVoices } from "./voices";

const { play, dispose } = vi.hoisted(() => ({ play: vi.fn(), dispose: vi.fn() }));
vi.mock("./voices", () => ({ createVoices: vi.fn(() => ({ play, dispose })) }));

// Manually advance the audio clock independently of JS timers and the stage.
class Context {
  currentTime = 0;
  outputLatency = 0.08;
  state = "suspended";
  blocked = false;
  onstatechange?: () => void;
  createGain = vi.fn(() => ({
    connect: vi.fn(), disconnect: vi.fn(),
    gain: { value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
  }));
  resume = vi.fn(async () => {
    if (this.blocked) return new Promise<void>(() => {});
    this.state = "running";
    this.onstatechange?.();
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
    this.onstatechange?.();
  });
  close = vi.fn(async () => { this.state = "closed"; });
}

let ctx: Context;
let player: Player;
beforeEach(() => {
  vi.useFakeTimers();
  ctx = new Context();
  vi.stubGlobal("AudioContext", class { constructor() { return ctx; } });
  player = new Player(0.75);
});

afterEach(() => {
  player.dispose();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
});

it("moves the stage during a pending autoplay request, then plays from the opening on the first gesture", () => {
  ctx.blocked = true;
  player.start();
  expect(ctx.resume).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(3000);
  expect(player.position().beat).toBeGreaterThan(3);
  expect(play).not.toHaveBeenCalled();

  ctx.blocked = false;
  player.unlock();
  player.unlock();
  expect(ctx.resume).toHaveBeenCalledTimes(2);
  expect(player.position().beat).toBe(0);
  expect(play.mock.calls[0][0]).toBe(player.position().movement.notes[0]);
  expect(vi.getTimerCount()).toBe(1);
});

it("schedules every note and pedal repeat exactly once across a movement boundary, ahead of the stage", () => {
  player.start();
  const { movement } = player.position();
  const spb = 60 / movement.tempo;
  const end = play.mock.calls[0][1] + movement.beats * spb;
  // Even one wake per second in a background tab should keep the queue full.
  for (ctx.currentTime = 1; ctx.currentTime < end; ctx.currentTime++) vi.advanceTimersByTime(1000);
  const calls = play.mock.calls;
  expect(calls.slice(0, movement.notes.length).map(([note]) => note)).toEqual(movement.notes);
  expect(calls[0][2]).toBeCloseTo(movement.notes[0].dur * spb);
  expect(calls[movement.notes.length][1]).toBeCloseTo(end);

  ctx.currentTime = end;
  expect(player.position().movement).toBe(movement);
  ctx.currentTime = end + ctx.outputLatency + spb;
  const next = player.position();
  expect(next.movement).not.toBe(movement);
  expect(next.beat).toBeCloseTo(1);
  expect(calls[movement.notes.length][0]).toBe(next.movement.notes[0]);
  expect(createVoices).toHaveBeenCalledOnce();
});

it("preserves a deliberate pause across gestures and fades the old room when starting a new piece", () => {
  player.start();
  const opening = player.position().movement;
  const [master, room] = ctx.createGain.mock.results.map(({ value }) => value);
  player.toggle();
  player.unlock();
  expect(ctx.state).toBe("suspended");
  ctx.state = "running"; // A late resume must not override the listener's pause.
  ctx.onstatechange?.();
  expect(ctx.state).toBe("suspended");
  expect(player.position().playing).toBe(false);
  player.setVolume(0.5);
  expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(0.25, 0, expect.any(Number));
  player.toggle();
  expect(player.position().playing).toBe(true);
  expect(createVoices).toHaveBeenCalledOnce();

  player.newPiece();
  expect(player.position().movement).not.toBe(opening);
  expect(room.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
  ctx.currentTime = 1;
  vi.advanceTimersByTime(1000);
  expect(dispose).toHaveBeenCalledOnce();
  player.dispose();
  player.unlock();
  expect(dispose).toHaveBeenCalledTimes(2);
  expect(ctx.close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("rejoins at a new downbeat after sleeping through a whole movement, without replaying missed notes", () => {
  player.start();
  const opening = player.position().movement;
  const sent = play.mock.calls.length;
  ctx.currentTime = 3600;
  vi.advanceTimersByTime(1000);
  const [note, time] = play.mock.calls[sent];
  expect(time).toBeGreaterThanOrEqual(ctx.currentTime);
  ctx.currentTime = time + ctx.outputLatency;
  const current = player.position();
  expect(current.movement).not.toBe(opening);
  expect(current.beat).toBeCloseTo(0);
  expect(note).toBe(current.movement.notes[0]);
});
