// What the band's nine stages are built from: bricks and drapes, palms and lamps, clouds and
// pylons. Each is drawn once in its own little coordinates (rough.js, memoized in sketch.tsx) and
// placed by index.tsx, so a stage can be laid out again at any size without drawing it again.
//
// Everything here stands behind the players, so it's drawn the way a pencil draws distance: no
// dark ink, wide hatching, and colours let down toward the paper.

import type { ReactNode } from "react";
import { L, PAPER, PENCIL, S, ellipsePath, hash, mix, rectPath, tint } from "../sketch";

/** The scenery's pencils. */
export const C = {
  brick: "#c4836a",
  wood: "#bd9468",
  red: "#cf6257",
  yellow: "#e5b04a",
  blue: "#6a86c4",
  green: "#7ba765",
  purple: "#8c7fc4",
  pink: "#e39aa8",
  sea: "#79aabf",
  sand: "#e3c994",
  leaf: "#76a35c",
  stone: "#bdb09a",
  dusk: "#8f95c9",
  grey: "#a2a4b1",
  cloud: "#cbd3dc",
  gold: "#d8a441",
  plum: "#a87fb8",
  pine: "#6f9184",
  iron: "#7b7886",
} as const;

/** A colour seen through `k` of the air between (0 near … 1 lost in it): what's far is paler, and bluer. */
export const far = (c: string, air: string, k: number) => mix(c, air, k);

export interface At {
  x?: number;
  y?: number;
  /** Scale, or [across, down]. */
  s?: number | [number, number];
  rot?: number;
  op?: number;
  children: ReactNode;
}

/** Put a drawing somewhere: its own origin lands on (x, y). */
export function At({ x = 0, y = 0, s = 1, rot = 0, op, children }: At) {
  const [sx, sy] = Array.isArray(s) ? s : [s, s];
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return (
    <g transform={`translate(${r(x)} ${r(y)})${rot ? ` rotate(${r(rot)})` : ""}${sx !== 1 || sy !== 1 ? ` scale(${r(sx)} ${r(sy)})` : ""}`} opacity={op}>
      {children}
    </g>
  );
}

interface Drawn {
  d: string;
  /** Its colour; the line is the same pencil pressed harder. */
  c: string;
  seed: string;
  gap?: number;
  angle?: number;
  w?: number;
  /** How far its paper is coloured in (0 bare … 1 solid). Bare lets what's behind show through. */
  fill?: number;
  /** Outline only, or colour only. */
  line?: false;
  hatch?: false;
  rough?: number;
}

/** A shape in one pencil: a pale wash, a wide hatch and a soft line. */
export function D({ d, c, seed, gap = 6, angle, w = 1.5, fill = 0.22, line, hatch, rough }: Drawn) {
  return <S d={d} ink={mix(c, PENCIL, 0.25)} base={fill ? tint(c, 1 - fill) : undefined} hatch={hatch === false ? undefined : tint(c, 0.25)} gap={gap} hatchW={1.1} angle={angle} w={w} noStroke={line === false} rough={rough} seed={hash(seed)} />;
}

/** A line in one pencil. */
export function Line({ d, c, seed, w = 1.4, op }: { d: string; c: string; seed: string; w?: number; op?: number }) {
  return <L d={d} ink={mix(c, PENCIL, 0.25)} w={w} seed={hash(seed)} op={op} />;
}

/** Light on water, or foam: a clean stroke, since pencil would only grey it. */
export function Shine({ d, c = "#fffef8", w = 2 }: { d: string; c?: string; w?: number }) {
  return <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}

const f = (n: number) => Math.round(n * 10) / 10;

/** The same little wobble every time: 0..1. */
export function rand(seed: string, i = 0): number {
  const x = Math.sin(hash(seed) * 0.0001 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 4) * i - Math.PI / 2;
    const k = i % 2 ? r * 0.32 : r;
    return `${i ? "L" : "M"}${f(cx + Math.cos(a) * k)},${f(cy + Math.sin(a) * k)}`;
  }).join(" ") + " Z";

/** Four-pointed twinkles, all in one stroke. */
export const twinkles = (points: [number, number, number][]) => points.map(([x, y, r]) => star(x, y, r)).join(" ");

/** A ragged patch of brickwork, `cols` across, on (0, 0) at its middle. */
export function Bricks({ seed, cols, rows, c = C.brick }: { seed: string; cols: number; rows: number; c?: string }) {
  const w = 30;
  const h = 13;
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    // the patch frays: its top and bottom courses are shorter than the middle ones
    const away = Math.abs(r - (rows - 1) / 2) / (rows / 2);
    const n = Math.max(1, Math.round(cols * (1 - away * 0.55 + (rand(seed, r) - 0.5) * 0.3)));
    const shift = (r % 2) * (w / 2) + (rand(seed, r + 40) - 0.5) * w * 0.6;
    for (let i = 0; i < n; i++) out.push(rectPath(f((i - n / 2) * (w + 4) + shift), f((r - rows / 2) * (h + 4)), w, h));
  }
  return <D d={out.join(" ")} c={mix(c, PAPER, 0.1)} seed={`brick${seed}`} gap={5} fill={0.5} w={1} />;
}

/** A theatre drape hanging from (0, 0), 90 across and 360 long, tied back toward x = 0. */
export function Drape({ c, seed }: { c: string; seed: string }) {
  const d = "M0,-6 H92 C88,70 74,130 44,196 C40,206 40,214 46,226 C60,262 66,310 70,360 H0 Z";
  return (
    <>
      <D d={d} c={c} seed={`drape${seed}`} gap={5} angle={84} fill={0.68} w={1.8} />
      <Line d="M22,0 C22,80 18,140 12,196 M46,0 C46,76 38,140 24,198 M70,0 C68,70 56,134 34,196 M14,218 C20,262 22,310 22,358 M30,218 C40,262 44,310 46,358" c={c} seed={`folds${seed}`} w={1.2} op={0.7} />
      <D d="M0,196 C16,206 32,206 46,197 L48,214 C32,224 16,224 0,214 Z" c={C.yellow} seed={`tie${seed}`} gap={3.5} fill={0.6} w={1.4} />
    </>
  );
}

/** A pendant lamp: its cord drops `drop` from (0, 0) to an enamel shade. */
export function Pendant({ drop, seed, c = C.green }: { drop: number; seed: string; c?: string }) {
  return (
    <>
      <Line d={`M0,-10 L0,${f(drop)}`} c="#6d6a78" seed={`cord${seed}`} w={1.4} />
      <At y={drop}>
        <D d="M-7,0 H7 L9,8 C24,11 32,20 34,30 H-34 C-32,20 -24,11 -9,8 Z" c={c} seed={`shade${seed}`} gap={4} fill={0.5} w={1.7} />
        <D d={ellipsePath(0, 32, 9, 6)} c={C.yellow} seed={`bulb${seed}`} gap={3} fill={0.7} w={1.1} />
      </At>
    </>
  );
}

