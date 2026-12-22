import { approach, clamp } from "../affine";
import { ANCHOR } from "../animals";
import { type Frame, type RigCtx, damp, glide, hit, nextWhere } from "./types";

/** One hand at a keyboard: the notes it takes, where it rests, and the top of the keys it plays. */
export interface KeyHand {
  key: "L" | "R";
  lo: number;
  hi: number;
  home: number;
  /** Top edge of the keys under this hand (an organ's two manuals sit at two heights). */
  top: number;
}

/**
 * Both hands at a keyboard (piano, organ, string machine). Each hand goes to the centre of its
 * sounding notes, or to its next note just before it arrives; it strokes down into the keys,
 * holds while the note sounds, and rebounds after. The body leans toward the busier hand, slides
 * along the bench for far-off notes, and sinks into big chords.
 */
export function playKeys(c: RigCtx, f: Frame, keyX: (pitch: number) => number, hands: KeyHand[]): { big: number; fresh: number } {
  const { s } = f;
  const m = c.mem;
  let leanSum = 0;
  let leanW = 0;
  /** Where each paw is headed: the bench slides so that it's within reach. */
  const dest: Record<string, { x: number; y: number }> = {};
  // a note just over the split that was struck with a chord below it, within reach of it, is the
  // left hand's: a left-hand voicing that reaches middle C doesn't hold the right hand down there
  const split = hands.find((h) => h.key === "R")?.lo ?? Infinity;
  const handPitch = (n: { pitch: number; age: number }) => {
    // (as it was struck: a chord's low notes letting go first don't hand its top to the other paw)
    const low = [...s.active, ...s.recent].reduce((lo, m) => (Math.abs(m.age - n.age) < 0.02 ? Math.min(lo, m.pitch) : lo), n.pitch);
    // and the top of a low chord too wide for the left hand (a final chord's bass note and its
    // voicing a twelfth above) is the right hand's
    if (n.pitch < split) return n.pitch - low > 16 ? split : n.pitch;
    if (n.pitch > split + 2) return n.pitch;
    // only within a tenth of the chord's bottom (a jazz left hand's stretch); wider than that,
    // one paw can't span it
    return low < split - 4 && n.pitch - low <= 16 ? low : n.pitch;
  };
  for (const h of hands) {
    const inHand = (p: number) => p >= h.lo && p <= h.hi;
    // a note about to let go doesn't hold the paw: in a legato line the paw has already moved on
    // to the next key, and pulling it back to the old one for its last frame made it shake
    const all = s.active.filter((n) => inHand(handPitch(n)));
    const act = all.filter((n) => (1 - n.progress) * n.durSec > 0.07 || n.age < 0.06);
    const last = s.recent.find((o) => inHand(o.pitch));
    // this hand's own next note (or chord), not just the part's next onset
    const nx = nextWhere(s, inHand);
    let target: number | null = null;
    let spread = 1;
    // the paw's last stroke letting go (or gone) frees it: what still rings from it or from before
    // (the bottom of Chopin's 6ths, a chord under a melody note) doesn't call the paw back for the
    // frames before the next note; it darted toward the leftover and back
    const stroke = last ? s.recent.filter((o) => inHand(handPitch(o)) && Math.abs(o.age - last.age) < 0.03) : [];
    const freed = act.length > 0 && stroke.some((o) => !act.some((a) => a.pitch === o.pitch && Math.abs(a.age - o.age) < 0.03));
    if (nx && nx.inSec < 0.22 && (act.length === 0 || freed || nx.inSec < 0.08)) {
      let lo = keyX(nx.pitch);
      let hi = lo;
      for (const u of s.upcoming ?? []) {
        if (u.inSec - nx.inSec > 0.03) break;
        if (!inHand(u.pitch)) continue;
        lo = Math.min(lo, keyX(u.pitch));
        hi = Math.max(hi, keyX(u.pitch));
      }
      target = (lo + hi) / 2;
      spread = clamp((hi - lo) / 16, 1, 2.4);
    } else if (act.length) {
      // the paw sits over the newest notes it struck; older ones still ringing stay down on the
      // keyboard but don't pull it back (that made it bounce between the old key and the new)
      const newest = Math.min(...act.map((n) => n.age));
      let lo = Infinity;
      let hi = -Infinity;
      for (const n of act.filter((a) => a.age - newest < 0.03)) {
        const x = keyX(n.pitch);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      target = (lo + hi) / 2;
      spread = clamp((hi - lo) / 16, 1, 2.4);
    }
    const kx = "hx" + h.key;
    const ks = "hs" + h.key;
    if (m[kx] === undefined) m[kx] = h.home;
    if (m[ks] === undefined) m[ks] = 1;
    // to a note: quick but eased in and out; with nothing to play, a slow drift toward home
    // (toward home itself, and without the speed it was still braking with: a paw that stopped
    // playing mid-glide kept sliding, off the end of the keyboard and out of the picture)
    if (target === null) {
      if ((m[kx + "V"] ?? 0) * (h.home - m[kx]) < 0) m[kx + "V"] = 0;
      damp(m, kx, h.home, f.dt, 1.2);
    }
    else glide(m, kx, target, f.dt, 26000, 1500);
    // the paw opens for a wide chord as it lands (any slower and the outer keys go down unplayed)
    m[ks] += (spread - m[ks]) * approach(f.dt, spread > m[ks] ? 0.015 : 0.05);
    const lastAge = last ? last.age : Infinity;
    const nextIn = nx ? nx.inSec : Infinity;
    // A stroke from the wrist: the paw comes down into the keys and lands on the note, stays
    // down while it's held, and rebounds after. Legato (still holding when the next comes) is
    // a smaller lift: a change of fingers, not of hand.
    const holding = all.length > 0;
    const WIN = 0.12;
    let up = holding ? 0 : Math.min(1, lastAge / 0.08);
    if (nextIn < WIN) up = holding ? 0.5 * Math.sin(Math.PI * (1 - nextIn / WIN)) : Math.min(up, nextIn / WIN);
    const depth = 2 + 3 * (last?.vel ?? 0.5);
    const resting = all.length === 0 && lastAge > 0.6 && nextIn > 0.6;
    // traveling far, the hand lifts in an arc over the keys
    const arc = Math.min(8, Math.abs(m[kx + "V"] ?? 0) * 0.01);
    const y = damp(m, "hy" + h.key, h.top + 4 + depth * (1 - up) - 6 * up - arc - (resting ? 3 : 0), f.dt, 0.012);
    // the wrist rolls a little into each stroke
    const roll = (h.key === "L" ? 12 : -12) + (h.key === "L" ? 1 : -1) * 6 * (1 - up) * (holding ? 0.5 : 1);
    dest[h.key] = { x: target ?? h.home, y: h.top + 4 };
    // the arm doesn't stretch: until the body has slid over, the paw stops at the end of it
    const sh = f.shoulders[h.key];
    const most = f.reach * 0.99;
    const rx = Math.sqrt(Math.max(0, most * most - (y - sh.y) ** 2));
    const x = clamp(m[kx], sh.x - rx, sh.x + rx);
    f.arms[h.key] = { hand: { x, y }, spread: m[ks], pawRot: roll };
    const w = act.length + hit(lastAge, 0.2);
    leanSum += (m[kx] - 120) * w;
    leanW += w;
  }

  // Big chords: lean toward them and sink into the keys.
  const fresh = s.recent.filter((o) => o.age < 0.03).length;
  const big = s.recent.length ? hit(s.recent[0].age, 0.14) * clamp(fresh / 3, 0, 1.6) : 0;
  f.look.lean = leanW > 0 ? clamp((leanSum / leanW) * 0.06 * (1 + big * 0.6), -6.5, 6.5) : 0;
  // both hands far up or down the keyboard: slide along the bench toward them
  const mid = (m.hxL + m.hxR) / 2 - 120;
  let shift = clamp((mid - Math.sign(mid) * 20) * 0.5, -12, 12) * (Math.abs(mid) > 20 ? 1 : 0);
  // and as far as it takes for each paw to reach the keys it's going to (with a little to spare,
  // as the lean and the bounce move the shoulders too); two keys too far apart for one body to
  // span, it sits between them
  let lo = -Infinity;
  let hi = Infinity;
  for (const h of hands) {
    const sh = h.key === "L" ? ANCHOR.shoulderL : ANCHOR.shoulderR;
    const to = dest[h.key];
    const rx = Math.sqrt(Math.max(0, (f.reach * 0.92) ** 2 - (to.y - sh.y) ** 2));
    lo = Math.max(lo, to.x - sh.x - rx);
    hi = Math.min(hi, to.x - sh.x + rx);
  }
  shift = lo <= hi ? clamp(shift, lo, hi) : (lo + hi) / 2;
  f.look.shift = clamp(shift, -30, 30);
  f.look.dip = clamp(big * 3.2, 0, 4.5);
  f.look.bliss = s.active.some((n) => n.durSec > 1.2 && n.progress > 0.15);
  return { big, fresh };
}
