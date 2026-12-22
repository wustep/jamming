import { DRUM, drumPiece } from "@/music/instruments";
import { L, S, ellipsePath, hash, mix } from "../sketch";
import { type Pt, approach, clamp } from "../affine";
import { Cup } from "./parts";
import { type Frame, type Rig, type RigCtx, damp, glide, hit, nextWhere, strokeLift, wobble } from "./types";

// A real (open-handed) kit seen from the front. Screen-left arm: hi-hat, crash, rack tom;
// screen-right arm: ride, floor tom, snare — whichever arm is free takes the snare/tom.
// The hi-hat closes on its pedal, the kick beater swings into the head, cymbals wobble.

type Piece = "ride" | "hat" | "crash" | "snare" | "tom" | "floor" | "kick";
type Hand = Exclude<Piece, "kick">;

interface PieceGeo {
  hitAt: Pt;
  /**
   * Which way the stick points at the piece, for the piece's own arm (degrees on the page: 0 to
   * the right, 90 down; mirrored for the other arm). The paw sits a stick's length back from the
   * hit along it, and the elbow behind the paw, so the stick carries on the forearm's line.
   */
  aim: number;
  /**
   * How long the stick looks (of its length): one pointing into the kit, at a drum in front of
   * the player, is seen end-on and looks shorter, and the paw comes in in front of the body.
   */
  depth: number;
  arm: "L" | "R";
}

const HAT = { x: 46, y: 150 };
const CRASH = { x: 54, y: 98 };
const RIDE = { x: 198, y: 134 };
const TOM = { x: 104, y: 158 };
const SNARE = { x: 152, y: 186 };
const FLOOR = { x: 206, y: 206 };
const KICK = { x: 120, y: 214, r: 33 };

// The cymbals stand higher than the shoulders, so their sticks point up and the arm comes up
// under them; the snare and floor tom are struck from above and outside, the elbow out.
const GEO: Record<Hand, PieceGeo> = {
  hat: { hitAt: { x: HAT.x + 8, y: HAT.y - 3 }, aim: -112, depth: 1, arm: "L" },
  crash: { hitAt: { x: CRASH.x + 8, y: CRASH.y + 2 }, aim: -108, depth: 1, arm: "L" },
  tom: { hitAt: { x: TOM.x, y: TOM.y }, aim: -40, depth: 0.8, arm: "L" },
  ride: { hitAt: { x: RIDE.x - 10, y: RIDE.y + 1 }, aim: -75, depth: 1, arm: "R" },
  snare: { hitAt: { x: SNARE.x - 2, y: SNARE.y }, aim: 160, depth: 0.65, arm: "R" },
  floor: { hitAt: { x: FLOOR.x - 2, y: FLOOR.y }, aim: 50, depth: 0.85, arm: "R" },
};

function pieceOf(pitch: number): Piece {
  if (pitch === DRUM.floorTom || pitch === DRUM.lowTom) return "floor";
  switch (drumPiece(pitch)) {
    case "kick":
      return "kick";
    case "snare":
      return "snare";
    case "hat":
      return "hat";
    case "ride":
      return "ride";
    case "crash":
      return "crash";
    default:
      return "tom"; // toms, plus cowbell/tambourine/shaker struck near the rack tom
  }
}

/** A stick is one length wherever it plays (it changed length from drum to drum). */
const STICK = 36;
const HOME: Record<"L" | "R", Hand> = { L: "hat", R: "snare" };

/**
 * Hand, stick tip and elbow direction for an arm on a piece with a given lift. A stroke comes
 * from the wrist and the forearm together: the stick tips up toward the vertical (a stick that
 * already points up turns less) while the hand rises a little.
 */
function pose(piece: Hand, arm: "L" | "R", lift: number) {
  const g = GEO[piece];
  const deg = arm === g.arm ? g.aim : 180 - g.aim;
  const a = (deg * Math.PI) / 180;
  const dir = { x: Math.cos(a), y: Math.sin(a) };
  const len = STICK * g.depth;
  const hand = { x: g.hitAt.x - dir.x * len, y: g.hitAt.y - dir.y * len - lift * 10 };
  const up = lift * (0.25 + 0.5 * Math.abs(dir.x)) * (dir.x >= 0 ? -1 : 1);
  const tip = { x: hand.x + Math.cos(a + up) * len, y: hand.y + Math.sin(a + up) * len };
  // the elbow behind the paw along the stick's line, and a little down: arms hang from the shoulders
  return { hand, tip, elbow: { x: -dir.x, y: -dir.y + 0.3 } };
}

