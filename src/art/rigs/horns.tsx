// Wind instruments: the mouthpiece rides on the head; fingerings, slide and
// valves are derived from the pitch actually sounding.

import type { ReactNode } from "react";
import { S, hash, mix } from "../sketch";
import { Cup, Plate, Tube } from "./parts";
import { type Mat, ap, approach, attr, chain, clamp, rot, scl, tr } from "../affine";
import { clarinet, tromboneSlide, trumpetValves, woodwind, type WoodwindFingering } from "../fingering";
import { type Frame, type Rig, type RigCtx, damp, glide, hit } from "./types";

const BRASS = "#f2c14e";
const BRASS_HATCH = "#d9a12e";
const BRASS_INK = "#8a6418";
const BRASS_LIGHT = mix(BRASS, "#ffffff", 0.35);
const SILVER = "#dcdce4";
const SILVER_INK = "#6d6a75";
const PEARL = "#fffaf0";

function NoteGlyph({ ink }: { ink: string }) {
  return (
    <g>
      <ellipse cx={0} cy={0} rx={3.2} ry={2.4} transform="rotate(-20)" fill={ink} />
      <path d="M2.8 -0.8 V-11 q3.8 1.6 4.6 5.6" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </g>
  );
}

function puffs(c: RigCtx): ReactNode {
  return [0, 1, 2].map((i) => (
    <g key={i} ref={c.bag.r("puff" + i)} style={{ opacity: 0 }}>
      <NoteGlyph ink={i === 1 ? c.ink : "#2c2a35"} />
    </g>
  ));
}

/** Little note doodles drifting out of the bell, one per recent onset. */
function updatePuffs(c: RigCtx, f: Frame, bell: { x: number; y: number }, dir: { x: number; y: number }, lowered: number) {
  for (let i = 0; i < 3; i++) {
    const o = f.s.recent[i];
    if (!o || o.age > 1.2 || lowered > 0.5) {
      c.bag.op("puff" + i, 0);
      continue;
    }
    // (asked for less motion, a note just shows by the bell and fades there)
    const a = c.mem.calm ? 0.35 + i * 0.2 : o.age;
    const x = bell.x + dir.x * (8 + a * 38) + Math.sin(a * 7 + i) * 3;
    const y = bell.y + dir.y * (8 + a * 38) - a * 26;
    c.bag.tf("puff" + i, `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.7 + a * 0.4).toFixed(2)})`);
    c.bag.op("puff" + i, Math.max(0, 1 - o.age / 1.2) * (0.5 + o.vel * 0.5));
  }
}

interface Wind {
  blowing: boolean;
  pitch: number | null;
  lowered: number;
  /** 1 on each tongued attack, decaying fast: the horn gives a little with it. */
  kick: number;
}

/**
 * 1 when the fingering (valves, keys) just changed, decaying fast: the paw works with it, so a
 * run looks fingered rather than the hand floating still over moving keys.
 */
function fingerTwitch(c: RigCtx, f: Frame, sig: string): number {
  const m = c.mem;
  const code = [...sig].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 1e9, 7);
  if (m.fingerSig !== code) {
    m.fingerSig = code;
    m.fingerT = f.t;
  }
  return hit(f.t - (m.fingerT ?? -Infinity), 0.06);
}

