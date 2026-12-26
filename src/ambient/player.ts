import { Pulse } from "./pulse";
import { compose, heading, PHRASE, steady, type Course, type Movement } from "./score";
import { sameGuide, type Guide, type Mix, type Settings } from "./settings";
import { createVoices } from "./voices";

// The timer only fills the queue. Web Audio owns the clock, including while the
// page is in a background tab where a timer might fire just once a second.
const LOOKAHEAD = 2.5;
const FADE = 0.06;
/** A new piece starts under the last of the old one, which gets this long to leave. */
const FAREWELL = 1.4;
const ENTRANCE = 0.9;
/** Let the sound down before stopping the clock on a pause. */
const HUSH = 0.03;
const PHRASE_BEATS = PHRASE * 4;

interface Passage {
  index: number;
  movement: Movement;
  course: Course;
  pulse: Pulse;
  cursor: number;
  /** The next phrase the band hasn't been committed to yet. */
  phrase: number;
}

interface Band {
  voices: ReturnType<typeof createVoices>;
  bus: GainNode;
}

interface Playback extends Band {
  current: Passage;
  previous?: Passage;
}

function release({ bus, voices }: Band) {
  bus.disconnect();
  voices.dispose();
}

const seed = () => Math.floor(Math.random() * 2 ** 32);
/** Seconds per beat, from about a fifth slower than the piece's own tempo to a fifth faster. */
const spbAt = (tempo: number, { pace }: Guide) => 60 / tempo / 2 ** ((pace - 0.5) * 0.6);

export class Player {
  private volume: number;
  private guide: Guide;
  private mix: Mix;
  private seed = seed();
  private opening: Movement;
  private previewStart = performance.now();
  private paused = false;
  private disposed = false;
  private audio?: { ctx: AudioContext; master: GainNode; gate: GainNode };
  private timer?: ReturnType<typeof setInterval>;
  private hushing?: ReturnType<typeof setTimeout>;
  private live?: Playback;
  private fading: (Band & { end: number })[] = [];

  constructor({ volume, guide, mix }: Settings) {
    this.volume = volume;
    this.guide = guide;
    this.mix = mix;
    this.opening = compose(this.seed, 0, steady(guide));
  }

  /** The browser hasn't let the band be heard yet, and nobody asked for silence. */
  get blocked() {
    return !this.paused && this.audio?.ctx.state !== "running";
  }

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
      const gate = ctx.createGain();
      gate.connect(master).connect(ctx.destination);
      this.audio = { ctx, master, gate };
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

  /** Returns whether the band is playing now. */
  toggle() {
    this.paused = !this.paused;
    clearTimeout(this.hushing);
    this.hushing = undefined;
    if (this.audio) {
      const { ctx, gate } = this.audio;
      gate.gain.setTargetAtTime(this.paused ? 0 : 1, ctx.currentTime, HUSH);
      if (this.paused && ctx.state === "running") {
        // Suspension also freezes the lookahead, echo and reverb in place.
        this.hushing = setTimeout(() => {
          this.hushing = undefined;
          void ctx.suspend().catch(() => {});
        }, HUSH * 6000);
      }
    }
    if (!this.paused) this.start();
    return !this.paused;
  }

