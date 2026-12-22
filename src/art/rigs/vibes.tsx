import { mix, rectPath } from "../sketch";
import { Cup, Plate } from "./parts";
import { clamp } from "../affine";
import { ANCHOR } from "../animals";
import { isBlack, keyUnits } from "../fingering";
import { type Frame, type Rig, type RigCtx, damp, glide, slewTo, hit, strokeLift } from "./types";

// Bars F3 (53) … F6 (89).
const LO = 53;
const HI = 89;
const X0 = 20;
const X1 = 220;
const NAT_Y = 190;
const ACC_Y = 175;
const COUNT = keyUnits(HI) - keyUnits(LO) + 1;
const BW = (X1 - X0) / COUNT;
const MALLET = 34;
const POOL = 6;

export function barX(p: number) {
  const q = clamp(p, LO - 5, HI + 5);
  return X0 + (keyUnits(q) - keyUnits(LO) + 0.5) * BW;
}
const barY = (p: number) => (isBlack(p) ? ACC_Y + 5 : NAT_Y + 6);
function barLen(p: number, black: boolean) {
  const t = (clamp(p, LO, HI) - LO) / (HI - LO);
  return (black ? 14 : 22) - t * 7;
}

// Four-mallet grip, like a jazz vibraphonist: per paw an outer mallet (0) and an inner one (1).
type Mallet = "L0" | "L1" | "R1" | "R0";
const MALLETS: Mallet[] = ["L0", "L1", "R1", "R0"];

/**
 * Which mallet takes which note. Chords spread across the mallets low → high (two notes:
 * the inner pair; three: both left + right inner; four: all of them). A single note goes to
 * the inner mallet of the nearer paw, and that paw's outer mallet stays a few steps outside.
 */
function grip(chord: number[], m: Record<string, number>): Partial<Record<Mallet, number>> {
  const ps = [...new Set(chord)].sort((a, b) => a - b);
  if (ps.length >= 4) return { L0: ps[0], L1: ps[1], R1: ps[ps.length - 2], R0: ps[ps.length - 1] };
  if (ps.length === 3) return { L0: ps[0], L1: ps[1], R1: ps[2], R0: Math.max(m.pR0, ps[2] + 3) };
  if (ps.length === 2) {
    // a close pair at either end of the bars is one paw's two mallets: both paws down there
    // laid the far arm across the body
    if (ps[1] - ps[0] <= 9 && barX(ps[1]) < 76) return { L0: ps[0], L1: ps[1], R1: Math.max(m.pR1, ps[1] + 3), R0: Math.max(m.pR0, ps[1] + 7) };
    if (ps[1] - ps[0] <= 9 && barX(ps[0]) > 164) return { R1: ps[0], R0: ps[1], L1: Math.min(m.pL1, ps[0] - 3), L0: Math.min(m.pL0, ps[0] - 7) };
    return { L1: ps[0], R1: ps[1], L0: Math.min(m.pL0, ps[0] - 3), R0: Math.max(m.pR0, ps[1] + 3) };
  }
  const p = ps[0];
  let arm: "L" | "R" = Math.abs(p - m.pL1) <= Math.abs(p - m.pR1) ? "L" : "R";
  // don't cross the other paw
  if (arm === "L" && p > m.pR1 + 2) arm = "R";
  if (arm === "R" && p < m.pL1 - 2) arm = "L";
  return arm === "L" ? { L1: p, L0: p - 4, R1: Math.max(m.pR1, p + 3), R0: Math.max(m.pR0, p + 7) } : { R1: p, R0: p + 4, L1: Math.min(m.pL1, p - 3), L0: Math.min(m.pL0, p - 7) };
}