/** An eighth note bent from neon tube, standing on (0, 0). */
export function NeonNote() {
  const tube = "M10,0 a11,8 -18 1,1 -20,4 a11,8 -18 1,1 20,-4 Z M10,0 V-60 C16,-44 36,-42 33,-18";
  return (
    <>
      {/* the glow, the glass and the hot line down its middle: clean strokes, since it's glass tube, not pencil */}
      {([["#f0808a", 17, 0.28], ["#f0808a", 10, 0.42], ["#d63f45", 4.6, 1], ["#ffe3dc", 1.5, 1]] as const).map(([c, w, op]) => (
        <path key={w} d={tube} fill="none" stroke={c} strokeWidth={w} strokeOpacity={op} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

/** A coconut palm's trunk, leaning from (0, 0) up to its crown at (34, -210). */
export function PalmTrunk({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-9,0 C-2,-70 8,-140 30,-210 L40,-207 C22,-140 14,-70 11,0 Z" c={C.wood} seed={`trunk${seed}`} gap={5} angle={-8} fill={0.34} />
      <Line d="M-6,-30 L11,-34 M-3,-62 L13,-66 M1,-94 L16,-98 M7,-126 L21,-130 M14,-158 L28,-162" c={C.wood} seed={`rings${seed}`} w={1.1} />
    </>
  );
}

/** A palm's fronds, spreading from the crown at (0, 0). */
export function PalmCrown({ seed }: { seed: string }) {
  const frond = (dx: number, dy: number, lift: number) => {
    const mx = dx * 0.52;
    const my = dy * 0.4 - lift;
    return `M0,0 Q${f(mx)},${f(my - 9)} ${dx},${dy} Q${f(mx * 0.96)},${f(my + 12)} 0,0 Z`;
  };
  const d = [frond(-104, 30, 44), frond(-84, 66, 26), frond(-62, -44, 34), frond(-22, -70, 20), frond(34, -64, 24), frond(70, -34, 36), frond(104, 26, 44), frond(74, 66, 22)].join(" ");
  return (
    <>
      <D d={d} c={C.leaf} seed={`fronds${seed}`} gap={4.4} angle={30} fill={0.4} w={1.4} />
      <D d={`${ellipsePath(-5, 9, 7, 7)} ${ellipsePath(8, 10, 7, 7)}`} c={C.wood} seed={`nuts${seed}`} gap={3} fill={0.6} w={1.2} />
    </>
  );
}

/** The two brothers and the sugarloaf: Rio's hills, `w` across, standing on y = 0. */
export function Hills({ d, c, seed, gap = 8, angle }: { d: string; c: string; seed: string; gap?: number; angle?: number }) {
  return <D d={d} c={c} seed={`hill${seed}`} gap={gap} angle={angle} fill={0.3} w={1.5} />;
}

/** Copacabana's paving: dark waves rolling through pale stone, `w` across and `deep`, its top edge at y = 0. */
export function Promenade({ w, deep, seed }: { w: number; deep: number; seed: string }) {
  const step = 64;
  const n = Math.ceil(w / step) + 1;
  const amp = deep * 0.3;
  const band = deep * 0.34;
  // one long ribbon: along the top of the wave, and back along the bottom of it
  let top = `M0,${f(deep * 0.34)}`;
  let back = "";
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1;
    top += ` q${step / 2},${f(s * amp * 2)} ${step},0`;
    back = ` q${-step / 2},${f(s * amp * 2)} ${-step},0${back}`;
  }
  return (
    <>
      <D d={rectPath(0, 0, w, deep)} c={C.stone} seed={`kerb${seed}`} gap={9} fill={0.16} w={1.3} hatch={false} />
      <D d={`${top} l0,${f(band)}${back} Z`} c="#8b8792" seed={`waves${seed}`} gap={3.4} fill={0.5} w={1.3} rough={0.6} />
    </>
  );
}

/** Little wave crests, all in one stroke. */
export const crests = (points: [number, number, number][]) => points.map(([x, y, r]) => `M${f(x - r)},${f(y)} q${f(r / 2)},${f(-r * 0.42)} ${f(r)},0 q${f(r / 2)},${f(-r * 0.42)} ${f(r)},0`).join(" ");

/** A mirror ball, radius 44, hanging on a cord from `up` above its middle at (0, 0). */
export function MirrorBall({ up, seed }: { up: number; seed: string }) {
  const R = 44;
  // lines of latitude and longitude, as a ball shows them
  const lat = [-0.66, -0.33, 0, 0.33, 0.66].map((k) => {
    const y = k * R;
    const x = Math.sqrt(R * R - y * y);
    return `M${f(-x)},${f(y)} Q0,${f(y + 7)} ${f(x)},${f(y)}`;
  });
  const lon = [-0.75, -0.42, 0, 0.42, 0.75].map((k) => `M0,${-R} Q${f(k * R * 1.95)},0 0,${R}`);
  return (
    <>
      <Line d={`M0,${f(-up)} V${-R - 5}`} c="#6d6a78" seed={`ballcord${seed}`} />
      <D d={rectPath(-7, -R - 8, 14, 9)} c={C.grey} seed={`cap${seed}`} gap={3} fill={0.5} w={1.3} />
      <D d={ellipsePath(0, 0, R, R)} c={C.blue} seed={`ball${seed}`} gap={5} fill={0.24} w={1.9} />
      <Line d={[...lat, ...lon].join(" ")} c={C.blue} seed={`tiles${seed}`} w={1} op={0.75} />
      {/* a few facets catching the light */}
      <D d="M-27,-22 l13,-4 l2,12 l-14,3 Z M4,-10 l14,0 l0,13 l-14,0 Z M-13,12 l13,1 l-1,13 l-13,-3 Z M17,12 l12,-3 l-3,12 l-10,3 Z" c={C.yellow} seed={`facets${seed}`} gap={3} fill={0.7} w={0.9} />
    </>
  );
}

/** A speaker stack, 78 across and 176 tall, standing on (0, 0). */
export function Speakers({ seed }: { seed: string }) {
  return (
    <>
      <D d={`${rectPath(-39, -92, 78, 92, 4)} ${rectPath(-35, -176, 70, 80, 4)}`} c="#847d90" seed={`cab${seed}`} gap={5.4} fill={0.66} w={1.7} />
      <D d={`${ellipsePath(0, -40, 29, 29)} ${ellipsePath(0, -130, 23, 23)}`} c={C.grey} seed={`cone${seed}`} gap={4} fill={0.16} w={1.6} angle={20} />
      <D d={`${ellipsePath(0, -40, 10, 10)} ${ellipsePath(0, -130, 8, 8)} ${ellipsePath(-24, -80, 5, 5)} ${ellipsePath(24, -80, 5, 5)}`} c="#6d6a78" seed={`cap${seed}`} gap={3} fill={0.5} w={1.3} />
    </>
  );
}

/** The rings of air a speaker pushes out on the beat (over Speakers, same origin). */
export function Thump({ seed }: { seed: string }) {
  return <Line d={`${ellipsePath(0, -40, 36, 36)} ${ellipsePath(0, -40, 44, 44)} ${ellipsePath(0, -130, 30, 30)} ${ellipsePath(0, -130, 37, 37)}`} c={C.red} seed={`thump${seed}`} w={1.8} />;
}

/** A cloud, about 130 across, on (0, 0) at its middle. */
export function Cloud({ seed, c = C.cloud, fill = 0.3 }: { seed: string; c?: string; fill?: number }) {
  return <D d="M-58,18 C-74,16 -72,-6 -54,-7 C-52,-26 -26,-31 -17,-18 C-8,-38 24,-36 27,-15 C42,-24 60,-11 53,3 C70,4 69,20 54,19 C20,23 -24,22 -58,18 Z" c={c} seed={`cloud${seed}`} gap={6} angle={-20} fill={fill} w={1.5} />;
}

/** A balloon on its string, tied at (0, 0) and floating 90 above. */
export function Balloon({ c, seed }: { c: string; seed: string }) {
  return (
    <>
      <Line d="M0,0 C-7,-18 7,-30 0,-48" c="#8b8793" seed={`string${seed}`} w={1.1} />
      <D d="M0,-49 C-28,-62 -27,-102 0,-103 C27,-102 28,-62 0,-49 Z M-4,-44 L0,-50 L4,-44 Z" c={c} seed={`balloon${seed}`} gap={4.4} fill={0.42} w={1.6} />
      <Line d="M-12,-90 q3,-7 9,-8" c="#fffdf6" seed={`shine${seed}`} w={2.2} />
    </>
  );
}

/** Half a rainbow's bands: an arch centred on (0, 0), outer radius `r`. */
export function Rainbow({ r, seed }: { r: number; seed: string }) {
  const band = r * 0.085;
  return (
    <>
      {[C.red, C.yellow, C.green, C.blue, C.purple].map((c, i) => {
        const a = r - i * band;
        const b = a - band * 0.86;
        return <D key={i} d={`M${f(-a)},0 A${f(a)},${f(a)} 0 0,1 ${f(a)},0 L${f(b)},0 A${f(b)},${f(b)} 0 0,0 ${f(-b)},0 Z`} c={c} seed={`bow${seed}${i}`} gap={6} angle={-52 + i * 14} fill={0.26} line={false} />;
      })}
    </>
  );
}

/** A French Quarter front, 210 across and 330 tall, standing on (0, 0) at its middle. */
export function Townhouse({ c, seed, shutters = C.green }: { c: string; seed: string; shutters?: string }) {
  const door = (x: number) => rectPath(x, -128, 40, 128);
  const window = (x: number) => rectPath(x, -272, 38, 76);
  const slats = (x: number, y: number, n: number) => Array.from({ length: n }, (_, i) => `M${x + 2},${y + 7 + i * 10} h12`).join(" ");
  const iron = Array.from({ length: 13 }, (_, i) => `M${-102 + i * 17},-186 V-152 M${-102 + i * 17},-168 q8.5,-13 17,0`).slice(0, 12).join(" ");
  return (
    <>
      <D d={rectPath(-105, -330, 210, 330)} c={c} seed={`front${seed}`} gap={10} fill={0.24} w={1.7} />
      <Line d="M-112,-330 H112 M-108,-318 H108" c={c} seed={`cornice${seed}`} w={2} />
      <D d={`${window(-78)} ${window(40)} ${door(-79)} ${door(39)}`} c={C.dusk} seed={`glass${seed}`} gap={6} fill={0.26} w={1.4} />
      <D d={[-94, -39, 24, 79].map((x) => rectPath(x, -274, 15, 80)).join(" ") + " " + [-95, -38, 23, 80].map((x) => rectPath(x, -130, 15, 130)).join(" ")} c={shutters} seed={`shut${seed}`} gap={9} angle={0} fill={0.4} w={1.4} />
      <Line d={[-94, -39, 24, 79].map((x) => slats(x, -272, 7)).join(" ")} c={shutters} seed={`slat${seed}`} w={1} op={0.7} />
      {/* the gallery: iron lace over the banquette */}
      <D d={rectPath(-114, -152, 228, 8)} c={C.stone} seed={`gallery${seed}`} gap={4} fill={0.5} w={1.6} />
      <Line d={`M-112,-186 H112 ${iron}`} c="#6d6a78" seed={`iron${seed}`} w={1.3} />
      <Line d="M-108,-144 V0 M108,-144 V0" c="#6d6a78" seed={`posts${seed}`} w={2} />
    </>
  );
}

/** A fern in a hanging basket, from (0, 0). */
export function Fern({ seed }: { seed: string }) {
  return (
    <>
      <Line d="M0,0 L-9,18 M0,0 L9,18" c="#6d6a78" seed={`chain${seed}`} w={1} />
      <D d="M-10,18 H10 C22,16 27,26 26,38 C19,30 16,32 15,44 C9,32 5,34 1,48 C-3,34 -8,32 -14,44 C-15,32 -19,30 -26,38 C-27,26 -22,16 -10,18 Z" c={C.leaf} seed={`fern${seed}`} gap={3.6} angle={70} fill={0.45} w={1.3} />
    </>
  );
}

/** A gas street lamp, 190 tall, standing on (0, 0). Its lantern's middle is at (0, -168). */
export function GasLamp({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-13,0 L-8,-12 H8 L13,0 Z M-4,-12 L-3,-138 H3 L4,-12 Z M-12,-138 H12 L8,-146 H-8 Z" c="#7b7886" seed={`lamp${seed}`} gap={3.6} fill={0.66} w={1.6} />
      <D d="M-9,-147 L-15,-181 H15 L9,-147 Z" c={C.yellow} seed={`lantern${seed}`} gap={4} fill={0.7} w={1.6} />
      <D d="M-19,-181 H19 L6,-196 H-6 Z" c="#7b7886" seed={`hood${seed}`} gap={3.6} fill={0.66} w={1.6} />
    </>
  );
}

/** A tall studio window of `cols` × `rows` panes, each 44 × 46, standing on (0, 0) at its middle. */
export function LoftWindow({ cols, rows, seed }: { cols: number; rows: number; seed: string }) {
  const w = cols * 44;
  const h = rows * 46;
  const bars = [
    ...Array.from({ length: cols - 1 }, (_, i) => `M${f(-w / 2 + (i + 1) * 44)},${-h} V0`),
    ...Array.from({ length: rows - 1 }, (_, i) => `M${f(-w / 2)},${f(-(i + 1) * 46)} H${f(w / 2)}`),
  ].join(" ");
  return (
    <>
      <Line d={bars} c="#7b7886" seed={`panes${seed}`} w={1.6} />
      <S d={rectPath(-w / 2, -h, w, h)} ink={mix("#7b7886", PENCIL, 0.2)} w={2.4} seed={hash(`sash${seed}`)} />
      <D d={rectPath(-w / 2 - 10, 0, w + 20, 9)} c={C.stone} seed={`sill${seed}`} gap={4} fill={0.5} w={1.5} />
    </>
  );
}

/** The city out of a loft window: roofs and a water tower, 420 across, standing on y = 0. */
export function Rooftops({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-210,0 V-70 H-168 V-104 H-124 V-58 H-92 V-128 H-44 V-84 H-6 V-150 H34 V-66 H70 V-112 H118 V-78 H150 V-96 H210 V0 Z" c={C.dusk} seed={`city${seed}`} gap={7} angle={88} fill={0.26} w={1.4} />
      <D d="M78,-146 H110 V-118 H78 Z M74,-146 L94,-162 L114,-146 Z" c={C.wood} seed={`tank${seed}`} gap={4} angle={90} fill={0.4} w={1.4} />
      <Line d="M82,-118 L78,-112 M106,-118 L110,-112 M94,-118 V-112" c={C.wood} seed={`legs${seed}`} w={1.3} />
    </>
  );
}

/** Lit windows in those roofs, a few at a time. */
export const LIT_WINDOWS: readonly string[] = [
  [-196, -52, -80, -108, 18, -128, 128, -58].reduce<string>((d, v, i, a) => (i % 2 ? d : `${d} ${rectPath(v, a[i + 1], 9, 11)}`), ""),
  [-150, -88, -62, -72, 0, -96, 84, -92, 186, -80].reduce<string>((d, v, i, a) => (i % 2 ? d : `${d} ${rectPath(v, a[i + 1], 9, 11)}`), ""),
  [-180, -26, -112, -40, -28, -58, 46, -46, 164, -34].reduce<string>((d, v, i, a) => (i % 2 ? d : `${d} ${rectPath(v, a[i + 1], 9, 11)}`), ""),
];

/** A fluted column, 46 across and 320 tall, standing on (0, 0). */
export function Column({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-17,-18 C-14,-120 -14,-210 -15,-290 H15 C14,-210 14,-120 17,-18 Z" c={C.stone} seed={`shaft${seed}`} gap={6} angle={89} fill={0.3} w={1.6} />
      <Line d="M-7,-20 V-288 M1,-20 V-288 M9,-20 V-288" c={C.stone} seed={`flute${seed}`} w={1} op={0.7} />
      <D d="M-24,0 H24 V-10 H19 V-18 H-19 V-10 H-24 Z M-17,-290 C-30,-292 -28,-306 -17,-303 H17 C28,-306 30,-292 17,-290 Z M-25,-306 H25 V-318 H-25 Z" c={C.yellow} seed={`capital${seed}`} gap={4} fill={0.34} w={1.6} />
    </>
  );
}

/** A tall round-headed window onto a garden, 84 across and 210 tall, standing on (0, 0). */
export function ArchWindow({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-42,0 V-168 C-42,-224 42,-224 42,-168 V0 Z" c={C.sea} seed={`arch${seed}`} gap={9} fill={0.2} w={1.8} />
      <D d="M-40,-2 V-34 C-28,-48 -18,-30 -8,-40 C2,-56 16,-42 22,-36 C30,-46 36,-40 40,-32 V-2 Z" c={C.leaf} seed={`garden${seed}`} gap={5} fill={0.3} w={1.2} />
      <Line d="M0,-208 V0 M-42,-56 H42 M-42,-112 H42 M-42,-168 H42 M0,-168 L-30,-196 M0,-168 L30,-196" c={C.stone} seed={`lead${seed}`} w={1.5} />
    </>
  );
}

/** A chandelier, its hook at (0, 0): two tiers of arms, about 170 across. */
export function Chandelier({ drop, seed }: { drop: number; seed: string }) {
  const arm = (x: number, y: number) => `M0,${y + 16} C${f(x * 0.5)},${y + 30} ${x},${y + 24} ${x},${y}`;
  const arms = [-78, -44, 44, 78].map((x) => arm(x, drop + 26)).join(" ");
  return (
    <>
      <Line d={`M0,-8 V${drop}`} c={C.yellow} seed={`chain${seed}`} w={1.5} />
      <Line d={arms} c={C.yellow} seed={`arms${seed}`} w={2.2} />
      <D d={`M-6,${drop} H6 C16,${drop + 14} 14,${drop + 32} 6,${drop + 44} C3,${drop + 54} -3,${drop + 54} -6,${drop + 44} C-14,${drop + 32} -16,${drop + 14} -6,${drop} Z`} c={C.yellow} seed={`stem${seed}`} gap={3.4} fill={0.5} w={1.6} />
      <D d={[-78, -44, 44, 78].map((x) => rectPath(x - 4, drop + 10, 8, 16)).join(" ")} c={C.stone} seed={`candles${seed}`} gap={3} fill={0.4} w={1.2} />
      {/* crystal drops */}
      <Line d={[-78, -61, -44, -22, 22, 44, 61, 78].map((x, i) => `M${x},${drop + 40 + (i % 2) * 5} l-3,8 l3,4 l3,-4 Z`).join(" ")} c={C.blue} seed={`drops${seed}`} w={1.1} />
    </>
  );
}

/** Where a chandelier's candles burn, from its hook. */
export const CANDLES = [-78, -44, 44, 78];

/** Candle flames at the given points, all in one stroke. */
export const flames = (points: [number, number][]) => points.map(([x, y]) => `M${x},${y} C${x + 6},${y - 6} ${x + 3},${y - 12} ${x},${y - 17} C${x - 3},${y - 12} ${x - 6},${y - 6} ${x},${y} Z`).join(" ");

/** A swag of cloth hung between two points `w` apart, from (0, 0). */
export function Swag({ w, c, seed }: { w: number; c: string; seed: string }) {
  return (
    <>
      <D d={`M0,0 C${f(w * 0.2)},44 ${f(w * 0.8)},44 ${w},0 L${w},-10 H0 Z`} c={c} seed={`swag${seed}`} gap={5} angle={70} fill={0.36} w={1.5} />
      <Line d={`M${f(w * 0.08)},0 C${f(w * 0.28)},28 ${f(w * 0.72)},28 ${f(w * 0.92)},0`} c={c} seed={`crease${seed}`} w={1.1} op={0.7} />
    </>
  );
}

/** A lattice pylon, 190 tall, standing on (0, 0). Its wires hang from (±46, -150). */
export function Pylon({ seed }: { seed: string }) {
  return (
    <Line
      d="M-26,0 L-6,-120 L0,-190 L6,-120 L26,0 M-46,-150 H46 M-34,-122 H34 M-46,-150 L-5,-164 M46,-150 L5,-164 M-21,-30 L14,-68 M21,-30 L-14,-68 M-14,-68 L9,-104 M14,-68 L-9,-104 M-21,-30 H21 M-14,-68 H14 M-46,-150 V-142 M46,-150 V-142"
      c="#8b8793"
      seed={`pylon${seed}`}
      w={1.5}
    />
  );
}

/** A bare, wind-bent tree, about 150 tall, standing on (0, 0). */
export function LoneTree({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-10,0 C-5,-30 -7,-52 -2,-78 L6,-78 C5,-50 6,-28 13,0 Z" c={C.wood} seed={`bole${seed}`} gap={4} angle={80} fill={0.4} w={1.5} />
      <Line d="M2,-76 C6,-100 22,-112 44,-122 M3,-84 C2,-108 -10,-120 -28,-128 M4,-92 C10,-120 14,-132 12,-150 M20,-108 C34,-108 48,-104 58,-96 M-8,-112 C-22,-108 -34,-104 -42,-94 M12,-130 C22,-138 30,-140 40,-140" c={C.wood} seed={`boughs${seed}`} w={2.2} />
      <D d="M-52,-92 C-66,-112 -44,-134 -28,-130 C-24,-154 6,-164 18,-150 C36,-162 60,-146 54,-128 C74,-122 72,-98 54,-96 C40,-84 22,-92 10,-88 C-8,-80 -20,-92 -30,-86 C-40,-82 -48,-86 -52,-92 Z" c={C.leaf} seed={`leaves${seed}`} gap={6} angle={-30} fill={0.2} w={1.3} />
    </>
  );
}

/** Tufts of grass at the given points, all in one stroke. */
export const tufts = (points: [number, number, number][]) => points.map(([x, y, r]) => `M${f(x - r * 0.5)},${f(y)} l${f(-r * 0.3)},${f(-r * 0.8)} M${f(x)},${f(y)} l${f(r * 0.05)},${f(-r)} M${f(x + r * 0.5)},${f(y)} l${f(r * 0.35)},${f(-r * 0.75)}`).join(" ");

/** A boarded floor seen from the front, `deep` from the wall to the footlights: its planks fan out toward you. */
export function Boards({ w, deep, seed, c = C.wood }: { w: number; deep: number; seed: string; c?: string }) {
  const n = Math.max(6, Math.round(w / 74));
  // fanned from the middle, and carried on past the edges so the corners aren't bare
  const gaps = Array.from({ length: n * 2 }, (_, i) => {
    const x = ((i + 0.5 - n) / n) * w * 0.9;
    return `M${f(w / 2 + x)},2 L${f(w / 2 + x * (1 + deep / 330))},${f(deep)}`;
  });
  const ends = Array.from({ length: Math.round((w * deep) / 15000) }, (_, i) => {
    const y = (0.15 + 0.8 * rand(seed, i)) * deep;
    const k = Math.floor(rand(seed, i + 50) * (n - 1)) - Math.floor(n / 2);
    const at = (j: number) => w / 2 + ((j + 0.5) / n) * w * 0.9 * (1 + y / 330);
    return `M${f(at(k))},${f(y)} H${f(at(k + 1))}`;
  });
  return (
    <>
      <Line d={`M0,0 H${w}`} c={c} seed={`lip${seed}`} w={2} />
      <Line d={[...gaps, ...ends].join(" ")} c={c} seed={`gaps${seed}`} w={1.2} op={0.55} />
    </>
  );
}

/** A starfish and a couple of shells, on (0, 0). */
export function Shells({ seed }: { seed: string }) {
  const arm = (i: number, r: number) => {
    const a = (i / 10) * Math.PI * 2 - 1.2;
    return `${f(Math.cos(a) * r)},${f(Math.sin(a) * r * 0.8)}`;
  };
  return (
    <>
      <D d={`M${Array.from({ length: 10 }, (_, i) => arm(i, i % 2 ? 5 : 14)).join(" L")} Z`} c={C.red} seed={`star${seed}`} gap={3} fill={0.4} w={1.4} />
      <D d="M34,8 C28,-2 34,-10 42,-10 C50,-10 56,-2 50,8 Z" c={C.pink} seed={`shell${seed}`} gap={3} fill={0.4} w={1.3} />
      <Line d="M42,7 V-8 M37,7 L36,-6 M47,7 L49,-6" c={C.pink} seed={`ribs${seed}`} w={1} />
    </>
  );
}

/** Floor tiles in perspective below y = 0, `rows` deep; returns the cells of one colour as a path. */
export function tilePath(w: number, depth: number, cols: number, rows: number, pick: (col: number, row: number) => boolean): string {
  const yAt = (r: number) => (depth * (r * (r + 1.6))) / (rows * (rows + 1.6));
  const xAt = (c: number, r: number) => w / 2 + (c / cols - 0.5) * w * (0.94 + 0.5 * (yAt(r) / Math.max(1, depth)));
  let d = "";
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!pick(c, r)) continue;
      d += ` M${f(xAt(c, r))},${f(yAt(r))} L${f(xAt(c + 1, r))},${f(yAt(r))} L${f(xAt(c + 1, r + 1))},${f(yAt(r + 1))} L${f(xAt(c, r + 1))},${f(yAt(r + 1))} Z`;
    }
  return d.trim();
}

/** Where bulb `i` of `n` hangs on a string of lights `w` across. */
export function bulbAt(i: number, n: number, w: number): [number, number] {
  const t = (i + 0.5) / n;
  // the string is held up in the middle: two sags
  return [f(t * w), f(8 + Math.abs(Math.sin(t * Math.PI * 2)) * 16)];
}

/** A string of coloured bulbs along the top of the stage. */
export function Bulbs({ w, seed }: { w: number; seed: string }) {
  const n = Math.max(6, Math.round(w / 62));
  const at = Array.from({ length: n }, (_, i) => bulbAt(i, n, w));
  const colors = [C.red, C.yellow, C.blue];
  const bulb = ([x, y]: [number, number]) => `M${f(x - 2.4)},${f(y + 1)} H${f(x + 2.4)} C${f(x + 8)},${f(y + 7)} ${f(x + 5)},${f(y + 14)} ${x},${f(y + 14)} C${f(x - 5)},${f(y + 14)} ${f(x - 8)},${f(y + 7)} ${f(x - 2.4)},${f(y + 1)} Z`;
  return (
    <>
      <Line d={`M-4,8 L${at.map(([x, y]) => `${x},${y}`).join(" L")} L${f(w + 4)},8`} c="#6d6a78" seed={`flex${seed}`} w={1.2} />
      {colors.map((c, k) => (
        <D key={k} d={at.filter((_, i) => i % 3 === k).map(bulb).join(" ")} c={c} seed={`bulbs${seed}${k}`} gap={2.6} fill={0.6} w={1.2} rough={0.5} />
      ))}
    </>
  );
}

// ─── A club ──────────────────────────────────────────────────────────────────

/** Wooden panelling, `w` across and `h` tall, standing on y = 0. */
export function Wainscot({ w, h, seed, c = C.wood }: { w: number; h: number; seed: string; c?: string }) {
  const n = Math.max(4, Math.round(w / 78));
  const step = w / n;
  return (
    <>
      <D d={rectPath(-8, -h, w + 16, h)} c={c} seed={`wains${seed}`} gap={7} angle={88} fill={0.6} line={false} />
      <Line d={Array.from({ length: n }, (_, i) => rectPath(f(i * step + 9), f(-h + 10), f(step - 18), f(h - 18))).join(" ")} c={c} seed={`panels${seed}`} w={1.2} op={0.6} />
      <Line d={`M0,${-h} H${w} M0,${-h + 5} H${w}`} c={c} seed={`rail${seed}`} w={1.8} />
    </>
  );
}

/** A framed picture on the wall, its middle at (0, 0): someone who played here once, or a record. */
export function Picture({ kind, seed }: { kind: 0 | 1 | 2; seed: string }) {
  const [w, h] = [
    [40, 32],
    [30, 38],
    [36, 36],
  ][kind];
  return (
    <>
      <Line d={`M${-w * 0.3},${-h / 2} L0,${-h / 2 - 9} L${w * 0.3},${-h / 2}`} c={C.iron} seed={`wire${seed}`} w={0.9} op={0.7} />
      <D d={rectPath(-w / 2, -h / 2, w, h)} c={C.wood} seed={`frame${seed}`} gap={3.4} fill={0.55} w={1.4} rough={0.7} />
      <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} fill="#fbf4e3" />
      {kind === 2 ? (
        <>
          <circle r={11} fill="#8b8290" />
          <circle r={7.6} fill="none" stroke="#b8b0bd" strokeWidth={0.8} />
          <circle r={3.8} fill={C.red} />
          <circle r={0.9} fill="#fbf4e3" />
        </>
      ) : kind === 1 ? (
        // a trumpet player in a hat
        <path d="M-6,13 C-6,5 -4,3 0,3 C4,3 6,5 6,13 Z M-3.6,-2 a3.6,4 0 1,0 7.2,0 a3.6,4 0 1,0 -7.2,0 Z M-6,-4 H6 L4,-5.4 L3.4,-9 H-3.4 L-4,-5.4 Z" fill="#a08d86" />
      ) : (
        // the band on the stand
        <path d="M-13,10 V2 q2.5,-4 5,0 V10 Z M-5,10 V0 q3,-5 6,0 V10 Z M4,10 V3 q2.5,-4 5,0 V10 Z M-10.5,-1 m-2,-1.6 a2,2.2 0 1,0 4,0 a2,2.2 0 1,0 -4,0 Z M-4,-5 a2.2,2.4 0 1,0 4.4,0 a2.2,2.4 0 1,0 -4.4,0 Z M4.5,-1.6 a2,2.2 0 1,0 4,0 a2,2.2 0 1,0 -4,0 Z" fill="#a08d86" />
      )}
    </>
  );
}

/** A round café table under a cloth, 64 across, standing on (0, 0). Its candle burns at (0, -56). */
export function CafeTable({ seed, c = C.red }: { seed: string; c?: string }) {
  return (
    <>
      <D d="M-31,-40 C-33,-22 -35,-10 -33,-2 C-24,-7 -20,2 -11,-2 C-4,-6 4,3 11,-2 C19,-7 25,2 33,-2 C35,-10 33,-22 31,-40 Z" c={c} seed={`cloth${seed}`} gap={4.6} angle={82} fill={0.72} w={1.5} />
      <D d={ellipsePath(0, -40, 31, 6.4)} c={c} seed={`top${seed}`} gap={4} fill={0.5} w={1.5} rough={0.6} />
      <path d="M-6,-41 V-51 q6,-2.4 12,0 V-41 q-6,2.4 -12,0 Z" fill="#fbf0d8" fillOpacity={0.85} stroke={mix(C.gold, PENCIL, 0.3)} strokeWidth={1.2} strokeLinejoin="round" />
    </>
  );
}

// ─── A beach ─────────────────────────────────────────────────────────────────

/** Broken light on water below (0, 0), widening as it comes toward you, `h` deep: short strokes in one path. */
export function glitter(h: number, wide: number, n: number, seed: string): string {
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n;
    const half = wide * (0.16 + 0.84 * k) * (0.5 + 0.5 * rand(seed, i));
    const x = (rand(seed, i + 60) - 0.5) * wide * (0.3 + 0.9 * k);
    return `M${f(x - half / 2)},${f(k * h)} h${f(half)}`;
  }).join(" ");
}

