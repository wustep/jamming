// Light and air for the stages: soft washes on the wall and the floor, beams, haze in the distance
// and the tooth of the paper. Pencil can't glow, so these are the one part of a stage that's painted
// rather than drawn: plain gradients, under or over the pencil work.
//
// The page paints washes as CSS (cheap, one layer), a link card as SVG (it's drawn on a server that
// has no CSS); `washCss` and `WashSvg` are the same picture both ways.

import { hash, tint, S } from "../sketch";

/** A soft pool of light (or shade), in px on the stage: `op` at its middle, nothing at its edge. */
export interface Light {
  x: number;
  y: number;
  rx: number;
  ry: number;
  c: string;
  op: number;
}

const f = (n: number) => Math.round(n * 10) / 10;

/** A gradient's id, from what it looks like: two alike are one and the same. */
const gid = (...parts: (string | number)[]) => `g${hash(parts.join("|"))}`;

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.round(a * 1000) / 1000})`;
}

/** How a pool falls off: quickly at first, then a long soft tail. */
const FALL: [at: number, k: number][] = [
  [0, 1],
  [0.35, 0.62],
  [0.7, 0.18],
  [1, 0],
];

export interface Wash {
  /** The wall or sky (top, bottom), and the floor (at the wall, nearest you). */
  sky: [string, string];
  floor: [string, string];
  /** Laid over those, the first at the bottom. */
  lights: Light[];
}

/** A stage's washes as a CSS background. */
export function washCss({ sky, floor, lights }: Wash, ground: number, h: number): string {
  const pools = [...lights].reverse().map((l) => `radial-gradient(${f(l.rx)}px ${f(l.ry)}px at ${f(l.x)}px ${f(l.y)}px, ${FALL.map(([at, k]) => `${rgba(l.c, l.op * k)} ${at * 100}%`).join(", ")})`);
  return [...pools, `linear-gradient(${sky[0]}, ${sky[1]} ${ground}px, ${floor[0]} ${ground}px, ${floor[1]} ${h}px)`].join(", ");
}

/** The same as SVG, `w` × `h`. */
export function WashSvg({ sky, floor, lights, w, h, ground }: Wash & { w: number; h: number; ground: number }) {
  const lin = (id: string, [a, b]: [string, string]) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={a} />
      <stop offset="1" stopColor={b} />
    </linearGradient>
  );
  return (
    <>
      <defs>
        {lin("wash-sky", sky)}
        {lin("wash-floor", floor)}
        {lights.map((l, i) => (
          <radialGradient key={i} id={`wash-${i}`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={1} gradientTransform={`translate(${f(l.x)} ${f(l.y)}) scale(${f(l.rx)} ${f(l.ry)})`}>
            {FALL.map(([at, k]) => (
              <stop key={at} offset={at} stopColor={l.c} stopOpacity={l.op * k} />
            ))}
          </radialGradient>
        ))}
      </defs>
      <rect width={w} height={ground} fill="url(#wash-sky)" />
      <rect y={ground} width={w} height={h - ground} fill="url(#wash-floor)" />
      {lights.map((_, i) => (
        <rect key={i} width={w} height={h} fill={`url(#wash-${i})`} />
      ))}
    </>
  );
}

/** A soft round glow, radius `r`, on (0, 0): light falling off, with a little of it hatched in. */
export function Glow({ r, seed, c = "#e5b04a", hatch = true }: { r: number; seed: string; c?: string; hatch?: boolean }) {
  const id = gid("glow", c);
  const R = f(r * 1.3);
  return (
    <>
      <defs>
        <radialGradient id={id}>
          {FALL.map(([at, k]) => (
            <stop key={at} offset={at} stopColor={tint(c, 0.12)} stopOpacity={0.8 * k} />
          ))}
        </radialGradient>
      </defs>
      <circle r={R} fill={`url(#${id})`} />
      {hatch && (
        <g opacity={0.5}>
          <S d={`M${f(-r * 0.74)},0 a${f(r * 0.74)},${f(r * 0.74)} 0 1,0 ${f(r * 1.48)},0 a${f(r * 0.74)},${f(r * 0.74)} 0 1,0 ${f(-r * 1.48)},0 Z`} ink="none" hatch={tint(c, 0.2)} gap={8} hatchW={1.1} noStroke seed={hash(`glow${seed}`)} />
        </g>
      )}
    </>
  );
}

