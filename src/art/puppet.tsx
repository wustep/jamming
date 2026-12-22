// A musician as a drawing and the hand that moves it: the animal, its instrument, and `step`,
// which poses both for a moment of the music. There's no React state here and no hooks, so the
// stage can drive it sixty times a second (AnimalSprite) and a link card can pose it once and
// write it out as a picture (still.tsx).

import type { ReactNode } from "react";
import type { AnimalId, InstrumentId, MemberFrameState } from "@/music/types";
import { ANIMALS, INSTRUMENTS } from "@/music/instruments";
import { ANCHOR, type AnimalArt, Blush, Mouth, Pupil, Sclera, animalArt } from "./animals";
import { BLUSH, PENCIL, S, ellipsePath, hash, mix, tint } from "./sketch";
import { type Pt, approach, attr, clamp } from "./affine";
import { Motion, randAt } from "./motion";
import { RIGS } from "./rigs";
import { ARM_W, type ArmSpec, type ArmState, armFor, armPaths, poseArm } from "./arm";
import { Bag, type Frame, type Rig, type RigCtx, type RigParts, armOf } from "./rigs/types";

/** The sprite's own coordinates: a player is drawn in this box, feet at ANCHOR.ground. */
export const VB_W = 240;
export const VB_H = 270;

/**
 * Is this player in the middle of a phrase: a note sounding, one just played, or one about to
 * land? A soloist's spotlight and sparkles dim in the gaps between phrases, so the solo is seen
 * to breathe the way it's heard to.
 */
export function isPhrasing(s: MemberFrameState): boolean {
  return s.active.length > 0 || (s.recent[0]?.age ?? Infinity) < 0.6 || s.nextOnsetIn < 0.35;
}

export const IDLE_STATE: MemberFrameState = {
  playing: false,
  beat: 0,
  beatPhase: 0,
  bpm: 100,
  beatsPerBar: 4,
  active: [],
  recent: [],
  nextOnsetIn: Infinity,
  nextPitch: null,
  role: "rest",
  energy: 0.3,
  featured: false,
};

const SPARKS: Pt[] = [
  { x: 58, y: 58 },
  { x: 186, y: 64 },
  { x: 196, y: 132 },
];

/** The floor's shade under a player's feet: the stage's own (Stage.tsx), or the paper's. */
const SHADE = "var(--stage-shade, #b9ab8c)";

export class Puppet {
  readonly art: AnimalArt;
  readonly rig: Rig;
  readonly arms: ArmSpec;
  private readonly def: (typeof ANIMALS)[AnimalId];
  private readonly ctx: RigCtx;
  private readonly parts: RigParts;
  private readonly me = new Bag();
  private readonly motion: Motion;
  private readonly rt;

  constructor(
    private readonly animal: AnimalId,
    private readonly instrument: InstrumentId,
  ) {
    const def = (this.def = ANIMALS[animal]);
    const art = (this.art = animalArt(animal));
    const rig = (this.rig = RIGS[instrument]);
    this.arms = armOf(rig);
    this.ctx = {
      bag: new Bag(),
      animal,
      ink: def.ink,
      fill: def.fill,
      light: tint(def.fill, 0.35),
      feet: art.feet ?? def.fill,
      seed: hash(animal + instrument),
      mouth: art.face.mouth,
      mem: {},
    };
    this.parts = rig.render(this.ctx);
    this.motion = new Motion({ follow: rig.follow, seated: !!rig.seated, ears: art.ears?.[0].kind ?? null, tail: art.tail?.kind ?? null, seed: hash(animal) });
    this.rt = {
      last: 0,
      blinkAt: 1.5 + (hash(animal) % 1000) / 400,
      lastCue: -Infinity,
      gaze: { x: 0, y: 0 },
      glow: 0,
      oh: 0,
      brow: 0,
      browUp: 0,
      purse: 0,
      hands: { L: { x: 100, y: 205 }, R: { x: 140, y: 205 } } as Record<"L" | "R", Pt>,
      shoulders: { L: { ...ANCHOR.shoulderL }, R: { ...ANCHOR.shoulderR } } as Record<"L" | "R", Pt>,
      /** Where each elbow was last frame (arm.ts); undefined before the first. */
      elbows: { L: undefined, R: undefined } as Record<"L" | "R", ArmState | undefined>,
    };
  }