/** A little sailing boat, 34 tall, its waterline at (0, 0). */
export function Sailboat({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-13,-4 H14 L9,2 H-9 Z" c={C.wood} seed={`hull${seed}`} gap={3} fill={0.6} w={1.2} rough={0.5} />
      <path d="M0,-6 V-36 C9,-26 13,-16 14,-6 Z M-2,-7 V-30 L-11,-7 Z" fill="#fffdf6" stroke={mix(C.wood, PENCIL, 0.25)} strokeWidth={1.2} strokeLinejoin="round" />
      <path d="M3,-13 H12.4" stroke={C.red} strokeWidth={2.4} />
    </>
  );
}

/** Wind marks in sand: one long shallow curve each, at the given points. */
export const drifts = (points: [number, number, number][]) => points.map(([x, y, r]) => `M${f(x - r)},${f(y)} q${f(r * 0.7)},${f(-r * 0.2)} ${f(r * 2)},${f(-r * 0.05)}`).join(" ");

/** Gulls, or any birds a long way off: two strokes of a wing each. */
export const birds = (points: [number, number, number][]) => points.map(([x, y, r]) => `M${f(x - r)},${f(y - r * 0.12)} Q${f(x - r * 0.5)},${f(y - r * 0.62)} ${x},${y} Q${f(x + r * 0.5)},${f(y - r * 0.62)} ${f(x + r)},${f(y - r * 0.12)}`).join(" ");