  setVolume(volume: number) {
    if (!Number.isFinite(volume)) return;
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.audio) this.audio.master.gain.setTargetAtTime(this.volume ** 2, this.audio.ctx.currentTime, 0.015);
  }

  /** Heard straight away, under the notes already ringing. */
  setMix(mix: Mix) {
    this.mix = mix;
    this.live?.voices.setMix(mix);
  }

  /** Picked up by the players at the top of the next phrase that isn't already queued. */
  setGuide(guide: Guide) {
    this.guide = guide;
    if (!this.live) this.opening = compose(this.seed, 0, steady(guide));
  }

  newPiece() {
    if (this.live && this.audio) {
      const { bus, voices } = this.live;
      const now = this.audio.ctx.currentTime;
      const end = now + (this.paused ? FADE : FAREWELL);
      bus.gain.setValueAtTime(1, now);
      bus.gain.linearRampToValueAtTime(0, end);
      this.fading.push({ bus, voices, end });
      this.live = undefined;
    }
    this.seed = seed();
    this.opening = compose(this.seed, 0, steady(this.guide));
    this.previewStart = performance.now();
    if (this.paused) this.toggle();
    else this.start();
  }

  /** The passage reaching the listener. The scheduler can already be in the next
   * movement while the band is still playing the last notes of this one. */
  private heard() {
    if (!this.live || !this.audio) return;
    const { ctx } = this.audio;
    const time = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
    const { current, previous } = this.live;
    const passage = previous && time < current.pulse.time(0) ? previous : current;
    const beat = Math.max(0, Math.min(passage.movement.beats, passage.pulse.beat(time)));
    return { passage, time, beat };
  }

  position() {
    const heard = this.heard();
    if (heard) {
      const { passage: { movement, course, pulse }, time, beat } = heard;
      const guide = heading(course, Math.floor(beat / 4));
      return { movement, beat, spb: pulse.spb(beat), guide, seconds: Math.max(0, time), playing: !this.paused };
    }
    // Animate the opening even when autoplay is blocked. Once unlocked the
    // listener gets the first note, however long they waited to touch the page.
    const seconds = this.paused ? 0 : (performance.now() - this.previewStart) / 1000;
    const spb = spbAt(this.opening.tempo, this.guide);
    const beat = (seconds / spb) % this.opening.beats;
    return { movement: this.opening, beat, spb, guide: this.guide, seconds, playing: !this.paused };
  }

  /** Seconds until the band is following the latest directions, or 0 when it is. */
  wait() {
    const heard = this.heard();
    if (!heard) return 0;
    const { current } = this.live!;
    const turn = current.course.turns.at(-1);
    const committed = sameGuide(heading(current.course, Infinity), this.guide);
    if (committed && sameGuide(this.position().guide, this.guide)) return 0;
    const bar = !committed ? current.phrase * PHRASE : turn?.bar ?? 0;
    return Math.max(0, current.pulse.time(bar * 4) - heard.time);
  }

  /** Bring in a movement, turning at its first bar if the directions have changed. */
  private enter(index: number, start: number, from: Guide, spb: number): Passage {
    const pulse = new Pulse(start, spb);
    const passage: Passage = { index, movement: this.opening, course: steady(from), pulse, cursor: 0, phrase: 1 };
    if (sameGuide(from, this.guide)) {
      if (index) passage.movement = compose(this.seed, index, passage.course);
    } else {
      this.steer(passage, 0);
    }
    return passage;
  }

  /** Rewrite the movement from this bar on. Everything before it, queued or
   * already heard, comes out of the same seed note for note. */
  private steer(passage: Passage, bar: number) {
    const { index, course, pulse } = passage;
    passage.course = { from: course.from, turns: [...course.turns, { bar, to: this.guide }] };
    passage.movement = compose(this.seed, index, passage.course);
    const beat = bar * 4;
    const from = pulse.spb(beat);
    const to = spbAt(passage.movement.tempo, this.guide);
    if (Math.abs(to - from) < 1e-9) return;
    pulse.turn(beat, to, PHRASE_BEATS);
    this.live?.voices.follow(from, to, pulse.time(beat), pulse.time(beat + PHRASE_BEATS));
  }

  private tick = () => {
    if (!this.audio) return;
    const { ctx, gate } = this.audio;
    if (ctx.state !== "running" || this.paused) {
      // A late resume from before Pause must not wake the queued notes.
      if (ctx.state === "running" && !this.hushing) void ctx.suspend().catch(() => {});
      clearInterval(this.timer);
      this.timer = undefined;
      return;
    }
    this.timer ??= setInterval(this.tick, 200);

    while (this.fading.length && this.fading[0].end <= ctx.currentTime) release(this.fading.shift()!);
    if (!this.live) {
      const bus = ctx.createGain();
      bus.connect(gate);
      const spb = spbAt(this.opening.tempo, this.guide);
      const voices = createVoices(ctx, bus, spb, this.mix);
      const start = ctx.currentTime + (this.fading.length ? ENTRANCE : FADE);
      this.live = { bus, voices, current: this.enter(0, start, this.guide, spb) };
    }

    const { voices } = this.live;
    const now = ctx.currentTime;
    const horizon = now + LOOKAHEAD;
    while (true) {
      const run = this.live.current;
      const { pulse } = run;
      const { beats } = run.movement;
      // Commit to each phrase just before its first notes are queued, so a change
      // of direction can still be taken back or refined until then.
      while (run.phrase * PHRASE_BEATS < beats && pulse.time(run.phrase * PHRASE_BEATS) <= horizon) {
        if (!sameGuide(heading(run.course, Infinity), this.guide)) this.steer(run, run.phrase * PHRASE);
        run.phrase++;
      }
      const { notes } = run.movement;
      while (run.cursor < notes.length) {
        const note = notes[run.cursor];
        const time = pulse.time(note.start);
        if (time > horizon) return;
        run.cursor++;
        if (time >= now - 0.05) voices.play(note, Math.max(time, now), pulse.time(note.start + note.dur) - time);
      }
      const end = pulse.time(beats);
      if (end > horizon) return;
      // Keep the same room ringing across movements. After a long device
      // sleep restart at a downbeat instead of catching up.
      const start = end > now ? end : now + FADE;
      this.live.previous = run;
      this.live.current = this.enter(run.index + 1, start, heading(run.course, Infinity), pulse.spb(beats));
    }
  };

  dispose() {
    this.disposed = true;
    clearInterval(this.timer);
    clearTimeout(this.hushing);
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