  /** Less motion was asked for: the paws still play, and everything else holds nearly still. */
  setCalm(calm: boolean) {
    this.motion.calm = calm;
    this.ctx.mem.calm = calm ? 1 : 0;
  }

  /** Where the paws were last drawn. */
  hands(): Record<"L" | "R", Pt> {
    return { L: { ...this.rt.hands.L }, R: { ...this.rt.hands.R } };
  }

  /** Where the shoulders were last drawn: the body leans, dips and bows, so they move too. */
  shoulders(): Record<"L" | "R", Pt> {
    return { L: { ...this.rt.shoulders.L }, R: { ...this.rt.shoulders.R } };
  }

  /** The take just ended: a happy little hop, eyes squeezed shut. */
  cheer() {
    this.motion.cheer(this.rt.last || performance.now() / 1000);
  }

  /** Draw one frame. `clock` (seconds) replaces the wall clock; `reset` forgets the last frame's time first. */
  step(s: MemberFrameState, clock?: { t: number; reset?: boolean }) {
    const { ctx, rig, me, art, motion, instrument, arms } = this;
    const r = this.rt;
    const t = clock ? clock.t : performance.now() / 1000;
    if (clock?.reset) {
      r.last = 0;
      r.elbows = { L: undefined, R: undefined };
    }
    const dt = r.last ? clamp(t - r.last, 0, 0.1) : 0.016;
    r.last = t;
    const playing = s.playing;
    const energy = clamp(s.energy, 0, 1);

    // ── body & head (uses last frame's lean/dip from the rig) ──
    const pose = motion.pose(s, t, dt);
    me.tf("char", attr(pose.charM));
    me.tf("body", attr(pose.bodyM));
    me.tf("head", attr(pose.headM));
    me.tf("instFront", attr(pose.M));
    me.tf("instBack", attr(pose.M));
    // ears behind the head, the tail behind the body: they swing about where they're attached
    if (art.ears) {
      for (const i of [0, 1] as const) {
        const e = art.ears[i];
        const sign = i === 0 ? -1 : 1;
        const flap = 1 + pose.earFlap;
        me.tf("ear" + i, `rotate(${(sign * pose.ears[i]).toFixed(2)} ${e.pivot.x} ${e.pivot.y})${e.kind === "flap" ? ` translate(${e.pivot.x} ${e.pivot.y}) scale(${flap.toFixed(3)} 1) translate(${-e.pivot.x} ${-e.pivot.y})` : ""}`);
      }
    }
    if (art.tail) me.tf("tail", `rotate(${pose.tail.toFixed(2)} ${art.tail.pivot.x} ${art.tail.pivot.y})`);

    const f: Frame = {
      s,
      t,
      dt,
      M: pose.M,
      arms: { L: { hand: r.hands.L }, R: { hand: r.hands.R } },
      shoulders: pose.shoulders,
      reach: arms.reach,
      look: { mouthCovered: false, cheeks: 0, inhale: 0, bliss: false, lean: 0, dip: 0 },
    };
    rig.update(ctx, f);
    motion.settle(f.look, dt);

    // ── arms: a fixed length each, the elbow bending to put the paw where the rig wants it ──
    for (const side of ["L", "R"] as const) {
      const a = f.arms[side];
      const sh = pose.shoulders[side];
      r.shoulders[side] = sh;
      const arm = poseArm(sh, a.hand, armFor(arms, side === "L" ? -1 : 1, a.elbow), side === "L" ? -1 : 1, r.elbows[side], dt);
      r.elbows[side] = arm.state;
      r.hands[side] = arm.hand;
      const p = armPaths(sh, arm.elbow, arm.hand);
      me.set("armInk" + side, "d", p.inkWhole);
      me.set("armInkU" + side, "d", p.inkUpper);
      me.set("armFill" + side, "d", p.whole);
      me.set("armFillU" + side, "d", p.upper);
      me.set("armHatch" + side, "d", p.hatch);
      const spread = a.spread ?? 1;
      me.tf("paw" + side, `translate(${arm.hand.x.toFixed(1)} ${arm.hand.y.toFixed(1)}) rotate(${(a.pawRot ?? 0).toFixed(1)}) scale(${spread.toFixed(2)} 1)`);
      me.op("paw" + side, a.hidePaw ? 0 : 1);
    }

    // ── face ──
    const [e1, e2] = art.face.eyes;
    // a blink now and then, and one with every turn of the head or reaction
    if (motion.blinkCue > r.lastCue) {
      r.lastCue = motion.blinkCue;
      if (t - r.blinkAt > 0.4 || t < r.blinkAt) r.blinkAt = Math.min(r.blinkAt, t);
    }
    let blink = 1;
    if (t < r.blinkAt - 6) r.blinkAt = t + 1 + randAt(t) * 2; // the clock went back (a replay)
    if (t > r.blinkAt) {
      const p = (t - r.blinkAt) / 0.15;
      // the next blink, pseudo-random from the time so a replayed frame blinks the same
      if (p >= 1) r.blinkAt = t + 2.2 + randAt(t) * 3.2;
      // shut quickly, open a little slower
      else blink = p < 0.4 ? 1 - p / 0.4 : (p - 0.4) / 0.6;
    }
    const open = Math.max(0.08, blink) * (1 - pose.happy) * (1 - 0.3 * pose.soft);
    // the pupils go where the hands are working, or across the stage at the soloist. They jump
    // there and hold (a saccade), rather than drifting with every move of the paws.
    const hx = (r.hands.L.x + r.hands.R.x) / 2 - 120;
    const hy = (r.hands.L.y + r.hands.R.y) / 2 - 110;
    const gl = Math.hypot(hx, hy) || 1;
    const g = Math.abs(pose.eyeTurn);
    const want = { x: (hx / gl) * 1.4 * (1 - g) + pose.eyeTurn * 2.6, y: (hy / gl) * 1.4 * (1 - g) - g * 0.6 };
    if (Math.hypot(want.x - r.gaze.x, want.y - r.gaze.y) > 0.45 || g > 0.05) {
      r.gaze.x += (want.x - r.gaze.x) * approach(dt, 0.03);
      r.gaze.y += (want.y - r.gaze.y) * approach(dt, 0.03);
    }
    const gx = r.gaze.x;
    const gy = r.gaze.y;
    me.tf("eyeL", `translate(${(e1.x + gx).toFixed(2)} ${(e1.y + gy).toFixed(2)}) scale(1 ${open.toFixed(3)})`);
    me.tf("eyeR", `translate(${(e2.x + gx).toFixed(2)} ${(e2.y + gy).toFixed(2)}) scale(1 ${open.toFixed(3)})`);
    // the whites round a masked animal's pupils close with them
    if (art.face.sclera) for (const [k, e] of [["whiteL", e1], ["whiteR", e2]] as const) me.tf(k, `translate(${e.x} ${e.y}) scale(1 ${Math.max(0.001, open).toFixed(3)})`);
    me.op("shut", pose.happy);

    // ── expressions: an "o" on big accents, a focused brow on fast passages, brows up for a high note ──
    const newest = s.recent[0];
    const accent = playing && newest !== undefined && newest.age < 0.35 && newest.vel >= 0.86;
    const peak = playing && s.featured && energy >= 0.88 && s.active.length > 0;
    const wantOh = !f.look.mouthCovered && (accent || peak) && pose.grin < 0.1 ? 1 : 0;
    r.oh += (wantOh - r.oh) * approach(dt, wantOh ? 0.04 : 0.16);
    // (a chord is one stroke, however many notes are in it)
    let quick = 0;
    let since = -1;
    for (const o of s.recent) {
      if (o.age >= 0.7) continue;
      if (o.age - since > 0.02) quick++;
      since = o.age;
    }
    const focus = playing && quick >= 5 && motion.bliss < 0.5 ? 1 : 0;
    // a soloist reaching for the top of their range lifts their brows with it
    const top = INSTRUMENTS[instrument].solo?.[1] ?? INSTRUMENTS[instrument].sweet[1];
    const high = playing && s.featured && s.active.length > 0 && s.active[0].pitch >= top - 4 ? 1 : 0;
    const up = Math.max(wantOh, high);
    r.brow += (Math.max(focus, up) - r.brow) * approach(dt, 0.12);
    r.browUp += (up - r.browUp) * approach(dt, 0.06);
    me.op("brows", r.brow * 0.85 * (1 - motion.bliss) * (1 - pose.happy));
    const by = (-2.6 * r.browUp).toFixed(2);
    const ba = (7 * (1 - r.browUp)).toFixed(1);
    const er = art.face.eyeR;
    me.tf("browL", `translate(${(e1.x + gx * 0.4).toFixed(1)} ${(e1.y - er * 2.3).toFixed(1)}) translate(0 ${by}) rotate(${ba})`);
    me.tf("browR", `translate(${(e2.x + gx * 0.4).toFixed(1)} ${(e2.y - er * 2.3).toFixed(1)}) translate(0 ${by}) rotate(-${ba})`);
    // a grin for the cheer and the end of a bow (not round a mouthpiece)
    const grin = f.look.mouthCovered ? 0 : pose.grin;
    me.op("grin", grin);
    me.op("oh", r.oh * (f.look.mouthCovered ? 0 : 1) * (1 - grin));
    me.op("mouth", f.look.mouthCovered ? 0 : (1 - r.oh) * (1 - grin));
    // the mouth purses a little through a fast passage, and smiles wider over a long sung note
    r.purse += (focus - r.purse) * approach(dt, 0.15);
    const ms = art.face.mouth;
    const smile = motion.bliss * (1 - r.purse);
    me.tf("mouth", `translate(${ms.x} ${ms.y}) scale(${(1 - 0.22 * r.purse + 0.08 * smile).toFixed(3)} ${(1 - 0.12 * r.purse + 0.3 * smile).toFixed(3)}) translate(${-ms.x} ${-ms.y})`);
    // a horn player's cheeks fill as they blow, swelling out from the mouthpiece
    const ch = clamp(motion.cheeks, 0, 1);
    me.op("cheeks", clamp(ch * 1.6, 0, 1));
    const cs = (0.6 + 0.4 * ch).toFixed(3);
    for (const [k, side] of [["cheekL", -1], ["cheekR", 1]] as const) me.tf(k, `translate(${art.face.mouth.x + side * (12 + 4 * ch)} ${art.face.mouth.y - 2}) scale(${side < 0 ? cs : `-${cs}`} ${cs})`);

    // ── feet: a tap that lifts through the back of the beat and lands on it; steps along the instrument ──
    if (!rig.hideFeet) {
      me.tf("footL", `rotate(${pose.feet[0].toFixed(2)} ${ANCHOR.footL.x + 10} ${ANCHOR.footL.y + 4})`);
      me.tf("footR", `rotate(${(-pose.feet[1]).toFixed(2)} ${ANCHOR.footR.x - 10} ${ANCHOR.footR.y + 4})`);
    }

    // ── soloist sparkles ──
    // full while phrasing, a faint glimmer while the soloist breathes (eased, so choppy lines don't flicker)
    const wantGlow = (s.featured ? 1 : 0) * (isPhrasing(s) ? 1 : 0.25);
    r.glow += (wantGlow - r.glow) * approach(dt, 0.15);
    for (let i = 0; i < SPARKS.length; i++) {
      const tw = r.glow > 0.01 ? r.glow * (motion.calm ? 0.7 : 0.45 + 0.55 * Math.sin(t * 4.2 + i * 2.1)) : 0;
      me.op("spark" + i, Math.max(0, tw));
      me.tf("spark" + i, `translate(${SPARKS[i].x} ${SPARKS[i].y}) scale(${(0.7 + 0.4 * Math.max(0, tw)).toFixed(2)}) rotate(${(((motion.calm ? 0 : t * 40) + i * 60) % 360).toFixed(1)})`);
    }
  }