/** A long flat evening cloud, about 200 across, on (0, 0). */
export function Streak({ seed, c, fill = 0.4 }: { seed: string; c: string; fill?: number }) {
  return <D d="M-104,3 C-72,-5 -52,-3 -30,-8 C-4,-15 22,-13 40,-7 C62,-9 86,-3 104,2 C74,6 44,4 16,8 C-12,11 -40,5 -62,7 C-78,8 -92,6 -104,3 Z" c={c} seed={`streak${seed}`} gap={6} angle={-8} fill={fill} w={1} line={false} />;
}

// ─── A park ──────────────────────────────────────────────────────────────────

/** A round summer tree, 74 tall, standing on (0, 0). */
export function RoundTree({ seed, c = C.green }: { seed: string; c?: string }) {
  return (
    <>
      <D d="M-3.5,0 L-2.4,-30 H2.4 L3.5,0 Z" c={C.wood} seed={`bole${seed}`} gap={3} fill={0.5} w={1.1} rough={0.6} />
      <D d="M-20,-28 C-32,-34 -30,-52 -18,-54 C-16,-70 8,-78 18,-62 C32,-60 34,-38 21,-30 C10,-22 -10,-22 -20,-28 Z" c={c} seed={`round${seed}`} gap={4.4} angle={-34} fill={0.42} w={1.4} />
    </>
  );
}