/** Shared breathing / cheeks / rest posture logic. */
function windCommon(c: RigCtx, f: Frame): Wind {
  const { s } = f;
  const m = c.mem;
  const blowing = s.active.length > 0;
  // the newest sounding note (active is newest first) is the one being fingered
  const pitch = blowing ? s.active[0].pitch : s.nextOnsetIn < 0.06 ? s.nextPitch : null;
  const quiet = !blowing && s.nextOnsetIn > 1.4 && (s.recent[0]?.age ?? Infinity) > 0.8;
  const lowerTarget = !s.playing ? (quiet ? 0.75 : 0) : quiet && (s.role === "rest" || s.nextOnsetIn > 3) ? 1 : 0;
  // the horn comes up and goes down in one easy arc (an exponential start looked like a jerk)
  if (m.lower === undefined) m.lower = 0.75;
  damp(m, "lower", lowerTarget, f.dt, lowerTarget > m.lower ? 0.32 : 0.14);
  m.cheek = (m.cheek ?? 0) + ((blowing ? 1 : 0) - (m.cheek ?? 0)) * approach(f.dt, blowing ? 0.04 : 0.1);
  f.look.mouthCovered = m.lower < 0.55;
  f.look.cheeks = m.cheek * (1 - m.lower);
  f.look.inhale = !blowing && s.nextOnsetIn < 0.45 ? 1 - s.nextOnsetIn / 0.45 : 0;
  f.look.bliss = s.active.some((n) => n.durSec > 0.9 && n.progress > 0.25) || (s.featured && blowing && s.active[0].durSec > 0.5);
  const kick = blowing ? hit(s.active[0].age, 0.05) * (0.5 + 0.5 * s.active[0].vel) : 0;
  return { blowing, pitch, lowered: m.lower, kick };
}

/**
 * How far a horn rocks: more while it's blown, more again for the soloist, easing from one to the
 * other. Switched at once, every breath between notes jolted the horn and both paws on it.
 */
function swayAmp(c: RigCtx, f: Frame, amp: number, soloLift = true): number {
  return damp(c.mem, "swayA", amp * (soloLift && f.s.featured ? 1.6 : 1), f.dt, 0.4);
}

function keyDot(c: RigCtx, key: string, x: number, y: number, r = 3) {
  return <circle key={key} ref={c.bag.r(key)} cx={x} cy={y} r={r} fill={PEARL} stroke="#2c2a35" strokeWidth={1.1} />;
}

function setKeys(c: RigCtx, fg: WoodwindFingering | null, ink: string) {
  for (let i = 0; i < 6; i++) c.bag.set("k" + i, "fill", fg && fg.holes[i] ? ink : PEARL);
  c.bag.set("kp", "fill", fg && fg.pinky ? ink : PEARL);
  c.bag.set("ko", "fill", fg && fg.octave ? ink : PEARL);
}

function placeInst(c: RigCtx, f: Frame, local: Mat) {
  c.bag.tf("inst", attr(local));
  return (x: number, y: number) => ap(chain(f.M, local), x, y);
}

// ─── Trumpet ─────────────────────────────────────────────────────────────────

