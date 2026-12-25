import { compose, type Movement } from "./score";
import { createVoices } from "./voices";

// The timer only fills the queue. Web Audio owns the clock, including while the
// page is in a background tab where a timer might fire just once a second.
const LOOKAHEAD = 2.5;
const FADE = 0.06;

interface Passage {
  index: number;
  movement: Movement;
  start: number;
  cursor: number;
}

interface Band {
  voices: ReturnType<typeof createVoices>;
  bus: GainNode;
}

interface Playback extends Band {
  spb: number;
  current: Passage;
  previous?: Passage;
}

function release({ bus, voices }: Band) {
  bus.disconnect();
  voices.dispose();
}

const seed = () => Math.floor(Math.random() * 2 ** 32);

export class Player {
  private seed = seed();
  private opening = compose(this.seed, 0);
  private previewStart = performance.now();
  private paused = false;
  private disposed = false;
  private audio?: { ctx: AudioContext; master: GainNode };
  private timer?: ReturnType<typeof setInterval>;
  private live?: Playback;
  private fading: (Band & { end: number })[] = [];

  constructor(private volume: number) {}

  start() {
    if (this.disposed || this.paused) return;
    if (!this.audio) {
      // Like the original band, use the media volume on phones with a silent switch.
      try {
        const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
        if (session) session.type = "playback";
      } catch { /* not settable here */ }

      let ctx: AudioContext;
      try {
        ctx = new AudioContext();
      } catch {
        return; // Some browsers also gate construction. Retry on the gesture.
      }
      const master = ctx.createGain();
      master.gain.value = this.volume ** 2;
      master.connect(ctx.destination);
      this.audio = { ctx, master };
      ctx.onstatechange = this.tick;
    }

    // A blocked resume can stay pending indefinitely. Every gesture can try
    // again synchronously on the same context, without waiting for that promise.
    void this.audio.ctx.resume().then(this.tick, () => {});
    this.tick();
  }

  unlock() {
    if (this.audio?.ctx.state !== "running") this.start();
  }

  toggle() {
    this.paused = !this.paused;
    if (this.paused) {
      // Suspension also freezes the lookahead, echo and reverb in place.
      void this.audio?.ctx.suspend().catch(() => {});
    } else {
      this.start();
    }
  }

  setVolume(volume: number) {
    if (!Number.isFinite(volume)) return;
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.audio) this.audio.master.gain.setTargetAtTime(this.volume ** 2, this.audio.ctx.currentTime, 0.015);
  }

  newPiece() {
    if (this.live && this.audio) {
      const { bus, voices } = this.live;
      const now = this.audio.ctx.currentTime;
      bus.gain.setValueAtTime(1, now);
      bus.gain.linearRampToValueAtTime(0, now + FADE);
      this.fading.push({ bus, voices, end: now + FADE });
      this.live = undefined;
    }
    this.seed = seed();
    this.opening = compose(this.seed, 0);
    this.previewStart = performance.now();
    this.paused = false;
    this.start();
  }

  position() {
    if (this.live && this.audio) {
      const { ctx } = this.audio;
      const heard = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
      const { current, previous, spb } = this.live;
      // The scheduler can already be in the next movement while the band
      // is still playing the last notes of this one.
      const { start, movement } = previous && heard < current.start ? previous : current;
      const beat = Math.max(0, Math.min(movement.beats, (heard - start) / spb));
      return { movement, beat, seconds: Math.max(0, heard), playing: !this.paused };
    }
    // Animate the opening even when autoplay is blocked. Once unlocked the
    // listener gets the first note, however long they waited to touch the page.
    const seconds = this.paused ? 0 : (performance.now() - this.previewStart) / 1000;
    const beat = (seconds * this.opening.tempo / 60) % this.opening.beats;
    return { movement: this.opening, beat, seconds, playing: !this.paused };
  }

  private tick = () => {
    if (!this.audio) return;
    const { ctx, master } = this.audio;
    if (ctx.state !== "running" || this.paused) {
      // A late resume from before Pause must not wake the queued notes.
      if (ctx.state === "running") void ctx.suspend().catch(() => {});
      clearInterval(this.timer);
      this.timer = undefined;
      return;
    }
    this.timer ??= setInterval(this.tick, 200);

    while (this.fading.length && this.fading[0].end <= ctx.currentTime) release(this.fading.shift()!);
    if (!this.live) {
      const bus = ctx.createGain();
      bus.connect(master);
      const voices = createVoices(ctx, bus, this.opening.tempo);
      const current = { index: 0, movement: this.opening, start: ctx.currentTime + FADE, cursor: 0 };
      this.live = { bus, voices, current, spb: 60 / this.opening.tempo };
    }

    const { voices, spb } = this.live;
    const now = ctx.currentTime;
    while (true) {
      const run = this.live.current;
      const { notes, beats } = run.movement;
      while (run.cursor < notes.length) {
        const note = notes[run.cursor];
        const time = run.start + note.start * spb;
        if (time > now + LOOKAHEAD) return;
        run.cursor++;
        if (time >= now - 0.05) voices.play(note, Math.max(time, now), note.dur * spb);
      }
      const end = run.start + beats * spb;
      if (end > now + LOOKAHEAD) return;
      // Each seed has one tempo. Keep the same room ringing across movements.
      // After a long device sleep restart at a downbeat instead of catching up.
      const start = end > now ? end : now + FADE;
      const index = run.index + 1;
      this.live.previous = run;
      this.live.current = { index, movement: compose(this.seed, index), start, cursor: 0 };
    }
  };

  dispose() {
    this.disposed = true;
    clearInterval(this.timer);
    if (this.live) release(this.live);
    this.live = undefined;
    this.fading.forEach(release);
    this.fading = [];
    if (!this.audio) return;
    this.audio.ctx.onstatechange = null;
    void this.audio.ctx.close().catch(() => {});
    this.audio = undefined;
  }
}