/** A sun with its rays, radius 26, on (0, 0). */
export function Sun({ seed }: { seed: string }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    const [r0, r1] = i % 2 ? [34, 43] : [35, 50];
    return `M${f(Math.cos(a) * r0)},${f(Math.sin(a) * r0)} L${f(Math.cos(a) * r1)},${f(Math.sin(a) * r1)}`;
  }).join(" ");
  return (
    <>
      <Line d={rays} c={C.yellow} seed={`rays${seed}`} w={2.2} />
      <D d={ellipsePath(0, 0, 26, 26)} c={C.yellow} seed={`disc${seed}`} gap={4} fill={0.66} w={1.7} rough={0.8} />
    </>
  );
}

/** Daisies and buttercups at the given points: five petals each, all in one stroke. */
export const petals = (points: [number, number, number][]) =>
  points
    .flatMap(([x, y, r]) =>
      Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return ellipsePath(f(x + Math.cos(a) * r), f(y + Math.sin(a) * r * 0.8), f(r * 0.62), f(r * 0.52));
      }),
    )
    .join(" ");

// ─── A street ────────────────────────────────────────────────────────────────

/** A string of parade beads slung between two points `w` apart, from (0, 0), sagging by `sag`. */
export function Beads({ w, sag, c }: { w: number; sag: number; c: string }) {
  const n = Math.max(6, Math.round(w / 8));
  return (
    <>
      {Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        return <circle key={i} cx={f(t * w)} cy={f(4 * t * (1 - t) * sag)} r={2.3} fill={tint(c, 0.1)} stroke={mix(c, PENCIL, 0.3)} strokeWidth={0.6} />;
      })}
    </>
  );
}