export const vibes: Rig = {
  follow: "world",
  arm: { reach: 56 },
  seated: true,
  shadow: 104,
  render(c: RigCtx) {
    const nat: string[] = [];
    const acc: string[] = [];
    for (let p = LO; p <= HI; p++) {
      const x = barX(p);
      const b = isBlack(p);
      const len = barLen(p, b);
      (b ? acc : nat).push(rectPath(x - BW * (b ? 0.36 : 0.42), b ? ACC_Y : NAT_Y, BW * (b ? 0.72 : 0.84), len, 1.5));
    }
    const metal = "#d9d6e2";
    const metalInk = "#5d5870";
    const gold = "#e8c46a";
    const goldInk = "#9a7424";
    // one resonator tube under every natural bar, longest in the bass, and behind them the
    // accidentals' own bank, in shade: a solid row, so the player isn't seen through the gaps
    const tubes: string[] = [];
    let bank = `M${X0 - 1} ${NAT_Y + 14} H${X1 + 1}`;
    for (let p = HI; p >= LO; p--) {
      if (isBlack(p)) continue;
      const x = barX(p);
      const len = 30 - ((p - LO) / (HI - LO)) * 18;
      tubes.push(`M${x.toFixed(1)} ${NAT_Y + 20} V${(NAT_Y + 24 + len).toFixed(1)}`);
      bank += ` L${(x + BW / 2).toFixed(1)} ${(NAT_Y + 19 + len).toFixed(1)} L${(x - BW / 2).toFixed(1)} ${(NAT_Y + 19.8 + len).toFixed(1)}`;
    }
    bank += " Z";
    // the light down each bar
    const glints = Array.from({ length: HI - LO + 1 }, (_, i) => LO + i)
      .filter((p) => !isBlack(p))
      .map((p) => `M${(barX(p) - BW * 0.24).toFixed(1)} ${NAT_Y + 8} V${(NAT_Y + barLen(p, false) - 3).toFixed(1)}`);
    const cordN: string[] = [];
    const cordA: string[] = [];
    for (let p = LO; p <= HI; p++) {
      const x = barX(p);
      (isBlack(p) ? cordA : cordN).push(`M${(x - 1).toFixed(1)} ${isBlack(p) ? ACC_Y + 3 : NAT_Y + 4} h2`);
    }
    return {
      // the damper pedal: a long bar near the floor, so the foot finds it wherever the player stands
      back: (
        <g ref={c.bag.r("pedal")}>
          <path d="M30 238 L40 244.5 M210 238 L200 244.5" stroke="#3b3446" strokeWidth={1.8} strokeLinecap="round" />
          <Plate x={38} y={243} w={164} h={3.8} r={1.9} ink="#3b3446" fill="#a9a5b5" />
        </g>
      ),
      front: (
        <g>
          {/* legs on little wheels, braced low down */}
          <path d="M26 212 L21 246 M214 212 L219 246 M24 238 H216" stroke="#3b3446" strokeWidth={4} strokeLinecap="round" fill="none" />
          <path d="M26 212 L21 246 M214 212 L219 246 M24 238 H216" stroke="#6d6680" strokeWidth={1.8} strokeLinecap="round" fill="none" />
          <Cup x={21} y={249.5} r={3.2} ink="#3b3446" fill="#8f8b99" />
          <Cup x={219} y={249.5} r={3.2} ink="#3b3446" fill="#8f8b99" />
          {/* gold resonators hanging under the bars */}
          <path d={bank} fill={mix(goldInk, "#2c2a35", 0.35)} stroke="#3b3446" strokeWidth={1.2} strokeLinejoin="round" />
          <path d={tubes.join(" ")} stroke={mix(goldInk, "#2c2a35", 0.2)} strokeWidth={BW * 0.72} strokeLinecap="round" />
          <path d={tubes.join(" ")} stroke={gold} strokeWidth={BW * 0.5} strokeLinecap="round" />
          <path d={tubes.join(" ")} stroke="#fff6d8" strokeWidth={1} strokeOpacity={0.8} transform={`translate(${(-BW * 0.13).toFixed(2)} 0)`} strokeLinecap="round" />
          {/* the frame: two rails between end blocks */}
          <Plate x={15} y={ACC_Y + 2.5} w={210} h={4.4} r={2.2} ink="#3b3446" fill="#6d6680" />
          <Plate x={13} y={NAT_Y + 3.5} w={214} h={5} r={2.5} ink="#3b3446" fill="#6d6680" />
          <Plate x={11} y={ACC_Y - 1} w={6.4} h={NAT_Y - ACC_Y + 14} r={2.4} ink="#3b3446" fill="#5b5468" />
          <Plate x={222.6} y={ACC_Y - 1} w={6.4} h={NAT_Y - ACC_Y + 14} r={2.4} ink="#3b3446" fill="#5b5468" />
          {/* bars: accidentals raised behind, naturals in front, each its own bar on the cord */}
          <path d={acc.join(" ")} fill={mix(metal, "#2c2a35", 0.16)} stroke={metalInk} strokeWidth={1} />
          <path d={nat.join(" ")} fill={mix(metal, "#ffffff", 0.35)} stroke={metalInk} strokeWidth={1.1} />
          <path d={glints.join(" ")} stroke="#ffffff" strokeWidth={1.3} strokeOpacity={0.9} strokeLinecap="round" />
          <path d={[...cordN, ...cordA].join(" ")} stroke="#2c2a35" strokeWidth={1.6} strokeLinecap="round" />
          {Array.from({ length: POOL }, (_, i) => (
            <rect key={i} ref={c.bag.r("bf" + i)} width={BW * 0.84} height={20} rx={1.5} fill={c.fill} style={{ opacity: 0 }} />
          ))}
        </g>
      ),
      held: (
        <g>
          {MALLETS.map((k) => (
            <g key={k}>
              <line ref={c.bag.r("m" + k)} stroke="#8a5a2b" strokeWidth={2} strokeLinecap="round" />
              <g ref={c.bag.r("mb" + k)}>
                <circle r={5.2} fill={k[0] === "L" ? "#c8463c" : "#3b5bab"} stroke="#2c2a35" strokeWidth={1.2} />
                <path d="M-3 -1.8 q3 -2.2 6 0 M-3.5 1.3 q3.5 -2.2 7 0" stroke="#fffdf4" strokeOpacity={0.55} strokeWidth={1} fill="none" />
              </g>
            </g>
          ))}
        </g>
      ),
    };
  },
  update(c: RigCtx, f: Frame) {
    const { s } = f;
    const m = c.mem;
    if (m.pL1 === undefined) {
      m.pL0 = 60;
      m.pL1 = 65;
      m.pR1 = 77;
      m.pR0 = 81;
      for (const k of MALLETS) m["t" + k] = -Infinity;
    }
    // New onsets, grouped into chords (everything struck within 20 ms), oldest first.
    if (m.seenBeat !== undefined && s.beat < m.seenBeat - 0.25) m.lastOnsetBeat = -Infinity;
    m.seenBeat = s.beat;
    const bps = (s.bpm || 120) / 60;
    const fresh = s.recent.filter((o) => o.age <= 0.5 && s.beat - o.age * bps > (m.lastOnsetBeat ?? -Infinity) + 0.01);
    for (const age of [...new Set(fresh.map((o) => Math.round(o.age * 50) / 50))].sort((a, b) => b - a)) {
      const chord = fresh.filter((o) => Math.abs(o.age - age) < 0.02).map((o) => o.pitch);
      const T = f.t - age;
      for (const [k, p] of Object.entries(grip(chord, m))) {
        m["p" + k] = p;
        if (chord.includes(p)) m["t" + k] = T;
      }
      m.lastOnsetBeat = Math.max(m.lastOnsetBeat ?? -Infinity, s.beat - age * bps);
    }
    // What's coming: the next chord (or note) gets the same grip, so the right mallets wind up.
    const next: Partial<Record<Mallet, { pitch: number; inSec: number; strike: boolean }>> = {};
    const up = (s.upcoming ?? (s.nextPitch !== null ? [{ pitch: s.nextPitch, inSec: s.nextOnsetIn, vel: 0.7 }] : [])).filter((u) => u.inSec < 0.25);
    if (up.length) {
      const first = up.filter((u) => u.inSec - up[0].inSec < 0.02);
      const chord = first.map((u) => u.pitch);
      for (const [k, p] of Object.entries(grip(chord, m))) next[k as Mallet] = { pitch: p, inSec: first[0].inSec, strike: chord.includes(p) };
    }

    const heads = {} as Record<Mallet, { x: number; y: number }>;
    /** How far each head is lifted off its bar (px). */
    const lifted = {} as Record<Mallet, number>;
    for (const k of MALLETS) {
      const lastAge = f.t - m["t" + k];
      // a mallet rebounds off its bar before it travels to the next one
      const nx = next[k] && (lastAge > 0.07 || next[k]!.inSec < 0.1) ? next[k] : undefined;
      const pitch = nx ? nx.pitch : m["p" + k];
      let lift = strokeLift(lastAge, nx?.strike ? nx.inSec : Infinity, s.playing ? 0.6 : 0.3);
      // an outer mallet that isn't playing rides a little higher, out of the way (eased, or it pops up)
      const park = k.endsWith("0") && !nx?.strike && lastAge > 0.15 ? 0.75 : 0;
      m["park" + k] = slewTo(m["park" + k] ?? park, park, f.dt, 0.05, 4);
      lift = Math.max(lift, m["park" + k]);
      const kx = "x" + k;
      glide(m, kx, barX(pitch), f.dt, 26000, 1100);
      // the accidental row sits higher than the naturals: ease between them too
      glide(m, "y" + k, barY(pitch), f.dt, 20000, 600);
      lifted[k] = lift * 22;
      heads[k] = { x: m[kx], y: m["y" + k] - lifted[k] };
    }
    const most = f.reach * 0.99;
    for (const arm of ["L", "R"] as const) {
      const a = heads[(arm + "0") as Mallet];
      const b = heads[(arm + "1") as Mallet];
      // The paw sits above both heads and outside them, so the shafts slant in from it the way the
      // forearm does (straight down from right above, they hung bent back under the forearm). A
      // stroke is mostly wrist: the heads lift off the bars and the paw rises only a third as far
      // (carried up whole, the paws rode up to the chin on every note).
      const side = arm === "L" ? -1 : 1;
      const k0 = (arm + "0") as Mallet;
      const k1 = (arm + "1") as Mallet;
      const rest = Math.min(a.y + lifted[k0], b.y + lifted[k1]);
      const hand = { x: (a.x + b.x) / 2 + side * 14, y: rest - MALLET + 16 - Math.max(lifted[k0], lifted[k1]) * 0.35 };
      m["x" + arm] = hand.x;
      // the arm doesn't stretch: at the end of its reach the paw gives up its place outside the
      // heads first, and only then (until the player has walked over) do the mallets stop short
      const sh = f.shoulders[arm];
      const rx = Math.sqrt(Math.max(0, most * most - (hand.y - sh.y) ** 2));
      const mid = (a.x + b.x) / 2;
      const dx = clamp(mid, sh.x - rx, sh.x + rx) - mid;
      hand.x = clamp(hand.x, sh.x - rx, sh.x + rx);
      for (const k of [arm + "0", arm + "1"]) {
        const h = heads[k as Mallet];
        c.bag.tf("mb" + k, `translate(${(h.x + dx).toFixed(1)} ${h.y.toFixed(1)})`);
        c.bag.set("m" + k, "x1", hand.x);
        c.bag.set("m" + k, "y1", hand.y);
        c.bag.set("m" + k, "x2", h.x + dx);
        c.bag.set("m" + k, "y2", h.y);
      }
      // the elbow behind the paw, along the shafts' line and a little down
      const shaft = { x: (a.x + b.x) / 2 + dx - hand.x, y: (a.y + b.y) / 2 - hand.y };
      const sl = Math.hypot(shaft.x, shaft.y) || 1;
      f.arms[arm] = { hand, elbow: { x: -shaft.x / sl, y: -shaft.y / sl + 0.3 }, pawRot: arm === "L" ? 15 : -15, spread: clamp(Math.abs(a.x - b.x) / 14, 1, 1.6) };
    }
    // Bars ring while the note sounds (vibes sustain), flash on the strike.
    let i = 0;
    for (const n of s.active) {
      if (i >= POOL) break;
      const b = isBlack(n.pitch);
      c.bag.set("bf" + i, "x", barX(n.pitch) - BW * 0.42);
      c.bag.set("bf" + i, "y", b ? ACC_Y : NAT_Y);
      c.bag.set("bf" + i, "height", barLen(n.pitch, b));
      c.bag.op("bf" + i, 0.25 + 0.5 * hit(n.age, 0.12));
      i++;
    }
    for (; i < POOL; i++) c.bag.op("bf" + i, 0);
    // Damper pedal: down while notes ring on (held notes, chords), up to stop them, and lifted for
    // an instant as a new chord lands so the old one doesn't smear into it.
    const ringing = s.active.some((n) => n.durSec > 0.35) || s.active.length >= 2;
    const fresh2 = s.recent.filter((o) => o.age < 0.06).length >= 2;
    const want = s.playing && ringing && !fresh2 ? 1 : 0;
    const pedal = damp(m, "pedal", want, f.dt, want ? 0.04 : 0.03);
    c.bag.tf("pedal", `translate(0 ${(pedal * 1.6).toFixed(2)})`);
    f.look.pedal = pedal;
    // the player walks along the bars toward where the mallets are, and leans the rest of the way
    const mid = (m.xL + m.xR) / 2 - 120;
    // (far enough for a chord at the end of the bars: short of it, the far arm lay across the chest)
    // and far enough for each paw to be within reach of where its mallets are going
    let lo = -Infinity;
    let hi = Infinity;
    for (const arm of ["L", "R"] as const) {
      const sh = arm === "L" ? ANCHOR.shoulderL : ANCHOR.shoulderR;
      const ks = [arm + "0", arm + "1"] as Mallet[];
      const to = ks.map((k) => barX(next[k]?.pitch ?? m["p" + k]));
      const x = (to[0] + to[1]) / 2 + (arm === "L" ? -6 : 6);
      const y = Math.min(...ks.map((k) => heads[k].y)) - MALLET + 12;
      const rx = Math.sqrt(Math.max(0, (f.reach * 0.9) ** 2 - (y - sh.y) ** 2));
      lo = Math.max(lo, x - sh.x - rx);
      hi = Math.min(hi, x - sh.x + rx);
    }
    const walk = clamp(mid * 0.7, -34, 34);
    f.look.shift = clamp(lo <= hi ? clamp(walk, lo, hi) : (lo + hi) / 2, -34, 34);
    f.look.lean = clamp(mid * 0.05, -5, 5);
    f.look.bliss = s.active.some((n) => n.durSec > 1.2 && n.progress > 0.2);
  },
};