export const trumpet: Rig = {
  follow: "head",
  mouthpiece: true,
  arm: { reach: 76 },
  render(c) {
    const s = hash(c.animal + "tpt");
    return {
      front: (
        <g ref={c.bag.r("inst")}>
          {/* the loop: out along the leadpipe, round the tuning slide and back under the valves */}
          <Tube d="M31 0 C19 0 19 13.5 31 13.5 H67 C78.5 13.5 78.5 0 67 0" w={2.8} ink={BRASS_INK} fill={BRASS} />
          <Tube d="M8 0 H84" w={3} ink={BRASS_INK} fill={BRASS} />
          <S d="M80 -2.6 C92 -3.6 99.5 -9 105 -18.5 C107 -12 107 12 105 18.5 C99.5 9 92 3.6 80 2.6 Z" ink={BRASS_INK} base={BRASS} hatch={BRASS_HATCH} seed={s + 2} gap={3} w={1.7} rough={0.55} />
          <ellipse cx={105} cy={0} rx={3.4} ry={18.4} fill={BRASS_LIGHT} stroke={BRASS_INK} strokeWidth={1.6} />
          <path d="M87 -2 C94 -3 98 -6 101.5 -11" stroke="#fffdf4" strokeWidth={1.3} strokeOpacity={0.75} fill="none" strokeLinecap="round" />
          {/* the mouthpiece and its cup */}
          <path d="M-3 -4 Q0.5 -3.4 2.5 -1.8 H11 V1.8 H2.5 Q0.5 3.4 -3 4 Z" fill={SILVER} stroke={SILVER_INK} strokeWidth={1.2} strokeLinejoin="round" />
          {/* the slide's finger ring, and the hook for the little finger */}
          <circle cx={70} cy={17.5} r={3} fill="none" stroke={BRASS_INK} strokeWidth={1.4} />
          <path d="M63 -2 q4 -5 6 -1" fill="none" stroke={BRASS_INK} strokeWidth={1.4} strokeLinecap="round" />
          {[35.5, 44.5, 53.5].map((x, i) => (
            <g key={i}>
              <g ref={c.bag.r("v" + i)}>
                <path d={`M${x + 3.5} -9 V-15.5`} stroke={SILVER_INK} strokeWidth={1.8} />
                <ellipse cx={x + 3.5} cy={-16.5} rx={4} ry={2.2} fill={PEARL} stroke={BRASS_INK} strokeWidth={1.2} />
              </g>
              <Plate x={x} y={-9} w={7} h={25} r={1.6} ink={BRASS_INK} fill={BRASS} />
              <path d={`M${x} -5.5 h7 M${x} 11.5 h7`} stroke={BRASS_INK} strokeWidth={0.9} strokeOpacity={0.75} />
              <path d={`M${x + 1.9} -3.5 V9.5`} stroke="#fffdf4" strokeWidth={1.2} strokeOpacity={0.75} strokeLinecap="round" />
              <Plate x={x + 1.4} y={16} w={4.2} h={2.6} r={1} ink={BRASS_INK} fill={BRASS_HATCH} sw={1} />
            </g>
          ))}
          {puffs(c)}
        </g>
      ),
    };
  },
  update(c, f) {
    const w = windCommon(c, f);
    const m = c.mem;
    const tilt = w.pitch !== null ? -8 - clamp(w.pitch - 67, -12, 16) * 0.55 : -6;
    m.tilt = (m.tilt ?? -6) + (tilt - (m.tilt ?? -6)) * approach(f.dt, 0.12);
    const lw = w.lowered;
    const local = chain(tr(c.mouth.x + lw * 4, c.mouth.y + lw * 26), rot(m.tilt + lw * 38 + w.kick * 1.2), scl(1.12));
    const toWorld = placeInst(c, f, local);
    const valves = w.pitch !== null ? trumpetValves(w.pitch) : [false, false, false];
    // valves travel down and spring back up (quick, but not a teleport)
    valves.forEach((down, i) => c.bag.tf("v" + i, `translate(0 ${damp(m, "vd" + i, down ? 4 : 0, f.dt, down ? 0.012 : 0.02).toFixed(2)})`));
    const tw = fingerTwitch(c, f, valves.join());
    updatePuffs(c, f, { x: 106, y: 0 }, { x: 1, y: -0.2 }, lw);
    const pressDepth = valves.filter(Boolean).length;
    // Right paw rests behind the valve block so the caps (and their presses) stay visible. The
    // left cradles the leadpipe by the first slide: reaching on to the valve casing laid that arm
    // across the chest.
    f.arms.R = { hand: toWorld(62, -8 + pressDepth * 0.6 + tw * 0.8), pawRot: -10 - tw * 6 };
    f.arms.L = { hand: toWorld(22, 11), pawRot: 30 };
    f.look.lean = (w.blowing ? 2 : 0) - (m.tilt + 6) * 0.15;
  },
};

// ─── Trombone ────────────────────────────────────────────────────────────────

/** Slide travel per position: the seventh is at the end of the arm's reach. */
const SLIDE_STEP = 8.5;

