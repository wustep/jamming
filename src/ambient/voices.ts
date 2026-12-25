import { echoSeconds, makeEchoBus } from "@/audio/echo";
import { DRUM, drumPiece } from "@/music/instruments";
import { makeRng } from "@/music/rng";
import type { AnimalId } from "@/music/types";
import { hz, pluck, SAMPLE_RATE, strike, type Stroke } from "./resonance";
import type { VoiceNote } from "./score";
import type { Mix } from "./settings";

// Pan, gain, room send, echo send. Keep the bass and kick close to the middle
// and out of the long tails. The three guitar amps occupy different spaces.
const MIX: Record<AnimalId, [number, number, number, number]> = {
  fox:      [-0.63, 0.44, 0.56, 0.64],
  cat:      [ 0.65, 0.40, 0.57, 0.55],
  elephant: [ 0.06, 0.34, 0.52, 0.36],
  bear:     [-0.31, 0.36, 0.52, 0.24],
  penguin:  [ 0.39, 0.25, 0.61, 0.32],
  frog:     [ 0,    0.46, 0.1,  0],
  owl:      [ 0,    0.47, 0.23, 0],
  sheep:    [-0.34, 0.26, 0.58, 0.1],
  bunny:    [ 0.33, 0.20, 0.63, 0.16],
  deer:     [-0.12, 0.15, 0.82, 0],
  raccoon:  [ 0.27, 0.13, 0.53, 0.13],
};

const KIT_PAN: Record<number, number> = {
  [DRUM.hatClosed]: -0.28, [DRUM.hatOpen]: -0.28, [DRUM.crash]: -0.39, [DRUM.ride]: 0.38,
  [DRUM.highTom]: -0.35, [DRUM.midTom]: -0.15, [DRUM.lowTom]: 0.21, [DRUM.floorTom]: 0.42,
};

/** Early reflections from the banks, then a slowly gathering stereo tail.
 * Unit energy per side makes the sends independent of the device sample rate. */
function hall(ctx: BaseAudioContext) {
  const rng = makeRng(315);
  const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 4.3), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let power = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate - 0.064;
      if (t < 0) continue;
      data[i] = (rng.next() - 0.5) * Math.min(1, t / 0.15) * Math.exp(-1.18 * t);
      power += data[i] ** 2;
    }
    // Different arrival times on the two sides keep even a single
    // panned guitar audible across the stage, without blurring its pick.
    const scale = Math.sqrt((1 - 0.24 ** 2 - 0.16 ** 2) / power);
    for (let i = 0; i < data.length; i++) data[i] *= scale;
    data[Math.round((c ? 0.044 : 0.032) * ctx.sampleRate)] = 0.24;
    data[Math.round((c ? 0.053 : 0.061) * ctx.sampleRate)] = -0.16;
  }
  const reverb = ctx.createConvolver();
  reverb.normalize = false;
  reverb.buffer = impulse;
  return reverb;
}

// Harmonic strengths for the two bowed instruments, string machine and drawbars.
const PARTIALS = {
  sheep: [1, 0.79, 0.61, 0.19, 0.35, 0.24, 0.09, 0.2, 0.07, 0.1, 0.08],
  bunny: [1, 0.88, 0.51, 0.33, 0.41, 0.28, 0.18, 0.07, 0.13, 0.11],
  deer: [1, 0.49, 0.33, 0.17, 0.14, 0.09, 0.08, 0.04],
  raccoon: [1, 0.68, 0.46, 0.18, 0, 0.06, 0, 0.12],
};

/** Gains for each fader position. All of them are neutral at 0.5. */
export function desk({ space, tone, drums }: Mix) {
  const fader = (x: number, top: number) => x < 0.5 ? (2 * x) ** 1.5 : 1 + (2 * x - 1) * (top - 1);
  return {
    // Moving away from the band turns the hall and echoes up and the stage down.
    wet: fader(space, 1.9),
    dry: 1 - Math.max(0, 2 * space - 1) * 0.3,
    // Decibels above the presence range, from a blanket over the amps to open air.
    shelf: (2 * tone - 1) * (tone < 0.5 ? 18 : 6),
    kit: fader(drums, 1.7),
  };
}

/** How long a fader takes to cover most of the way to its new place, in seconds. */
const GLIDE = 0.25;