/** Stone setts laid across a street `w` wide and `deep`, below y = 0: courses that widen toward you. */
export function setts(w: number, deep: number, seed: string, u = 1): string {
  const out: string[] = [];
  let y = 0;
  for (let r = 0; y < deep && r < 24; r++) {
    const h = (7 + r * 2.6) * u;
    const long = (26 + r * 6) * u;
    const y1 = y + h;
    out.push(`M0,${f(y1)} H${w}`);
    for (let x = -rand(seed, r) * long; x < w; x += long * (0.8 + 0.4 * rand(seed, Math.round(x) + r * 97))) out.push(`M${f(x)},${f(y + 1)} L${f(x + (x - w / 2) * 0.012)},${f(y1 - 1)}`);
    y = y1;
  }
  return out.join(" ");
}

// ─── A loft ──────────────────────────────────────────────────────────────────

/** The far side of the city, 420 across, standing on y = 0: one flat silhouette, all roofs. */
export function Skyline({ c, seed }: { c: string; seed: string }) {
  return <D d="M-212,0 V-96 H-184 V-132 H-160 V-104 H-138 V-168 L-128,-184 L-118,-168 V-112 H-92 V-146 H-62 V-100 H-34 V-128 H-22 V-196 H-19 V-128 H10 V-152 H42 V-108 H64 V-140 H88 V-172 H116 V-120 H144 V-138 H172 V-104 H212 V0 Z" c={c} seed={`sky${seed}`} gap={9} angle={88} fill={0.5} w={1} rough={0.6} />;
}