export const trombone: Rig = {
  follow: "head",
  mouthpiece: true,
  arm: { reach: 74 },
  render(c) {
    const s = hash(c.animal + "tbn");
    return {
      front: (
        <g ref={c.bag.r("inst")}>
          {/* the bell section, over the slide: its loop turns in front of the cheek, not across the face */}
          <Tube d="M48 -11 H21 C9.5 -11 9.5 0 21 0" w={2.8} ink={BRASS_INK} fill={BRASS} />
          <S d="M44 -13.4 C56 -14.4 64 -19 69.5 -29 C71.6 -21 71.6 -1 69.5 7 C64 -3 56 -7.6 44 -8.6 Z" ink={BRASS_INK} base={BRASS} hatch={BRASS_HATCH} seed={s + 2} gap={3} w={1.7} rough={0.55} />
          <ellipse cx={69.5} cy={-11} rx={3.4} ry={18} fill={BRASS_LIGHT} stroke={BRASS_INK} strokeWidth={1.6} />
          <path d="M52 -13 C58 -14 62.5 -17 66 -22" stroke="#fffdf4" strokeWidth={1.3} strokeOpacity={0.75} fill="none" strokeLinecap="round" />
          {/* the inner slide stays put, its two legs braced at the hand */}
          <path d="M8 0 H66 M24 9 H66" stroke={SILVER_INK} strokeWidth={3} strokeLinecap="round" />
          <path d="M8 0 H66 M24 9 H66" stroke={SILVER} strokeWidth={1.5} strokeLinecap="round" />
          <path d="M25 -11 V9" stroke={BRASS_INK} strokeWidth={2} strokeLinecap="round" />
          <path d="M-3 -4.2 Q0.5 -3.6 2.5 -1.9 H11 V1.9 H2.5 Q0.5 3.6 -3 4.2 Z" fill={SILVER} stroke={SILVER_INK} strokeWidth={1.2} strokeLinejoin="round" />
          {/* the outer slide runs out along it */}
          <g ref={c.bag.r("slide")}>
            <Tube d="M32 0 H95 C102 0 102 9 95 9 H32" w={2.4} ink={BRASS_INK} fill={BRASS} />
            <path d="M50 0 V9" stroke={BRASS_INK} strokeWidth={2.2} />
            <Cup x={101} y={8.5} r={1.7} ink={BRASS_INK} fill={BRASS} />
          </g>
          {puffs(c)}
        </g>
      ),
    };
  },
  update(c, f) {
    const w = windCommon(c, f);
    const m = c.mem;
    // the slide sets off for the next note as this one ends, and arrives with it
    // (but not before this note has sounded: in a fast line the next is due almost at once)
    const heard = (f.s.active[0]?.age ?? Infinity) > 0.05;
    const next = heard && f.s.nextOnsetIn < 0.12 && f.s.nextPitch !== null ? f.s.nextPitch : null;
    const aim = next ?? w.pitch;
    const pos = aim !== null ? tromboneSlide(aim) : m.pos ?? 1;
    if (aim !== null) m.pos = pos;
    const lw = w.lowered;
    // horn down, slide closed (locked in first, as players rest it); a shift speeds up and lands
    // quick enough to cross six positions in the time a fast line gives it
    glide(m, "slide", (pos - 1) * SLIDE_STEP * (1 - lw), f.dt, 24000, 900);
    c.bag.tf("slide", `translate(${m.slide.toFixed(2)} 0)`);
    const local = chain(tr(c.mouth.x + lw * 2, c.mouth.y + lw * 30), rot(6 + lw * 40 + w.kick));
    const toWorld = placeInst(c, f, local);
    updatePuffs(c, f, { x: 72, y: -11 }, { x: 1, y: -0.3 }, lw);
    f.arms.R = { hand: toWorld(50 + m.slide, 5), pawRot: -20 };
    f.arms.L = { hand: toWorld(22, -6), pawRot: 20 };
    f.look.lean = w.blowing ? 1.5 + m.slide * 0.03 : 0;
  },
};

// ─── Saxophone (tenor) ───────────────────────────────────────────────────────

const SAX_KEYS: [number, number][] = [
  [32, 38],
  [33, 48],
  [34, 58],
  [34.5, 72],
  [35.3, 82],
  [36, 92],
];

/**
 * How far the tenor slants from the mouthpiece (degrees): it hangs off the player's right hip,
 * the bottom of the horn in toward the body.
 */
const SAX_SLANT = -12;
/** Short enough that the bow of the horn clears the floor (and the player's name under it). */
const SAX_SCALE = 0.94;