export function createVoices(ctx: BaseAudioContext, output: AudioNode, spb: number, mix: Mix) {
  function gain(value: number) {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  }

  function filter(type: BiquadFilterType, cutoff: number) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = cutoff;
    node.Q.value = -2;
    return node;
  }

  function shape(fn: (x: number) => number) {
    const node = ctx.createWaveShaper();
    node.curve = Float32Array.from({ length: 2049 }, (_, i) => fn(i / 1024 - 1));
    return node;
  }

  // Soft knee on just the loudest transients, with headroom for the tails.
  const start = desk(mix);
  const master = gain(0.5);
  const limiter = shape(x => {
    const peak = 2 * Math.abs(x);
    return peak < 0.62 ? 2 * x : Math.sign(x) * (0.62 + 0.26 * Math.tanh((peak - 0.62) / 0.26));
  });
  const shelf = filter("highshelf", 1700);
  shelf.gain.value = start.shelf;
  master.connect(shelf).connect(limiter).connect(output);
  // The stage as it is and the space around it, with the kit on a fader of its own.
  const dry = gain(start.dry);
  const wet = gain(start.wet);
  dry.connect(master);
  wet.connect(master);
  const kit = gain(start.kit);
  // Sum just the reverb send to mono before it excites both banks of
  // the hall. Keep bass out of the long wash and let the pick stay dry.
  const room = filter("highpass", 195);
  room.channelCountMode = "explicit";
  room.channelCount = 1;
  room.connect(filter("lowpass", 3900)).connect(hall(ctx)).connect(wet);
  const split = ctx.createChannelSplitter(2);
  const reverse = ctx.createChannelMerger(2);
  const echo = makeEchoBus(ctx, split, room);
  echo.delay.delayTime.value = echoSeconds(spb);
  split.connect(reverse, 0, 1);
  split.connect(reverse, 1, 0);
  reverse.connect(wet);
  kit.connect(dry);
  kit.connect(gain(MIX.owl[2])).connect(room);

  const inputs = new Map<string, { input: GainNode; send?: GainNode; guitar: boolean }>();
  function channel(animal: AnimalId, pitch: number) {
    const key = animal === "owl" ? animal + pitch : animal;
    const existing = inputs.get(key);
    if (existing) return existing;
    const [pan, level, reverb, delay] = MIX[animal];
    const position = ctx.createStereoPanner();
    position.pan.value = animal === "owl" ? KIT_PAN[pitch] ?? pan : pan;
    if (animal === "owl") {
      position.connect(kit);
    } else {
      position.connect(dry);
      position.connect(gain(reverb)).connect(room);
    }
    const send = delay ? gain(delay) : undefined;
    if (send) position.connect(send).connect(echo.input);
    const input = gain(level);
    const guitar = animal === "fox" || animal === "cat" || animal === "elephant";
    if (guitar) {
      // The amp breaks up only when played hard. Roll off like a small cabinet.
      const amp = shape(x => 0.44 * Math.tanh(x / 0.44));
      input.connect(filter("highpass", 88)).connect(amp).connect(filter("lowpass", 3900)).connect(position);
    } else if (animal === "owl") {
      const cutoff = pitch === DRUM.kick ? 1750 : pitch === DRUM.snare || drumPiece(pitch) === "tom" ? 7200 : 9500;
      input.connect(filter("lowpass", cutoff)).connect(position);
    } else {
      input.connect(position);
    }
    const strip = { input, send, guitar };
    inputs.set(key, strip);
    return strip;
  }

  const rng = makeRng(3200);
  const bank = new Map<string, AudioBuffer>();
  const waves = new Map<AnimalId, PeriodicWave>();

  function play({ animal, pitch, vel, art, start, dur, loop }: VoiceNote, time: number, duration: number) {
    const envelope = gain(0);
    const level = envelope.gain;
    const end = time + duration;
    const { input: target, send, guitar } = channel(animal, pitch);
    if (animal === "deer" || animal === "raccoon" || animal === "bunny" || animal === "sheep") {
      const pad = animal === "deer";
      const organ = animal === "raccoon";
      const bowed = !pad && !organ;
      let wave = waves.get(animal);
      if (!wave) {
        const partials = new Float32Array([0, ...PARTIALS[animal]]);
        wave = ctx.createPeriodicWave(new Float32Array(partials.length), partials);
        waves.set(animal, wave);
      }
      const attack = Math.min(duration * 0.42, pad ? 1.8 : organ ? 0.19 : 0.32);
      const release = pad ? 2.4 : organ ? 0.6 : 0.43;
      level.setValueAtTime(0, time);
      level.linearRampToValueAtTime(vel * 0.8, time + attack);
      level.linearRampToValueAtTime(vel, time + duration * 0.62);
      level.linearRampToValueAtTime(vel * 0.68, end);
      level.setTargetAtTime(0, end, release / 6);
      const tone = filter("lowpass", (pad ? 730 : 1350) + vel * (bowed ? 3700 : 1300));
      envelope.connect(tone).connect(target);
      // A single bow with vibrato that grows into the note, or two gently
      // beating ranks on either side of the pitch for the held keyboard parts.
      for (const cents of bowed ? [0] : pad ? [-6, 6] : [-2, 2]) {
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(wave);
        osc.frequency.value = hz(pitch);
        osc.detune.value = cents + rng.next() * 2 - 1;
        if (bowed) {
          const vibrato = ctx.createOscillator();
          vibrato.frequency.value = 4.7 + rng.next();
          const depth = gain(0);
          depth.gain.setTargetAtTime(7 + vel * 12, time + attack, 0.22);
          vibrato.connect(depth).connect(osc.detune);
          vibrato.start(time);
          vibrato.stop(end + release);
        }
        osc.connect(envelope);
        osc.start(time);
        osc.stop(end + release);
      }
      return;
    }

    const drum = animal === "owl";
    const tremolo = guitar && dur <= 0.25;
    const swell = guitar && art === "legato";
    const stroke: Stroke = swell ? "swell" : tremolo && Math.round(start * 4) % 2 ? "up" : "down";
    if (guitar && send) {
      // Leave space for the lead during rapid picking. Already-sounding
      // echoes still decay naturally, only the new send changes.
      const amount = tremolo ? 0.42 : swell ? 1.3 : Math.min(1, 0.55 / vel);
      send.gain.setTargetAtTime(MIX[animal][3] * amount, time, 0.05);
    }
    const anchor = drum ? pitch : Math.round(pitch / 3) * 3;
    const key = animal + anchor + stroke;
    let buffer = bank.get(key);
    if (!buffer) {
      const data = drum ? strike(anchor) : pluck(animal, anchor, stroke);
      buffer = ctx.createBuffer(1, data.length, SAMPLE_RATE);
      buffer.getChannelData(0).set(data);
      bank.set(key, buffer);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(envelope);
    if (drum) {
      const skin = pitch === DRUM.snare || pitch === DRUM.kick || drumPiece(pitch) === "tom";
      const rate = 0.985 + rng.next() * 0.03;
      src.playbackRate.setValueAtTime(rate * (pitch === DRUM.kick ? 1.94 : skin ? 1.21 : 1), time);
      src.playbackRate.setTargetAtTime(rate, time, 0.023);
      level.value = vel * (skin ? 1 : pitch === DRUM.crash ? 0.55 : 0.33);
      envelope.connect(target);
      src.start(time);
    } else {
      // A plucked string starts a few cents sharp before settling. Keep a
      // little sustain between repeated strokes, less for tremolo picking.
      const bass = animal === "frog";
      const rate = 2 ** ((pitch - anchor + rng.next() * 0.03 - 0.015) / 12);
      src.playbackRate.setValueAtTime(rate * (bass ? 1.011 : 1.004), time);
      src.playbackRate.setTargetAtTime(rate, time, 0.048);
      const release = bass ? 0.11 : tremolo ? 0.16 : swell ? 1.45 : 0.78;
      // Darken the loop relative to the live part. Each guitar note
      // also loses some of its initial brightness as it settles.
      const cutoff = bass ? 450 + vel * 750 : loop ? 1900 : 1300 + vel * 4800;
      const tone = filter("lowpass", cutoff);
      if (guitar) tone.frequency.setTargetAtTime(cutoff * 0.65, time + 0.025, 0.13);
      level.setValueAtTime(0, time);
      level.linearRampToValueAtTime(vel, time + 0.003);
      level.setTargetAtTime(0, end, release / 6);
      envelope.connect(tone).connect(target);
      src.start(time);
      src.stop(end + release);
    }
  }

  return {
    play,
    /** Move the faders under whatever is ringing, without a step in the sound. */
    setMix(next: Mix) {
      const to = desk(next);
      for (const [param, value] of [[wet.gain, to.wet], [dry.gain, to.dry], [kit.gain, to.kit], [shelf.gain, to.shelf]] as const) {
        param.setTargetAtTime(value, ctx.currentTime, GLIDE);
      }
    },
    /** Keep the repeats a dotted eighth apart while the band changes pace. */
    follow(from: number, to: number, start: number, end: number) {
      echo.delay.delayTime.setValueAtTime(echoSeconds(from), start);
      echo.delay.delayTime.linearRampToValueAtTime(echoSeconds(to), end);
    },
    dispose() {
      echo.delay.disconnect();
      master.disconnect();
      limiter.disconnect();
      bank.clear();
    },
  };
}