/**
 * Light falling down (or leaning) from one edge to another: `top` and `bottom` are its left and
 * right x at y0 and y1. It fades as it goes, and a wide loose hatch gives it the grain of pencil.
 */
export function Beam({ y0, y1, top, bottom, c, seed, from = 0.75, to = 0.06, hatch = 0.4 }: { y0: number; y1: number; top: [number, number]; bottom: [number, number]; c: string; seed: string; from?: number; to?: number; hatch?: number }) {
  const id = gid("beam", c, from, to);
  const d = `M${f(top[0])},${f(y0)} H${f(top[1])} L${f(bottom[1])},${f(y1)} H${f(bottom[0])} Z`;
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity={from} />
          <stop offset="0.55" stopColor={c} stopOpacity={to + (from - to) * 0.38} />
          <stop offset="1" stopColor={c} stopOpacity={to} />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${id})`} />
      {hatch > 0 && (
        <g opacity={hatch}>
          <S d={d} ink="none" hatch={c} gap={13} hatchW={1.3} angle={86} noStroke seed={hash(`beam${seed}`)} />
        </g>
      )}
    </>
  );
}

/** Light coming up from (0, 0) in wedges, `r` long, strongest at the bottom of the sky and gone before they end. */
export function Rays({ r, c, op = 0.6 }: { r: number; c: string; op?: number }) {
  const id = gid("rays", c, op, f(r));
  const d = Array.from({ length: 9 }, (_, i) => {
    // no two the same width
    const [a, b] = [i * 20 + 4 + (i % 3) * 2, i * 20 + 13 + ((i * 2) % 3) * 2.5].map((deg) => (deg * Math.PI) / 180);
    return `M0,0 L${f(-Math.cos(a) * r)},${f(-Math.sin(a) * r)} L${f(-Math.cos(b) * r)},${f(-Math.sin(b) * r)} Z`;
  }).join(" ");
  return (
    <>
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={f(r)}>
          <stop offset="0.08" stopColor={c} stopOpacity={op} />
          <stop offset="0.4" stopColor={c} stopOpacity={op * 0.45} />
          <stop offset="0.72" stopColor={c} stopOpacity={0} />
        </radialGradient>
      </defs>
      <path d={d} fill={`url(#${id})`} />
    </>
  );
}

/** Air: a band of colour from `y0` to `y1` that comes on (or goes off) down the page, to let what's behind it recede. */
export function Haze({ w, y0, y1, c, from = 0, to = 0.6 }: { w: number; y0: number; y1: number; c: string; from?: number; to?: number }) {
  const id = gid("haze", c, from, to);
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity={from} />
          <stop offset="1" stopColor={c} stopOpacity={to} />
        </linearGradient>
      </defs>
      <rect x={-8} y={f(y0)} width={f(w + 16)} height={f(y1 - y0)} fill={`url(#${id})`} />
    </>
  );
}

/** A soft flat ellipse on (0, 0): mist lying on water, a shadow on the sand, light on a floor. */
export function Pool({ rx, ry, c, op = 0.6 }: { rx: number; ry: number; c: string; op?: number }) {
  const id = gid("pool", c, op);
  return (
    <>
      <defs>
        <radialGradient id={id}>
          {FALL.map(([at, k]) => (
            <stop key={at} offset={at} stopColor={c} stopOpacity={op * k} />
          ))}
        </radialGradient>
      </defs>
      <ellipse rx={f(rx)} ry={f(ry)} fill={`url(#${id})`} />
    </>
  );
}

// ─── Paper ───────────────────────────────────────────────────────────────────

/** Where the crayon skipped over the paper's tooth: specks of bare paper, from fractal noise. */
const TOOTH = { freq: 0.62, octaves: 3, seed: 8, matrix: "0 0 0 0 1  0 0 0 0 0.985  0 0 0 0 0.94  0 0 0 -3 1.72" };

/** `w` × `h` of it, as SVG markup. */
export const toothSvg = (w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><filter id="t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${TOOTH.freq}" numOctaves="${TOOTH.octaves}" seed="${TOOTH.seed}" stitchTiles="stitch"/><feColorMatrix type="matrix" values="${TOOTH.matrix}"/></filter><rect width="${w}" height="${h}" filter="url(#t)"/></svg>`;

/** A tile of it, as a CSS background for the page: one small picture, repeated. */
export const PAPER_TOOTH = `url("data:image/svg+xml,${encodeURIComponent(toothSvg(240, 240))}")`;