export const sax: Rig = {
  follow: "head",
  mouthpiece: true,
  // the horn hangs in front of the body; the elbows come out to the sides
  arm: { reach: 70, depth: 22 },
  render(c) {
    const s = hash(c.animal + "sax");
    return {
      front: (
        <g ref={c.bag.r("inst")}>
          {/* drawn bell-right, hung bell-left: a tenor sits at the player's right side (viewer-left) */}
          <g transform="scale(-1 1)">
            <S d="M26.5 22 L29 98 Q32 118 48 118 Q64 118 66 98 L74 66 L82 57 L54 60 L58 74 L55 96 Q53 103 49 103 Q45 103 44 96 L35.5 22 Z" ink={BRASS_INK} base={BRASS} hatch={BRASS_HATCH} seed={s + 2} gap={3} rough={0.7} w={1.9} />
            {/* the neck and its mouthpiece, corked on */}
            <Tube d="M5 0 C16 -2 24 5 28.5 13 Q31 18 31 23" w={4.6} ink={BRASS_INK} fill={BRASS} />
            <path d="M-4 -2 L6 -3.6 L7 3.4 L-4 2.4 Z" fill="#3b3446" stroke="#1f1c26" strokeWidth={1.2} strokeLinejoin="round" />
            <Plate x={26} y={21.5} w={10} h={3.4} r={1.4} ink={BRASS_INK} fill={BRASS_LIGHT} sw={1.1} />
            {/* the bell looks up at you: its rim, and the dark down inside it */}
            <g transform="rotate(-6 68 58.5)">
              <ellipse cx={68} cy={58.5} rx={14.6} ry={4.8} fill={mix(BRASS, "#3b3446", 0.42)} stroke={BRASS_INK} strokeWidth={1.6} />
              <path d="M56 57 Q67 52.8 79.5 56.4" stroke={BRASS_LIGHT} strokeWidth={1.3} fill="none" strokeLinecap="round" />
            </g>
            <path d="M31.5 28 L34 95 Q36 111 47 112.5 M69 70 L62 99" stroke="#fffdf4" strokeWidth={1.3} strokeOpacity={0.5} fill="none" strokeLinecap="round" />
            {/* the rods, and the big cups on the bow and the bell */}
            <path d="M39.5 32 L43 92" stroke={BRASS_INK} strokeWidth={1.2} strokeOpacity={0.8} />
            <Cup x={49} y={110} r={4} ink={BRASS_INK} fill={BRASS_LIGHT} dot />
            <Cup x={61.5} y={97} r={3.6} ink={BRASS_INK} fill={BRASS_LIGHT} dot />
            <Cup x={64.5} y={83} r={3.6} ink={BRASS_INK} fill={BRASS_LIGHT} dot />
            {SAX_KEYS.map(([x, y], i) => keyDot(c, "k" + i, x, y))}
            {keyDot(c, "ko", 27.5, 30, 2.2)}
            {keyDot(c, "kp", 41, 88, 2.4)}
          </g>
          {puffs(c)}
        </g>
      ),
    };
  },
  update(c, f) {
    const w = windCommon(c, f);
    const lw = w.lowered;
    const sway = Math.sin(f.t * 1.5) * swayAmp(c, f, w.blowing ? 3 : 1);
    // lowered, the horn swings out from the body and hangs on its strap
    const local = chain(tr(c.mouth.x - lw * 6, c.mouth.y + lw * 10), rot(SAX_SLANT + sway * 0.6 + lw * 10 + w.kick * 0.8), scl(SAX_SCALE));
    const place = placeInst(c, f, local);
    // the horn's own (bell-right) drawing coordinates, mirrored as it's drawn
    const toWorld = (x: number, y: number) => place(-x, y);
    const fg = w.pitch !== null ? woodwind(w.pitch + 14, 74) : null;
    setKeys(c, fg, c.ink);
    const tw = fg ? fingerTwitch(c, f, fg.holes.join() + fg.octave) : 0;
    updatePuffs(c, f, { x: -68, y: 56 }, { x: -0.25, y: -1 }, lw);
    const m = c.mem;
    // fingers down press the paw into the keys; it eases there and back, as fingers do
    const upperDown = damp(m, "saxU", fg ? fg.holes.slice(0, 3).filter(Boolean).length : 0, f.dt, 0.03);
    const lowerDown = damp(m, "saxL", fg ? fg.holes.slice(3).filter(Boolean).length : 0, f.dt, 0.03);
    // A player's left hand takes the upper stack, reaching in from the body side; the right arm
    // hangs to the lower stack, its paw round the outside of the horn. Both paws sit beside
    // their keys, fingers over them, so the keys still show what's fingered.
    f.arms.R = { hand: toWorld(24 + upperDown * 0.9 + tw, 46), pawRot: -80 - tw * 8 };
    f.arms.L = { hand: toWorld(44 - lowerDown * 0.9 - tw, 80), pawRot: 80 + tw * 8 };
    f.look.lean = sway;
  },
};