/** A potted plant, about 92 tall, standing on (0, 0): a rubber plant, or a snake plant. */
export function Plant({ kind, seed }: { kind: 0 | 1; seed: string }) {
  const leaf = (x: number, y: number, dx: number, dy: number, fat: number) => {
    const [nx, ny] = [-dy * fat, dx * fat];
    return `M${x},${y} Q${f(x + dx * 0.45 + nx)},${f(y + dy * 0.45 + ny)} ${x + dx},${y + dy} Q${f(x + dx * 0.55 - nx)},${f(y + dy * 0.55 - ny)} ${x},${y} Z`;
  };
  const leaves =
    kind === 0
      ? [leaf(0, -40, -26, -8, 0.3), leaf(0, -44, 27, -12, 0.3), leaf(0, -56, -24, -22, 0.3), leaf(0, -58, 24, -26, 0.3), leaf(0, -66, -3, -34, 0.26)]
      : [leaf(-6, -24, -14, -46, 0.13), leaf(-2, -24, -4, -66, 0.1), leaf(3, -24, 8, -54, 0.12), leaf(7, -24, 18, -38, 0.14)];
  return (
    <>
      {kind === 0 && <Line d="M0,-24 C-2,-40 1,-54 0,-70" c={C.wood} seed={`stalk${seed}`} w={1.8} />}
      <D d={leaves.join(" ")} c={C.leaf} seed={`leaf${kind}${seed}`} gap={4} angle={-28} fill={0.46} w={1.4} rough={0.7} />
      <D d="M-14,-26 H14 L10.5,0 H-10.5 Z M-16.5,-31 H16.5 V-25 H-16.5 Z" c={C.brick} seed={`pot${seed}`} gap={3.6} fill={0.46} w={1.5} rough={0.7} />
    </>
  );
}

// ─── A music room ────────────────────────────────────────────────────────────