  /** What goes inside the <svg viewBox="0 0 240 270">. Half drawn until the first step. */
  render(): ReactNode {
    const { me, art, rig, parts } = this;
    const { ink, fill } = this.def;
    const feet = art.feet ?? fill;
    const sd = hash(this.animal + "sprite");
    const eyeR = art.face.eyeR;
    const shadow = rig.shadow ?? 62;
    return (
      <>
        {/* the shadow on the floor, as wide as what stands on it and in that floor's own colour (the
            stage sets it: grass, sand and lacquer don't shade alike) */}
        <ellipse cx={120} cy={247.5} rx={shadow + 4} ry={7.5} fill={SHADE} opacity={0.22} />
        <S d={ellipsePath(120, 248, shadow, 6.5)} ink={SHADE} hatch={SHADE} noStroke seed={sd} gap={2.8} angle={-20} hatchW={1.2} />
        <g ref={me.r("instBack")}>{parts.back}</g>
        <g ref={me.r("char")}>
          {art.back}
          {art.tail && !rig.hideTail && <g ref={me.r("tail")}>{art.tail.node}</g>}
          <g ref={me.r("body")}>
            {!rig.hideFeet && (
              <>
                <g ref={me.r("footL")}>
                  <S d={ellipsePath(ANCHOR.footL.x, ANCHOR.footL.y, 15, 8)} ink={ink} base={tint(feet, 0.25)} hatch={feet} seed={sd + 1} gap={3} />
                </g>
                <g ref={me.r("footR")}>
                  <S d={ellipsePath(ANCHOR.footR.x, ANCHOR.footR.y, 15, 8)} ink={ink} base={tint(feet, 0.25)} hatch={feet} seed={sd + 2} gap={3} />
                </g>
              </>
            )}
            {art.body}
          </g>
          <g ref={me.r("head")}>
            {art.ears?.map((e, i) => (
              <g key={i} ref={me.r("ear" + i)}>
                {e.node}
              </g>
            ))}
            {art.head}
            <Blush at={art.face.blush[0]} seed={sd + 3} />
            <Blush at={art.face.blush[1]} seed={sd + 4} />
            {/* eyes */}
            {([0, 1] as const).map((i) => (
              <g key={i}>
                {art.face.sclera && (
                  <g ref={me.r(i === 0 ? "whiteL" : "whiteR")} transform={`translate(${art.face.eyes[i].x} ${art.face.eyes[i].y})`}>
                    <Sclera r={art.face.sclera} />
                  </g>
                )}
                <g ref={me.r(i === 0 ? "eyeL" : "eyeR")} transform={`translate(${art.face.eyes[i].x} ${art.face.eyes[i].y})`}>
                  <Pupil r={eyeR} />
                </g>
              </g>
            ))}
            <g ref={me.r("shut")} style={{ opacity: 0 }}>
              {art.face.eyes.map((e, i) => (
                <path
                  key={i}
                  d={`M${e.x - eyeR * 1.2} ${e.y} Q${e.x} ${e.y + eyeR * 1.3} ${e.x + eyeR * 1.2} ${e.y}`}
                  stroke={art.face.lidInk ?? PENCIL}
                  strokeWidth={2.2}
                  fill={art.face.lidInk ? "none" : tint(fill, 0.25)}
                  strokeLinecap="round"
                />
              ))}
            </g>
            {/* puffed cheeks, under the nose: a swell of the face's own colour with one soft edge, on
                the outside (ringed all round, they read as buttons) */}
            <g ref={me.r("cheeks")} style={{ opacity: 0 }}>
              {(["L", "R"] as const).map((k) => (
                <g key={k} ref={me.r("cheek" + k)}>
                  <ellipse rx={11} ry={10} fill={art.face.cheek ?? tint(fill, 0.3)} />
                  <ellipse cx={-2.5} cy={1} rx={6.5} ry={5} fill={BLUSH} opacity={0.42} />
                  <path d="M3 -9.8 C-7 -11.4 -12.6 -4.6 -11.2 2 C-10 7.6 -5 10.6 1.5 9.8" stroke={mix(ink, fill, 0.15)} strokeWidth={1.5} fill="none" strokeLinecap="round" />
                  <path d="M-6.4 -5 q1.6 -2.4 4 -3" stroke="#fffdf4" strokeWidth={1.5} strokeOpacity={0.8} fill="none" strokeLinecap="round" />
                </g>
              ))}
            </g>
            {rig.follow === "head" && rig.mouthpiece ? (art.windFront ?? art.front) : art.front}
            {art.face.mouthStyle !== "none" && (
              <g ref={me.r("mouth")}>
                <Mouth face={art.face} seed={sd + 5} />
              </g>
            )}
            {/* a beak or a trunk has no mouth under it to open or grin with */}
            {art.face.mouthStyle !== "none" && (
              <>
                <g ref={me.r("grin")} style={{ opacity: 0 }}>
                  <path
                    d={`M${art.face.mouth.x - 8} ${art.face.mouth.y - 1} Q${art.face.mouth.x} ${art.face.mouth.y + 1} ${art.face.mouth.x + 8} ${art.face.mouth.y - 1} Q${art.face.mouth.x + 7} ${art.face.mouth.y + 9} ${art.face.mouth.x} ${art.face.mouth.y + 10} Q${art.face.mouth.x - 7} ${art.face.mouth.y + 9} ${art.face.mouth.x - 8} ${art.face.mouth.y - 1} Z`}
                    fill="#5a2b2b"
                    stroke={PENCIL}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                  />
                  <path d={`M${art.face.mouth.x - 4} ${art.face.mouth.y + 7.5} Q${art.face.mouth.x} ${art.face.mouth.y + 4} ${art.face.mouth.x + 4} ${art.face.mouth.y + 7.5}`} fill="#e9858f" />
                </g>
                <g ref={me.r("oh")} style={{ opacity: 0 }}>
                  <ellipse cx={art.face.mouth.x} cy={art.face.mouth.y + 2} rx={3.6} ry={4.4} fill="#5a2b2b" stroke={PENCIL} strokeWidth={1.4} />
                  <ellipse cx={art.face.mouth.x} cy={art.face.mouth.y + 4} rx={2} ry={1.4} fill="#e9858f" />
                </g>
              </>
            )}
            <g ref={me.r("brows")} style={{ opacity: 0 }}>
              {(["L", "R"] as const).map((k) => (
                <g key={k} ref={me.r("brow" + k)}>
                  <path d={`M${-eyeR * 0.9} 0 Q0 ${-eyeR * 0.45} ${eyeR * 0.9} 0`} stroke={PENCIL} strokeWidth={1.7} fill="none" strokeLinecap="round" />
                </g>
              ))}
            </g>
          </g>
        </g>
        <g ref={me.r("instFront")}>{parts.front}</g>
        {/* arms over the instrument: an upper arm and a forearm, crayon-outlined, lightly hatched */}
        {(["L", "R"] as const).map((k) => (
          <g key={k} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path ref={me.r("armInk" + k)} stroke={ink} strokeWidth={2 * ARM_W.fore + 4.4} />
            <path ref={me.r("armInkU" + k)} stroke={ink} strokeWidth={2 * ARM_W.upper + 4.4} />
            <path ref={me.r("armFill" + k)} stroke={mix(fill, "#f6f0e1", 0.18)} strokeWidth={2 * ARM_W.fore} />
            <path ref={me.r("armFillU" + k)} stroke={mix(fill, "#f6f0e1", 0.18)} strokeWidth={2 * ARM_W.upper} />
            <path ref={me.r("armHatch" + k)} stroke={fill} strokeWidth={1.3} strokeOpacity={0.75} />
          </g>
        ))}
        {parts.held}
        {(["L", "R"] as const).map((k, i) => (
          <g key={k} ref={me.r("paw" + k)} transform={`translate(${i ? 140 : 100} 205)`}>
            {art.paw ? (
              <>
                <S d={ellipsePath(0, 0, 7.6, 7)} ink={ink} base={art.paw} hatch={mix(art.paw, "#000000", 0.3)} seed={sd + 6 + i} gap={2.4} w={1.7} rough={0.55} />
                <path d="M0 -6 v5" stroke={mix(art.paw, "#f6f0e1", 0.5)} strokeWidth={1.1} strokeLinecap="round" />
              </>
            ) : (
              <>
                <S d={ellipsePath(0, 0, 8, 7.2)} ink={ink} base={tint(fill, 0.25)} hatch={fill} seed={sd + 6 + i} gap={2.6} w={1.7} rough={0.55} />
                <path d="M-3 -4 v3 M0 -5 v3 M3 -4 v3" stroke={ink} strokeWidth={1} strokeLinecap="round" opacity={0.7} />
              </>
            )}
          </g>
        ))}
        {SPARKS.map((_, i) => (
          <g key={i} ref={me.r("spark" + i)} style={{ opacity: 0 }}>
            <path d="M0 -7 L1.8 -1.8 L7 0 L1.8 1.8 L0 7 L-1.8 1.8 L-7 0 L-1.8 -1.8 Z" fill="#f5c84c" stroke="#c98a1c" strokeWidth={1} />
          </g>
        ))}
      </>
    );
  }
}