// ─── Clarinet ────────────────────────────────────────────────────────────────

const CL_KEYS: [number, number][] = [
  [0, 26],
  [0, 36],
  [0, 46],
  [0, 64],
  [0, 74],
  [0, 84],
];

export const clarinetRig: Rig = {
  follow: "head",
  mouthpiece: true,
  arm: { reach: 56 },
  render(c) {
    const s = hash(c.animal + "cl");
    const wood = "#3b3446";
    return {
      front: (
        <g ref={c.bag.r("inst")}>
          <S d="M-3.2 0 L3.2 0 L4.2 98 L-4.2 98 Z" ink="#1f1c26" base={wood} hatch="#6a5f7d" seed={s} gap={3} rough={0.6} w={1.7} />
          <S d="M-4.2 96 Q-6 108 -12 116 Q0 119 12 116 Q6 108 4.2 96 Z" ink="#1f1c26" base={wood} hatch="#6a5f7d" seed={s + 1} gap={3} rough={0.6} w={1.7} />
          {/* silver: the ferrules at the joints, the bell's ring, and the keywork down one side */}
          {([[15, 4.6], [54, 5], [92.5, 5.6]] as const).map(([y, hw]) => (
            <Plate key={y} x={-hw} y={y} w={hw * 2} h={3.6} ink={SILVER_INK} fill={SILVER} sw={0.9} />
          ))}
          <path d="M-10.4 113.4 Q0 116.6 10.4 113.4" stroke={SILVER} strokeWidth={1.8} fill="none" />
          <path d="M5.4 22 V50 M5.4 62 V88 M5.4 70 l4 3 M5.4 78 l4 3" stroke={SILVER_INK} strokeWidth={2.4} strokeLinecap="round" fill="none" />
          <path d="M5.4 22 V50 M5.4 62 V88 M5.4 70 l4 3 M5.4 78 l4 3" stroke={SILVER} strokeWidth={1.2} strokeLinecap="round" fill="none" />
          <path d="M-1.6 4 L-2.2 92" stroke="#fffdf4" strokeOpacity={0.22} strokeWidth={1.2} strokeLinecap="round" />
          <path d="M-1.6 -6.5 L2.2 -6 L3.2 2 L-3.2 2 Z" fill="#2c2a35" stroke="#1f1c26" strokeWidth={1} strokeLinejoin="round" />
          {CL_KEYS.map(([x, y], i) => keyDot(c, "k" + i, x, y, 2.6))}
          {keyDot(c, "ko", -5, 22, 1.8)}
          {keyDot(c, "kp", 5, 90, 1.8)}
          {puffs(c)}
        </g>
      ),
    };
  },
  update(c, f) {
    const w = windCommon(c, f);
    const lw = w.lowered;
    const sway = Math.sin(f.t * 1.3) * swayAmp(c, f, w.blowing ? 2.5 : 0.8);
    // Higher notes: the bell lifts a little, like players do.
    const m = c.mem;
    const lift = w.pitch !== null ? clamp((w.pitch - 70) * 0.5, -4, 10) : 0;
    m.cl = (m.cl ?? 0) + (lift - (m.cl ?? 0)) * approach(f.dt, 0.2);
    // The bell angles toward the screen-left arm, which holds the lower joint: angled the other
    // way, that arm reached across the body under the upper hand and the arms crossed.
    const local = chain(tr(c.mouth.x, c.mouth.y + 2 + lw * 8), rot(16 + m.cl + lw * 18 + sway + w.kick), scl(0.95));
    const toWorld = placeInst(c, f, local);
    const fg = w.pitch !== null ? clarinet(w.pitch + 2) : null;
    setKeys(c, fg, "#2c2a35");
    const tw = fg ? fingerTwitch(c, f, fg.holes.join() + fg.octave) : 0;
    updatePuffs(c, f, { x: 0, y: 118 }, { x: -0.3, y: 1 }, lw);
    f.arms.R = { hand: toWorld(-4, 38), pawRot: 80 + tw * 7 };
    f.arms.L = { hand: toWorld(-4, 76), pawRot: 80 - tw * 7 };
    f.look.lean = sway * 0.8;
  },
};

