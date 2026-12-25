import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Player } from "./player";
import { compose, PHRASE, steady } from "./score";
import { GUIDE, MIX, type Guide } from "./settings";
import { createVoices } from "./voices";

const { play, dispose, setMix, follow } = vi.hoisted(() => ({
  play: vi.fn(), dispose: vi.fn(), setMix: vi.fn(), follow: vi.fn(),
}));
vi.mock("./voices", () => ({ createVoices: vi.fn(() => ({ play, dispose, setMix, follow })) }));

// Manually advance the audio clock independently of JS timers and the stage.
class Context {
  currentTime = 0;
  outputLatency = 0.08;
  state = "suspended";
  blocked = false;
  onstatechange?: () => void;
  createGain = vi.fn(() => ({
    connect: vi.fn((next) => next), disconnect: vi.fn(),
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
  player = new Player({ volume: 0.75, guide: GUIDE, mix: MIX });
});

/** Let the audio clock and the timer run on together, a second at a time. */
function playUntil(time: number) {
  while (ctx.currentTime < time) {
    ctx.currentTime = Math.min(time, ctx.currentTime + 1);
    vi.advanceTimersByTime(1000);
  }
}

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
  const [master, gate, room] = ctx.createGain.mock.results.map(({ value }) => value);
  expect(player.toggle()).toBe(false);
  player.unlock();
  // The sound is let down before the clock stops, so the pause doesn't click.
  expect(gate.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, expect.any(Number));
  expect(ctx.state).toBe("running");
  vi.advanceTimersByTime(300);
  expect(ctx.state).toBe("suspended");
  ctx.state = "running"; // A late resume must not override the listener's pause.
  ctx.onstatechange?.();
  expect(ctx.state).toBe("suspended");
  expect(player.position().playing).toBe(false);
  player.setVolume(0.5);
  expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(0.25, 0, expect.any(Number));
  expect(player.toggle()).toBe(true);
  expect(gate.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, expect.any(Number));
  expect(player.position().playing).toBe(true);
  expect(createVoices).toHaveBeenCalledOnce();

  player.newPiece();
  expect(player.position().movement).not.toBe(opening);
  expect(room.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
  playUntil(2);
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

it("does not stop the clock if playback resumes while a pause is still fading", () => {
  player.start();
  player.toggle();
  player.toggle();
  vi.advanceTimersByTime(1000);
  expect(ctx.suspend).not.toHaveBeenCalled();
  expect(player.position().playing).toBe(true);
});

it("finishes the phrase before following new directions, without dropping or repeating a note", () => {
  player.start();
  const { movement } = player.position();
  const start = play.mock.calls[0][1];
  const spb = 60 / movement.tempo;
  const phrase = PHRASE * 4 * spb;
  playUntil(5);
  const calm: Guide = { ...GUIDE, energy: 0.1, mood: 0, lead: "bunny" };
  player.setGuide({ ...GUIDE, energy: 1 }); // changed their mind before the band got there
  player.setGuide(calm);
  expect(player.position().guide).toEqual(GUIDE);
  expect(player.wait()).toBeCloseTo(start + phrase - 5 + ctx.outputLatency);

  playUntil(start + phrase - 0.1);
  expect(player.position().guide).toEqual(GUIDE);
  playUntil(start + phrase + 0.2);
  expect(player.position().guide).toEqual(calm);
  expect(player.wait()).toBe(0);

  playUntil(start + movement.beats * spb - 3);
  const heard = player.position().movement;
  const played = play.mock.calls.map(([note]) => note);
  // The same opening phrase, then the band as directed, in one unbroken run.
  expect(played).toEqual(heard.notes.slice(0, played.length));
  expect(played.length).toBeGreaterThan(200);
  const opening = (notes: typeof heard.notes) => notes.filter((n) => n.start < PHRASE * 4);
  expect(opening(heard.notes)).toEqual(opening(movement.notes));
  expect(heard.notes).not.toEqual(movement.notes);
  expect(heard.leads.slice(0, PHRASE + 1)).toEqual([null, null, null, null, "bunny"]);

  // The next movement sets out the way this one ended.
  playUntil(start + movement.beats * spb + 1);
  const next = player.position();
  expect(next.guide).toEqual(calm);
  expect(next.movement.leads[0]).toBe("bunny");
  expect(player.wait()).toBe(0);
});

it("leans into a new pace over a phrase, taking the echoes along, and holds it into the next movement", () => {
  player.start();
  const { movement } = player.position();
  const start = play.mock.calls[0][1];
  const spb = 60 / movement.tempo;
  const turn = start + PHRASE * 4 * spb;
  player.setGuide({ ...GUIDE, pace: 1 });
  let slowest = 0, last = Infinity;
  for (let time = 1; time < turn + 20; time += 0.5) {
    playUntil(time);
    const now = player.position().spb;
    expect(now).toBeLessThanOrEqual(last + 1e-9);
    slowest = Math.max(slowest, last === Infinity ? 0 : last - now);
    last = now;
  }
  expect(last).toBeCloseTo(spb / 2 ** 0.3);
  expect(slowest).toBeLessThan(0.01); // seconds per beat, every half second
  expect(follow).toHaveBeenCalledExactlyOnceWith(spb, expect.closeTo(last), expect.closeTo(turn), expect.any(Number));

  const calls = play.mock.calls.length;
  playUntil(start + movement.beats * spb + 10);
  const between = play.mock.calls.slice(calls - 1).map(([, time]) => time);
  expect(between.every((time, i) => !i || time >= between[i - 1])).toBe(true);
  expect(player.position().spb).toBeCloseTo(last);
  expect(follow).toHaveBeenCalledOnce();
});

it("moves the mix at once and keeps both kinds of setting for the next piece", () => {
  const guide: Guide = { ...GUIDE, energy: 0.2, pace: 0 };
  player.setGuide(guide); // nothing has been played yet, so there's no phrase to finish
  expect(player.wait()).toBe(0);
  player.start();
  expect(player.position().guide).toEqual(guide);
  const mix = { ...MIX, space: 0.9 };
  player.setMix(mix);
  expect(setMix).toHaveBeenCalledExactlyOnceWith(mix);
  player.newPiece();
  expect(vi.mocked(createVoices).mock.lastCall![3]).toBe(mix);
  const { movement, spb } = player.position();
  expect(movement.energy).not.toEqual(compose(1, 0, steady(GUIDE)).energy);
  expect(spb).toBeCloseTo(60 / movement.tempo * 2 ** 0.3);
});

it("only calls itself blocked when the browser is holding it back", () => {
  ctx.blocked = true;
  player.start();
  expect(player.blocked).toBe(true);
  ctx.blocked = false;
  player.unlock();
  expect(player.blocked).toBe(false);
  player.toggle();
  vi.advanceTimersByTime(300);
  expect(player.blocked).toBe(false);
});
