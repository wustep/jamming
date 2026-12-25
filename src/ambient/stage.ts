import { FrameComputer } from "@/components/stage/frames";
import { landscape } from "@/art/scenes/lakeside";
import type { AnimalId, NoteEvent, Role } from "@/music/types";
import { BAND, type Movement } from "./score";

export function framesFor(music: Movement, members = BAND) {
  const parts: Record<string, NoteEvent[]> = {};
  const plan = music.energy.map((energy) => ({ energy, roles: {} as Record<string, Role> }));
  for (const note of music.notes) {
    // A pedal can keep sounding while its player's paws are somewhere else.
    if (note.loop) continue;
    (parts[note.animal] ??= []).push(note);
    const first = Math.floor(note.start / 4);
    for (let bar = first; bar < plan.length && bar * 4 < note.start + note.dur; bar++) {
      plan[bar].roles[note.animal] ??= "comp";
    }
    // Follow the sung line even when nobody is recording. The shared puppet
    // cues glances and accents from the featured player in the bar plan.
    if (music.leads[first]) continue;
    if (note.art === "legato" || (note.animal === "fox" && note.dur === 0.25)
      || (note.animal === "bear" && note.start >= music.beats - 32)) {
      plan[first].roles[note.animal] = "lead";
    }
  }
  for (const loop of music.loops) {
    for (let bar = loop.start / 4; bar * 4 < loop.start + loop.length; bar++) {
      if (!music.leads[bar]) plan[bar].roles[loop.animal] = "lead";
    }
  }
  // Everyone turns to the player the listener picked out.
  music.leads.forEach((animal, bar) => {
    if (animal) plan[bar].roles[animal] = "lead";
  });
  return new FrameComputer({
    members,
    parts,
    plan,
    frame: { tempo: music.tempo, bars: plan.length, meter: { beats: 4 }, style: "postrock" },
  });
}

export function pedalAt(music: Movement, animal: AnimalId, beat: number) {
  const loop = music.loops.find((l) => l.animal === animal && beat >= l.start && beat < l.end);
  if (!loop) return null;
  const turns = (beat - loop.start) / loop.length;
  const phase = turns % 1;
  return { recording: turns < 1, phase, tapeBeat: loop.start + phase * loop.length };
}

// On the hill the back line stands higher and a little farther away. Seat everyone
// by the point between their feet (120, 248 in the original 240 × 270 rigs).
type Seat = [animal: AnimalId, x: number, feet: number, width: number];
const wide: Seat[] = [
  ["deer", 243, 515, 213], ["penguin", 470, 506, 220], ["owl", 717, 516, 242],
  ["bear", 962, 508, 222], ["raccoon", 1195, 516, 215],
  ["bunny", 110, 719, 215], ["fox", 333, 769, 261], ["frog", 566, 774, 246],
  ["elephant", 812, 779, 265], ["cat", 1063, 763, 261], ["sheep", 1310, 733, 229],
];
const square: Seat[] = [
  ["deer", 149, 460, 190], ["owl", 368, 448, 212], ["penguin", 600, 448, 200], ["raccoon", 807, 460, 188],
  ["bunny", 104, 661, 178], ["bear", 365, 645, 210], ["frog", 602, 640, 204], ["sheep", 833, 656, 194],
  ["fox", 231, 839, 239], ["elephant", 480, 844, 245], ["cat", 722, 836, 237],
];
const tall: Seat[] = [
  ["deer", 73, 392, 115], ["owl", 195, 385, 121], ["raccoon", 322, 392, 111],
  ["bear", 69, 501, 117], ["frog", 194, 494, 121], ["penguin", 316, 501, 119],
  ["bunny", 125, 621, 110], ["sheep", 259, 616, 126],
  ["fox", 66, 738, 132], ["elephant", 191, 745, 139], ["cat", 319, 738, 130],
];

export function stageLayout(w: number, h: number) {
  const aspect = w / h;
  const [seats, width, height, lake] = aspect > 1.22 ? [wide, 1440, 900, 302] as const
    : aspect > 0.7 ? [square, 960, 960, 257] as const : [tall, 390, 844, 239] as const;
  const scale = Math.min(w / width, h / (height * 0.94));
  const x0 = (w - width * scale) / 2;
  // Leave room below the pedals for the controls on taller displays.
  const front = Math.max(...seats.map(([, , feet, size]) => feet + size * 22 / 240));
  const offset = (h - height * scale) * 0.67;
  const y0 = h > 810 ? Math.min(offset, h - 92 - front * scale) : offset;
  // FrameComputer uses the order of the players for their sideways glances.
  const players = seats.map(([animal, x, feet, size]) => ({
    member: BAND.find((m) => m.animal === animal)!,
    x: x0 + x * scale, feet: y0 + feet * scale, size: size * scale,
  })).sort((a, b) => a.x - b.x);
  const horizon = y0 + lake * scale;
  const boat = x0 + width * scale * (seats === square ? 0.5 : 0.4);
  return { players, horizon, view: landscape(w, h, horizon, boat) };
}