// ─── Flute ───────────────────────────────────────────────────────────────────

const FL_KEYS: [number, number][] = [
  [-30, -3],
  [-38, -3],
  [-46, -3],
  [-62, -3],
  [-70, -3],
  [-78, -3],
];

export const flute: Rig = {
  follow: "head",
  mouthpiece: true,
  arm: { reach: 68 },
  render(c) {
    const s = hash(c.animal + "fl");
    const silver = "#e3e2ea";
    return {
      front: (
        <g ref={c.bag.r("inst")}>
          <S d="M16 -3 L-98 -3 L-98 3 L16 3 Z" ink="#5d5870" base={silver} hatch="#b9b6c8" seed={s} gap={3} w={1.5} rough={0.5} />
          <path d="M13 -1.3 H-95" stroke="#fffdf4" strokeWidth={1.3} strokeOpacity={0.8} strokeLinecap="round" />
          {[-14.5, -53, -90, 13].map((x) => (
            <Plate key={x} x={x} y={-3.9} w={3} h={7.8} ink="#5d5870" fill="#f4f3f8" sw={0.9} />
          ))}
          <path d="M-24 3.4 H-82" stroke="#5d5870" strokeWidth={1.3} strokeLinecap="round" />
          <ellipse cx={0} cy={-2.4} rx={6} ry={3} fill="#f4f3f8" stroke="#5d5870" strokeWidth={0.9} />
          <ellipse cx={0} cy={-3} rx={2.6} ry={1.4} fill="#2c2a35" />
          {FL_KEYS.map(([x, y], i) => keyDot(c, "k" + i, x, y, 2.6))}
          {keyDot(c, "ko", -20, -3, 1.8)}
          {keyDot(c, "kp", -86, -3, 1.8)}
          {puffs(c)}
        </g>
      ),
    };
  },
  update(c, f) {
    const w = windCommon(c, f);
    const lw = w.lowered;
    const m = c.mem;
    const tilt = w.pitch !== null ? clamp((w.pitch - 78) * 0.25, -4, 5) : 0;
    m.ft = (m.ft ?? 0) + (tilt - (m.ft ?? 0)) * approach(f.dt, 0.2);
    const sway = Math.sin(f.t * 1.2) * swayAmp(c, f, w.blowing ? 2 : 0.6, false);
    const local = chain(tr(c.mouth.x + 2, c.mouth.y + 1 + lw * 22), rot(-10 + m.ft + sway - lw * 25 - w.kick * 0.8));
    const toWorld = placeInst(c, f, local);
    const fg = w.pitch !== null ? woodwind(w.pitch, 74) : null;
    setKeys(c, fg, c.ink);
    const tw = fg ? fingerTwitch(c, f, fg.holes.join() + fg.octave) : 0;
    updatePuffs(c, f, { x: -100, y: 0 }, { x: -1, y: -0.3 }, lw);
    // the upper hand sits by the embouchure keys: farther along, its arm lay across the chest
    f.arms.R = { hand: toWorld(-32, 5 + tw * 0.8), pawRot: tw * 6 };
    f.arms.L = { hand: toWorld(-70, 5 + tw * 0.8), pawRot: -tw * 6 };
    f.look.lean = -2 + sway;
  },
};