/** A moulded wall panel, `w` × `h`, standing on (0, 0) at its middle: two lines of gilt. */
export function Panel({ w, h, seed }: { w: number; h: number; seed: string }) {
  const notch = 9;
  const frame = (k: number) => {
    const [x, y0, y1] = [w / 2 - k, -h + k, -k];
    return `M${f(-x + notch)},${f(y0)} H${f(x - notch)} Q${f(x - notch)},${f(y0 + notch)} ${f(x)},${f(y0 + notch)} V${f(y1 - notch)} Q${f(x - notch)},${f(y1 - notch)} ${f(x - notch)},${f(y1)} H${f(-x + notch)} Q${f(-x + notch)},${f(y1 - notch)} ${f(-x)},${f(y1 - notch)} V${f(y0 + notch)} Q${f(-x + notch)},${f(y0 + notch)} ${f(-x + notch)},${f(y0)} Z`;
  };
  return <Line d={`${frame(0)} ${frame(6)}`} c={C.gold} seed={`panel${seed}`} w={1.1} op={0.55} />;
}

/** An oval looking glass in a gilt frame, 62 across and 84 tall, its middle at (0, 0). */
export function LookingGlass({ seed }: { seed: string }) {
  return (
    <>
      <D d={ellipsePath(0, 0, 31, 41)} c={C.gold} seed={`gilt${seed}`} gap={3.4} fill={0.5} w={1.7} rough={0.8} />
      <D d={ellipsePath(0, 0, 23, 33)} c={C.sea} seed={`glass${seed}`} gap={8} fill={0.2} w={1.2} rough={0.5} />
      <D d="M-14,-40 C-10,-54 -4,-48 0,-56 C4,-48 10,-54 14,-40 C6,-46 -6,-46 -14,-40 Z" c={C.gold} seed={`crest${seed}`} gap={3} fill={0.6} w={1.3} rough={0.6} />
      <path d="M-13,-12 L-2,-24 M-12,-2 L6,-22" stroke="#fffdf4" strokeWidth={2} strokeOpacity={0.8} strokeLinecap="round" />
    </>
  );
}

/** A pair of candles on a wall bracket; they burn at (±13, -20). */
export function Sconce({ seed }: { seed: string }) {
  return (
    <>
      <Line d="M0,14 C-3,4 -13,8 -13,-4 M0,14 C3,4 13,8 13,-4" c={C.gold} seed={`arms${seed}`} w={2} />
      <D d="M0,-8 C6,0 6,12 0,20 C-6,12 -6,0 0,-8 Z" c={C.gold} seed={`plate${seed}`} gap={3} fill={0.55} w={1.3} rough={0.6} />
      <D d={`${rectPath(-16, -18, 6, 14)} ${rectPath(10, -18, 6, 14)}`} c={C.stone} seed={`wax${seed}`} gap={3} fill={0.3} w={1.1} rough={0.5} />
    </>
  );
}

// ─── A lake ──────────────────────────────────────────────────────────────────

/** A line of firs along a shore, `w` across, standing on y = 0: ragged, taller in clumps. */
export function pines(w: number, tall: number, seed: string): string {
  let d = `M-10,4 V0`;
  let x = -10;
  for (let i = 0; x < w + 10 && i < 400; i++) {
    const h = tall * (0.42 + 0.58 * Math.abs(Math.sin(i * 0.37 + rand(seed, 3) * 6))) * (0.72 + 0.4 * rand(seed, i));
    const half = h * 0.2 + 2;
    const cx = x + half;
    // two tiers of boughs to a side
    d += ` L${f(cx - half)},0 L${f(cx - half * 0.42)},${f(-h * 0.4)} L${f(cx - half * 0.7)},${f(-h * 0.38)} L${f(cx)},${f(-h)} L${f(cx + half * 0.7)},${f(-h * 0.38)} L${f(cx + half * 0.42)},${f(-h * 0.4)} L${f(cx + half)},0`;
    x += half * (1.5 + rand(seed, i + 500) * 0.9);
  }
  return `${d} V4 Z`;
}

/** A mooring post, 46 tall, standing on (0, 0). Its rope is tied at (0, -34). */
export function Post({ seed }: { seed: string }) {
  return (
    <>
      <D d="M-6,2 V-42 Q0,-47 6,-42 V2 Q0,5 -6,2 Z" c="#9a8794" seed={`post${seed}`} gap={3.6} angle={84} fill={0.5} w={1.5} rough={0.7} />
      <Line d="M-7,-36 H7 M-7,-32.5 H7" c={C.sand} seed={`knot${seed}`} w={2} />
    </>
  );
}

/** A lantern hung on a post's crook, from (0, 0): its light is at (0, 22). */
export function Lantern({ seed }: { seed: string }) {
  return (
    <>
      <Line d="M0,0 V7" c={C.iron} seed={`hook${seed}`} w={1.2} />
      <D d="M-7,12 H7 L8.5,32 H-8.5 Z" c={C.yellow} seed={`pane${seed}`} gap={3} fill={0.75} w={1.4} rough={0.5} />
      <D d="M-9,12 L0,5 L9,12 Z M-10,32 H10 V36 H-10 Z" c={C.iron} seed={`cap${seed}`} gap={3} fill={0.6} w={1.4} rough={0.5} />
    </>
  );
}

/** Reeds and a bulrush or two, about 70 tall, growing from (0, 0). */
export function Reeds({ seed }: { seed: string }) {
  const stems = [-20, -11, -3, 6, 14, 22];
  const tip = (i: number): [number, number] => [f(stems[i] * 1.6 + (rand(seed, i) - 0.5) * 12), f(-44 - 26 * rand(seed, i + 9))];
  return (
    <>
      <Line d={stems.map((x, i) => `M${x},4 Q${f(x * 1.05)},${f(tip(i)[1] * 0.5)} ${tip(i)[0]},${tip(i)[1]}`).join(" ")} c={C.green} seed={`reeds${seed}`} w={2} />
      <D d={[1, 4].map((i) => ellipsePath(tip(i)[0], tip(i)[1] - 5, 2.6, 8)).join(" ")} c={C.brick} seed={`rush${seed}`} gap={2.6} fill={0.7} w={1.2} rough={0.5} />
    </>
  );
}

// ─── A field ─────────────────────────────────────────────────────────────────

/** Long grass leaning in the wind along y = 0, `w` across and up to `tall`: blades in one stroke. */
export function longGrass(w: number, tall: number, seed: string, gap = 9): string {
  return Array.from({ length: Math.ceil(w / gap) + 2 }, (_, i) => {
    const x = (i - 0.5 + rand(seed, i)) * gap;
    const h = tall * (0.45 + 0.55 * rand(seed, i + 300));
    const lean = h * (0.16 + 0.3 * rand(seed, i + 600));
    return `M${f(x)},0 Q${f(x + lean * 0.2)},${f(-h * 0.6)} ${f(x + lean)},${f(-h)}`;
  }).join(" ");
}