/** A drum shell (front view): body + top head + optional hoop lugs. */
function shellPath(cx: number, top: number, rx: number, h: number, ry: number) {
  return `M${cx - rx} ${top} V${top + h} Q${cx} ${top + h + ry * 1.6} ${cx + rx} ${top + h} V${top} Z`;
}

export const drums: Rig = {
  follow: "world",
  // a seated drummer's arms hang and reach forward: long enough to show an elbow
  arm: { reach: 62, depth: 28 },
  seated: true,
  hideFeet: true,
  shadow: 96,
  render(c: RigCtx) {
    const s = hash(c.animal + "drums");
    const shell = "#c8463c";
    const shellHatch = "#e0786d";
    const brass = "#d9a43a";
    const brassInk = "#8a6418";
    const skin = "#fffaf0";
    const chrome = "#8f8b99";
    const ink = "#2c2a35";
    /** A cymbal: lathed rings under the light, the bell, and the wing nut that holds it. */
    const cymbal = (x: number, y: number, rx: number, ry: number, bell: number, seed: number, pale = 0.35) => (
      <>
        <S d={ellipsePath(x, y, rx, ry)} ink={brassInk} base={mix(brass, "#fff", pale)} hatch={brass} seed={seed} gap={3} angle={18} rough={0.6} w={1.8} />
        <path d={[0.76, 0.52].map((k) => `M${x - rx * k} ${y} a${rx * k} ${ry * k} 0 1 0 ${rx * k * 2} 0 a${rx * k} ${ry * k} 0 1 0 ${-rx * k * 2} 0`).join(" ")} stroke={brassInk} strokeOpacity={0.4} strokeWidth={0.8} fill="none" />
        <path d={`M${x - rx * 0.62} ${y - ry * 0.55} Q${x - rx * 0.2} ${y - ry * 0.95} ${x + rx * 0.2} ${y - ry * 0.86}`} stroke="#fffdf4" strokeOpacity={0.8} strokeWidth={1.2} fill="none" strokeLinecap="round" />
        <path d={`M${x - bell} ${y - 0.4} Q${x} ${y - bell * 0.95} ${x + bell} ${y - 0.4} Q${x} ${y + bell * 0.42} ${x - bell} ${y - 0.4} Z`} fill={brass} stroke={brassInk} strokeWidth={1.1} />
        <path d={`M${x} ${y - bell * 0.5} v-4`} stroke="#6d6a75" strokeWidth={2} strokeLinecap="round" />
      </>
    );
    /** The chrome on a shell: a hoop under the head and lugs down the side. */
    const hoop = (x: number, y: number, rx: number, ry: number, drop = 2.6) => (
      <>
        <path d={`M${x - rx} ${y} v${drop} Q${x} ${y + drop + ry * 2} ${x + rx} ${y + drop} v${-drop}`} fill="none" stroke="#5f5b6b" strokeWidth={2.6} strokeLinejoin="round" />
        <path d={`M${x - rx} ${y + drop * 0.6} Q${x} ${y + drop * 0.6 + ry * 2} ${x + rx} ${y + drop * 0.6}`} fill="none" stroke="#dcdae4" strokeWidth={1.3} />
      </>
    );
    const lugs = (x: number, y: number, rx: number, ry: number, h: number) =>
      [-0.72, 0, 0.72].map((k) => {
        const lx = x + rx * k;
        const ly = y + 5 + ry * Math.sqrt(1 - k * k);
        return <path key={k} d={`M${lx} ${ly} v${h}`} stroke="#dcdae4" strokeWidth={2} strokeLinecap="round" />;
      });
    const foot = (x: number, y: number, seed: number) => (
      <S d={ellipsePath(x, y, 11, 5.4)} ink={c.ink} base={mix(c.feet, "#f6f0e1", 0.25)} hatch={c.feet} seed={seed} gap={2.6} w={1.6} rough={0.5} />
    );
    return {
      back: (
        <g>
          {/* cymbal stands: crash (left boom), ride (right) */}
          <L d={`M${CRASH.x} ${CRASH.y + 3} L30 238 M30 226 L18 248 M30 226 L42 248`} ink={chrome} seed={s + 1} w={1.7} />
          <L d={`M${RIDE.x} ${RIDE.y + 3} L214 238 M214 226 L202 248 M214 226 L228 248`} ink={chrome} seed={s + 2} w={1.7} />
          <g ref={c.bag.r("crash")}>
            {cymbal(CRASH.x, CRASH.y, 27, 6.5, 5, s + 3)}
          </g>
          <g ref={c.bag.r("ride")}>
            {cymbal(RIDE.x, RIDE.y, 31, 7, 6.4, s + 5)}
          </g>
        </g>
      ),
      front: (
        <g>
          {/* ── hi-hat: stand, pedal, foot, two cymbals ── */}
          <L d={`M${HAT.x} ${HAT.y} V236 M${HAT.x} 226 L${HAT.x - 13} 248 M${HAT.x} 226 L${HAT.x + 13} 248`} ink={chrome} seed={s + 7} w={1.7} />
          <g ref={c.bag.r("hatPedal")}>
            <path d={`M${HAT.x - 14} 243 L${HAT.x + 10} 239`} stroke={ink} strokeWidth={3} strokeLinecap="round" />
            {foot(HAT.x - 4, 239, s + 8)}
          </g>
          <S d={ellipsePath(HAT.x, HAT.y + 3, 22, 4.5)} ink={brassInk} base={mix(brass, "#fff", 0.15)} hatch={brass} seed={s + 9} gap={3} rough={0.6} w={1.7} />
          <g ref={c.bag.r("hatTop")}>
            {cymbal(HAT.x, HAT.y - 2, 22, 4.5, 4.4, s + 10, 0.45)}
            <path d={`M${HAT.x} ${HAT.y - 12} V${HAT.y - 6}`} stroke={chrome} strokeWidth={1.8} strokeLinecap="round" />
          </g>

          {/* ── floor tom on its legs ── */}
          <L d={`M${FLOOR.x - 16} 226 L${FLOOR.x - 20} 248 M${FLOOR.x + 16} 226 L${FLOOR.x + 22} 248`} ink={chrome} seed={s + 11} w={1.8} />
          <g ref={c.bag.r("floor")}>
            <S d={shellPath(FLOOR.x, FLOOR.y, 21, 26, 6)} ink={ink} base={mix(shell, "#fff", 0.3)} hatch={shellHatch} seed={s + 12} gap={3.5} rough={0.7} w={1.9} />
            <path d={`M${FLOOR.x - 15.5} ${FLOOR.y + 9} v18`} stroke="#fffdf4" strokeOpacity={0.4} strokeWidth={3} strokeLinecap="round" />
            {lugs(FLOOR.x, FLOOR.y, 21, 6, 8)}
            <ellipse cx={FLOOR.x} cy={FLOOR.y} rx={21} ry={6} fill={skin} stroke={ink} strokeWidth={1.6} />
            {hoop(FLOOR.x, FLOOR.y, 21, 6)}
            <ellipse ref={c.bag.r("floorFx")} cx={FLOOR.x} cy={FLOOR.y} rx={18} ry={4.5} fill={c.fill} style={{ opacity: 0 }} />
          </g>

          {/* ── kick pedal peeking out on the floor, foot on it ── */}
          <path d="M150 245 L176 240" stroke={ink} strokeWidth={3} strokeLinecap="round" />
          <g ref={c.bag.r("kickFoot")}>{foot(167, 239, s + 16)}</g>

          {/* ── kick drum (front head with the band logo) ── */}
          <L d={`M${KICK.x - 26} 238 L${KICK.x - 36} 248 M${KICK.x + 26} 238 L${KICK.x + 36} 248`} ink={chrome} seed={s + 17} w={1.8} />
          <g ref={c.bag.r("kick")}>
            {/* the wooden hoop, the head inside it, and a soft shade round the head's edge */}
            <S d={ellipsePath(KICK.x, KICK.y, KICK.r, KICK.r - 1)} ink={ink} base={mix(shell, "#fff", 0.25)} hatch={shellHatch} gap={3.4} seed={s + 18} rough={0.6} />
            <ellipse cx={KICK.x} cy={KICK.y} rx={KICK.r - 5} ry={KICK.r - 6} fill={skin} stroke={ink} strokeWidth={1.5} />
            <S d={ellipsePath(KICK.x, KICK.y, KICK.r - 7, KICK.r - 8)} ink={ink} hatch="#ead9c4" noStroke seed={s + 19} gap={5.5} />
            {/* tension lugs around the hoop */}
            <path
              d={Array.from({ length: 10 }, (_, i) => {
                const a = (i / 10) * Math.PI * 2;
                const x = KICK.x + Math.cos(a) * (KICK.r + 1);
                const y = KICK.y + Math.sin(a) * (KICK.r);
                return `M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(a) * 3).toFixed(1)} ${(Math.sin(a) * 3).toFixed(1)}`;
              }).join(" ")}
              stroke={chrome}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <S d="M120 199 l4 9 10 1 -7 7 2 10 -9 -5 -9 5 2 -10 -7 -7 10 -1 Z" ink={mix(c.ink, "#000", 0.1)} base={c.fill} seed={s + 21} w={1.2} />
            {/* port hole in the front head: you can see the beater thump through it */}
            <circle cx={KICK.x + 15} cy={KICK.y + 16} r={7} fill="#3a3340" stroke={ink} strokeWidth={1.4} />
            <g ref={c.bag.r("beater")}>
              <circle cx={KICK.x + 15} cy={KICK.y + 16} r={3.6} fill="#f2e3c6" stroke="#8a7a5a" strokeWidth={1} />
            </g>
            <circle ref={c.bag.r("kickFx")} cx={KICK.x} cy={KICK.y} r={30} fill={c.fill} style={{ opacity: 0 }} />
          </g>
          <g ref={c.bag.r("boom")} style={{ opacity: 0 }}>
            <L d="M80 240 l-8 4 M78 228 l-10 0 M160 222 l10 -2 M163 232 l9 2" ink={ink} seed={s + 22} w={1.6} />
          </g>

          {/* ── rack tom on its mount ── */}
          <L d={`M${TOM.x + 6} 183 L${TOM.x + 2} 172`} ink={chrome} seed={s + 23} w={2.2} />
          <g ref={c.bag.r("tom")}>
            <S d={shellPath(TOM.x, TOM.y, 18, 13, 5)} ink={ink} base={mix(shell, "#fff", 0.3)} hatch={shellHatch} seed={s + 24} gap={3.5} rough={0.7} w={1.9} />
            {lugs(TOM.x, TOM.y, 18, 5, 4)}
            <ellipse cx={TOM.x} cy={TOM.y} rx={18} ry={5.5} fill={skin} stroke={ink} strokeWidth={1.6} />
            {hoop(TOM.x, TOM.y, 18, 5.2, 2.2)}
            <ellipse ref={c.bag.r("tomFx")} cx={TOM.x} cy={TOM.y} rx={15} ry={4} fill={c.fill} style={{ opacity: 0 }} />
          </g>

          {/* ── snare on its basket stand ── */}
          <L d={`M${SNARE.x} ${SNARE.y + 14} V228 M${SNARE.x} 228 L${SNARE.x - 12} 248 M${SNARE.x} 228 L${SNARE.x + 12} 248`} ink={chrome} seed={s + 26} w={1.6} />
          <g ref={c.bag.r("snare")}>
            <S d={shellPath(SNARE.x, SNARE.y, 24, 11, 6)} ink={ink} base="#e8e6ef" hatch="#a9a5b8" seed={s + 27} gap={3} rough={0.7} w={1.9} />
            {lugs(SNARE.x, SNARE.y, 24, 6, 4)}
            <ellipse cx={SNARE.x} cy={SNARE.y} rx={24} ry={6.5} fill={skin} stroke={ink} strokeWidth={1.6} />
            {hoop(SNARE.x, SNARE.y, 24, 6.2, 2.4)}
            {/* the throw-off that lifts the snares */}
            <Cup x={SNARE.x - 20} y={SNARE.y + 11} r={1.8} ink="#5f5b6b" fill="#dcdae4" />
            <ellipse ref={c.bag.r("snareFx")} cx={SNARE.x} cy={SNARE.y} rx={20} ry={4.6} fill={c.fill} style={{ opacity: 0 }} />
          </g>
        </g>
      ),
      held: (
        <g>
          {(["L", "R"] as const).map((k) => (
            <g key={k}>
              <line ref={c.bag.r("stickInk" + k)} stroke="#5a3418" strokeWidth={4} strokeLinecap="round" />
              <line ref={c.bag.r("stick" + k)} stroke="#d49a5c" strokeWidth={2.2} strokeLinecap="round" />
            </g>
          ))}
          <circle ref={c.bag.r("tipL")} r={2.4} fill="#f2e3c6" stroke="#5a3418" strokeWidth={1} />
          <circle ref={c.bag.r("tipR")} r={2.4} fill="#f2e3c6" stroke="#5a3418" strokeWidth={1} />
        </g>
      ),
    };
  },
  update(c: RigCtx, f: Frame) {
    const { s } = f;
    const m = c.mem;

    // Assign every stick hit, just played or coming up, to an arm with one rule, so a hit
    // keeps its arm from wind-up to rebound: the piece's own arm, unless that arm is striking
    // something else at the same moment (or, for the snare/tom, has only just left another piece).
    const last: Record<"L" | "R", { piece: Hand; age: number; vel: number } | null> = { L: null, R: null };
    const next: Record<"L" | "R", { piece: Hand; inSec: number } | null> = { L: null, R: null };
    const pieceAge: Partial<Record<Piece, { age: number; vel: number; pitch: number }>> = {};
    const busy: Record<"L" | "R", { t: number; piece: Hand } | null> = { L: null, R: null };
    const assign = (piece: Hand, t: number) => {
      let arm = GEO[piece].arm;
      const other = arm === "L" ? "R" : "L";
      const b = busy[arm];
      const window = piece === "snare" || piece === "tom" ? 0.12 : 0.025;
      if (b && b.piece !== piece && Math.abs(t - b.t) < window) {
        const o = busy[other];
        // only swap if the other hand isn't itself striking right then
        if (!o || o.piece === piece || Math.abs(t - o.t) >= 0.025) arm = other;
      }
      busy[arm] = { t, piece };
      return arm;
    };
    // A hat stroke under a crash is lost in it: the hand that crashes covers it, rather than
    // the other hand reaching across the kit for the hat (which crossed the arms).
    const crashAt = (t: number) => s.recent.some((o) => o.pitch === DRUM.crash && Math.abs(-o.age - t) < 0.025) || (s.upcoming ?? []).some((u) => u.pitch === DRUM.crash && Math.abs(u.inSec - t) < 0.025);
    const underCrash = (pitch: number, t: number) => pieceOf(pitch) === "hat" && crashAt(t);
    // Strokes at (nearly) the same moment go to their own arms first: the ride, hats, crash and
    // floor tom have one arm each; the snare and rack tom take whichever is left. (A ghost snare a
    // hair ahead of a ride stroke took the right arm, and the left reached across the kit to ride.)
    const flex = (p: number) => {
      const pc = pieceOf(p);
      return pc === "snare" || pc === "tom" ? 1 : 0;
    };
    const together = <T extends { pitch: number }>(xs: T[], at: (x: T) => number) => [...xs].sort((a, b) => (Math.abs(at(a) - at(b)) < 0.03 ? flex(a.pitch) - flex(b.pitch) : at(a) - at(b)));
    const recentInOrder = together([...s.recent].reverse(), (o) => -o.age);
    for (const o of recentInOrder) {
      const piece = pieceOf(o.pitch);
      pieceAge[piece] = { age: o.age, vel: o.vel, pitch: o.pitch };
      // the kick and the pedal hi-hat are played by feet, not sticks
      if (piece === "kick" || o.pitch === DRUM.hatPedal || underCrash(o.pitch, -o.age)) continue;
      const arm = assign(piece, -o.age);
      last[arm] = { piece, age: o.age, vel: o.vel };
    }
    for (const u of together(s.upcoming ?? (s.nextPitch !== null ? [{ pitch: s.nextPitch, inSec: s.nextOnsetIn, vel: 0.7 }] : []), (x) => x.inSec)) {
      const piece = pieceOf(u.pitch);
      if (piece === "kick" || u.pitch === DRUM.hatPedal || underCrash(u.pitch, u.inSec)) continue;
      const arm = assign(piece, u.inSec);
      if (!next[arm]) next[arm] = { piece, inSec: u.inSec };
    }

    for (const arm of ["L", "R"] as const) {
      const l = last[arm];
      const nx = next[arm];
      let piece: Hand;
      // travel to the next piece once the last stroke has rebounded (or it's nearly time)
      if (nx && nx.inSec < 0.3 && (!l || l.piece === nx.piece || l.age > 0.06 || nx.inSec < 0.1)) piece = nx.piece;
      else if (l && l.age < 1.5) piece = l.piece;
      else piece = HOME[arm];
      const lift = strokeLift(l ? l.age : Infinity, nx ? nx.inSec : Infinity, s.playing ? 0.6 : 0.35);
      const target = pose(piece, arm, lift);
      const kx = "x" + arm;
      const ky = "y" + arm;
      // The hand glides from drum to drum, lifted in an arc while it travels (not dragged across
      // the kit); the stroke rides on top of that exactly, so the stick still lands on the onset.
      const rest = pose(piece, arm, 0).hand;
      glide(m, kx, rest.x, f.dt, 30000, 1400);
      glide(m, ky, rest.y, f.dt, 30000, 1400);
      const arc = Math.min(9, Math.hypot(m[kx + "V"] ?? 0, m[ky + "V"] ?? 0) * 0.012);
      const hand = { x: m[kx], y: m[ky] + target.hand.y - rest.y - arc };
      // the stick turns to its new drum with the wrist rather than snapping round in one frame
      // (a long stick swung from the hat to the crash leapt its tip 80px); the stroke still lands
      const ox = damp(m, "ox" + arm, target.tip.x - target.hand.x, f.dt, 0.035);
      const oy = damp(m, "oy" + arm, target.tip.y - target.hand.y, f.dt, 0.035);
      const tip = { x: hand.x + ox, y: hand.y + oy };
      for (const k of ["stick", "stickInk"]) {
        c.bag.set(k + arm, "x1", hand.x);
        c.bag.set(k + arm, "y1", hand.y);
        c.bag.set(k + arm, "x2", tip.x);
        c.bag.set(k + arm, "y2", tip.y);
      }
      c.bag.set("tip" + arm, "cx", tip.x);
      c.bag.set("tip" + arm, "cy", tip.y);
      // soft mallets have round felt heads, where a stick has a small bead
      c.bag.set("tip" + arm, "r", s.mallets ? 5 : 2.4);
      // the elbow follows the stick round to a new drum at the arm's own pace; the fist turns with
      // the stick (it's gripped, not stuck on at a fixed angle)
      const elbow = { x: damp(m, "ex" + arm, target.elbow.x, f.dt, 0.12), y: damp(m, "ey" + arm, target.elbow.y, f.dt, 0.12) };
      f.arms[arm] = { hand, elbow, pawRot: (Math.atan2(oy, ox) * 180) / Math.PI + 90 };
    }

    // ── instrument reactions ──
    const age = (p: Piece) => pieceAge[p]?.age ?? Infinity;
    const vel = (p: Piece) => pieceAge[p]?.vel ?? 0.6;
    c.bag.tf("ride", `rotate(${(wobble(age("ride"), 22, 3.5) * 5 * vel("ride")).toFixed(2)} ${RIDE.x} ${RIDE.y})`);
    c.bag.tf("crash", `rotate(${(wobble(age("crash"), 18, 2.2) * 12 * vel("crash")).toFixed(2)} ${CRASH.x} ${CRASH.y})`);

    // Hi-hat: closed while the foot is down (closed-hat strokes, pedal chicks), open on 46.
    const hat = pieceAge.hat;
    const hatAge = hat ? hat.age : Infinity;
    const pedalChick = hat && hat.pitch === DRUM.hatPedal ? hit(hat.age, 0.1) : 0;
    const closedHold = hat && hat.pitch === DRUM.hatClosed && hat.age < 0.6 ? 1 : 0;
    const openWide = hat && hat.pitch === DRUM.hatOpen && hat.age < 0.5 ? 1 : 0;
    // foot comes down just before a pedal chick
    const pedalNext = nextWhere(s, (p) => p === DRUM.hatPedal)?.inSec ?? Infinity;
    const anticip = pedalNext < 0.12 ? 1 - pedalNext / 0.12 : 0;
    const closure = clamp(Math.max(pedalChick, closedHold * 0.9, anticip * 0.8) - openWide, 0, 1);
    m.hatClose = (m.hatClose ?? 0) + (closure - (m.hatClose ?? 0)) * approach(f.dt, 0.015);
    const hatW = hat && hat.pitch !== DRUM.hatPedal ? wobble(hatAge, 30, 7) * 3 * vel("hat") : 0;
    c.bag.tf("hatTop", `translate(0 ${(m.hatClose * 4.5 - openWide * 2.5).toFixed(2)}) rotate(${hatW.toFixed(2)} ${HAT.x} ${HAT.y})`);
    c.bag.tf("hatPedal", `rotate(${(m.hatClose * 9).toFixed(2)} ${HAT.x - 14} 243)`);

    // Snare / toms bounce and flash.
    for (const p of ["snare", "tom", "floor"] as const) {
      const h = hit(age(p), 0.07) * vel(p);
      c.bag.op(p + "Fx", h * 0.55);
      const geo = p === "snare" ? SNARE : p === "tom" ? TOM : FLOOR;
      const cx = geo.x;
      const cy = geo.y + 6;
      c.bag.tf(p, `translate(${cx} ${cy}) scale(${(1 + 0.05 * h).toFixed(3)} ${(1 - 0.03 * h).toFixed(3)}) translate(${-cx} ${-cy})`);
    }

    // Kick: the beater swings into the head as the foot presses; pulls back just before.
    const kh = hit(age("kick"), 0.09) * vel("kick");
    const kickNext = nextWhere(s, (p) => p === DRUM.kick)?.inSec ?? Infinity;
    const windup = kickNext < 0.15 ? Math.sin(Math.PI * 0.5 * (1 - kickNext / 0.15)) : 0;
    const strike = hit(age("kick"), 0.06);
    // seen through the port: pulls back (smaller) on the wind-up, swells as it hits the head
    const bs = clamp(0.75 - windup * 0.35 + strike * 0.65, 0.35, 1.5);
    const bx = KICK.x + 15;
    const by = KICK.y + 16;
    c.bag.tf("beater", `translate(${bx} ${by}) scale(${bs.toFixed(3)}) translate(${-bx} ${-by})`);
    c.bag.tf("kickFoot", `rotate(${(strike * 12 - windup * 9).toFixed(2)} 162 241)`);
    c.bag.tf("kick", `translate(${KICK.x} ${KICK.y}) scale(${(1 + 0.045 * kh).toFixed(3)}) translate(${-KICK.x} ${-KICK.y})`);
    c.bag.op("kickFx", kh * 0.35);
    c.bag.op("boom", clamp(kh * 1.4, 0, 1));

    // Lean toward the busier side; dip on accents.
    const lx = last.L ? hit(last.L.age, 0.3) : 0;
    const rx = last.R ? hit(last.R.age, 0.3) : 0;
    f.look.lean = clamp((rx - lx) * 3 + (age("crash") < 0.3 ? -3 : 0), -5, 5);
    f.look.dip = clamp(kh * 2 + hit(age("crash"), 0.15) * 3, 0, 4);
  },
};
