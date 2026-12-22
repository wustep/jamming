// Where the band is playing: one drawn stage per style, standing behind the animals. A jazz club
// for swing, a beach for bossa, a field under pylons for post-rock.
//
// A scene is laid out for the room there is (`Room`): what stands up stands in the gaps between
// the players, where it can be seen, and what's wide goes behind all of them. The still part of a
// scene is one drawing that's never repainted. The parts that move (`Part`) are small drawings of
// their own, moved by transform and opacity only, by a function of the music (`Tick`): nothing
// here keeps state, so any moment of a take always looks the same.

import type { ReactNode } from "react";
import type { StyleId } from "@/music/types";
import { Beam, Glow, Haze, Pool, Rays, WashSvg, type Light } from "./light";
import {
  ArchWindow, At, Balloon, Beads, Boards, Bricks, Bulbs, C, CANDLES, CafeTable, Chandelier, Cloud, Column, D, Drape, Fern, GasLamp, Hills, LIT_WINDOWS, Lantern,
  Line, LoftWindow, LoneTree, LookingGlass, MirrorBall, NeonNote, PalmCrown, PalmTrunk, Panel, Pendant, Picture, Plant, Post, Promenade, Pylon, Rainbow, Reeds, Rooftops,
  RoundTree, Sailboat, Sconce, Shells, Shine, Skyline, Speakers, Streak, Sun, Swag, Thump, Townhouse, Wainscot, birds, bulbAt, crests, drifts, far, flames, glitter, longGrass, petals,
  pines, rand, setts, tilePath, tufts, twinkles,
} from "./props";
import { ellipsePath, rectPath } from "../sketch";

/** The room a scene has, in px. */
export interface Room {
  w: number;
  h: number;
  /** Where the back wall (or the horizon's foreground) meets the floor. */
  ground: number;
  /** The scale things are drawn at: 1 on a wide stage, smaller on a phone. */
  u: number;
  /** The middles of the gaps between players, left to right, carried on out to the edges. */
  gaps: number[];
  /** About where the front row's heads reach up to: the wall shows between here and the header. */
  heads: number;
}

/** One moment of the music. Stopped, the beat stands still and only the clock runs. */
export interface Tick {
  /** Beats since the top of the chart (0 when stopped or counting in). */
  beat: number;
  perBar: number;
  playing: boolean;
  /** Seconds on the wall clock, for what drifts whether or not anyone's playing. */
  sec: number;
  /** How hard the band is playing, 0..1, smoothed. */
  energy: number;
}

export interface Pose {
  op?: number;
  x?: number;
  y?: number;
  rot?: number;
  scale?: number;
}

export interface Part {
  id: string;
  /** Where its own origin goes. It turns and grows around that point. */
  x: number;
  y: number;
  node: ReactNode;
  pose: (t: Tick) => Pose;
}

export interface Scene {
  /** The wall or sky (top, bottom), and the floor (at the wall, nearest you). */
  sky: [string, string];
  floor: [string, string];
  /** Pools of light and shade laid over those, under the drawing: the first at the bottom. */
  lights: Light[];
  /** The string of pennants hangs over this stage (the others bring something of their own). */
  bunting: boolean;
  back: ReactNode;
  parts: Part[];
}

// ─── Timing ──────────────────────────────────────────────────────────────────

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** 1 on the hit, dying away before the next: a hit every `every` beats, the first at `at`. */
export function pulse(t: Tick, every: number, at = 0, decay = 3.2): number {
  if (!t.playing || t.beat < at) return 0;
  return Math.exp((-mod(t.beat - at, every) * decay) / Math.min(every, 2));
}

/** A slow sway, -1..1, `period` seconds long. */
const sway = (t: Tick, period: number, phase = 0) => Math.sin(((t.sec / period + phase) % 1) * Math.PI * 2);

/** A candle or a gas flame: never quite still, never dark. */
const flicker = (t: Tick, k: number) => 0.5 + 0.25 * Math.sin(t.sec * 7.3 + k * 2.1) + 0.25 * Math.sin(t.sec * 11.9 + k * 5.7);

/** The stage's own line of text (the section, the chord) ends about here. */
const HEADER = 74;

/** Bits of dust turning over in the light, or sparks: `n` of them, `w` × `h` about (0, 0). */
const specks = (seed: string, n: number, w: number, h: number, r: number) =>
  Array.from({ length: n }, (_, i) => ellipsePath((rand(`${seed}x`, i) - 0.5) * w, (rand(`${seed}y`, i) - 0.5) * h, r * (0.5 + 0.7 * rand(`${seed}r`, i)), r * (0.5 + 0.7 * rand(`${seed}r`, i)))).join(" ");

// ─── Layout ──────────────────────────────────────────────────────────────────

/** The gaps with room for something `half` px to each side of them. */
const inner = (r: Room, half: number) => r.gaps.filter((x) => x >= half && x <= r.w - half);

/** The gap nearest the middle of the stage. */
const middle = (xs: number[], w: number) => xs.reduce((a, b) => (Math.abs(b - w / 2) < Math.abs(a - w / 2) - 1 ? b : a), xs[0] ?? w / 2);

/** Counted from the middle gap outward, every other one is true. */
const alternate = (xs: number[], w: number) => {
  const m = xs.indexOf(middle(xs, w));
  return (i: number) => Math.abs(i - m) % 2 === 0;
};

/** Over the players' heads: the middles of the slots they stand in. */
const overhead = (r: Room, half: number) => r.gaps.slice(1).map((x, i) => (x + r.gaps[i]) / 2).filter((x) => x >= half && x <= r.w - half);

/** The height for something `half` px tall each way to hang between the header and the heads, or null if there's no room for it. */
const hang = (r: Room, half: number) => (r.heads - HEADER < half * 2 + 6 ? null : r.heads - half - Math.min(10, (r.heads - HEADER - half * 2) / 2));

// ─── The stages ──────────────────────────────────────────────────────────────

/** A jazz club: red drapes, brick, lamps with green shades, and a neon note that buzzes on 2 and 4. */
function club(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const xs = inner(r, 96 * u);
  const mid = middle(xs, w);
  const lampy = alternate(xs, w);
  // one gap (a phone): the lamp takes it, and the sign has nowhere to hang
  const lamps = xs.length < 2 ? xs : xs.filter((_, i) => !lampy(i));
  const brick = xs.filter((x) => !lamps.includes(x));
  // both clear the line of text along the top, however low the ceiling is
  const drop = Math.max(96 * u, HEADER);
  const sign = Math.max(g * 0.46, HEADER + 48 * u);
  const deep = h - g;
  const table = { x: brick.length ? mid : lamps[0], y: g + 13 * u, s: u * 0.86 };
  const wall = hang(r, 21 * u);
  return {
    sky: ["#d9b59d", "#efd3b0"],
    floor: ["#d8b588", "#ecd4ae"],
    lights: [
      { x: 0, y: 0, rx: w * 0.34, ry: g * 1.1, c: "#8a4a44", op: 0.42 },
      { x: w, y: 0, rx: w * 0.34, ry: g * 1.1, c: "#8a4a44", op: 0.42 },
      ...lamps.flatMap((x) => [
        { x, y: g * 0.6, rx: 170 * u, ry: g * 0.5, c: "#ffe7b2", op: 0.62 },
        { x, y: g + Math.min(deep * 0.42, 64 * u), rx: 190 * u, ry: Math.min(deep * 0.6, 60 * u), c: "#fff0c4", op: 0.85 },
      ]),
      ...(brick.length ? [{ x: mid, y: sign, rx: 120 * u, ry: 96 * u, c: "#f29a8c", op: 0.5 }] : []),
    ],
    bunting: false,
    back: (
      <>
        {brick.map((x) => (
          <At key={x} x={x} y={sign} s={u}>
            <Bricks seed={`club${Math.round(x)}`} cols={4} rows={8} />
          </At>
        ))}
        {wall !== null &&
          overhead(r, 70 * u).map((x, i) => (
            <At key={x} x={x} y={wall} s={u} rot={i % 2 ? 1.6 : -1.2}>
              <Picture kind={([0, 2, 1] as const)[i % 3]} seed={`club${i % 3}`} />
            </At>
          ))}
        <At y={g}>
          <Wainscot w={w} h={50 * u} seed="club" />
          <Boards w={w} deep={deep} seed="club" />
        </At>
        {/* where the wall meets the floor it's always a bit darker */}
        <At x={w / 2} y={g + 2}>
          <Pool rx={w * 0.62} ry={13 * u} c="#8a5a3c" op={0.42} />
        </At>
        <At x={table.x} y={table.y} s={table.s}>
          <Pool rx={52} ry={9} c="#7a4a30" op={0.5} />
          <CafeTable seed="club" />
        </At>
        <At s={[u, (g + 8) / 360]}>
          <Drape c={C.red} seed="l" />
        </At>
        <At x={w} s={[-u, (g + 8) / 360]}>
          <Drape c={C.red} seed="r" />
        </At>
        {lamps.map((x) => (
          <At key={x} x={x} s={u}>
            <Pendant drop={drop / u} seed="club" />
          </At>
        ))}
      </>
    ),
    parts: [
      ...lamps.map((x, i) => ({
        id: `cone${i}`,
        x,
        y: 0,
        node: <Beam y0={drop + 31 * u} y1={g + Math.min(deep * 0.4, 60 * u)} top={[-31 * u, 31 * u]} bottom={[-132 * u, 132 * u]} c="#fff0b8" seed="club" from={0.9} to={0.08} hatch={0.3} />,
        pose: (t: Tick) => ({ op: 0.5 + 0.3 * t.energy + 0.12 * pulse(t, t.perBar) }),
      })),
      ...lamps.map((x, i) => ({
        id: `dust${i}`,
        x,
        y: g * 0.68,
        node: <path d={specks(`dust${i}`, 13, 128 * u, g * 0.44, 1.7 * u)} fill="#fffaf0" />,
        pose: (t: Tick) => ({ x: 9 * u * sway(t, 13, i * 0.4), y: 12 * u * sway(t, 17, i * 0.3), op: 0.5 + 0.35 * sway(t, 7, i * 0.5) }),
      })),
      {
        id: "candle",
        x: table.x,
        y: table.y - 44 * table.s,
        node: (
          <At s={table.s}>
            <Glow r={30} seed="candle" hatch={false} />
            <path d={flames([[0, -1]])} fill="#ffc75a" stroke="#d98a34" strokeWidth={1} />
          </At>
        ),
        pose: (t: Tick) => ({ op: 0.74 + 0.26 * flicker(t, 2), scale: 0.95 + 0.09 * flicker(t, 5) }),
      },
      ...(brick.length
        ? [
            {
              id: "neon",
              x: mid - 8 * u,
              y: sign + 24 * u,
              node: (
                <At s={u * 1.15}>
                  <NeonNote />
                </At>
              ),
              pose: (t: Tick) => ({ op: t.playing ? 0.62 + 0.38 * pulse(t, 2, 1, 2.2) : 0.8 }),
            },
          ]
        : []),
    ],
  };
}

const SUGARLOAF = "M-200,0 C-176,-34 -150,-56 -118,-56 C-98,-56 -88,-42 -68,-40 C-58,-92 -40,-134 -12,-136 C18,-136 28,-74 50,-38 C74,-34 98,-16 120,0 Z";
const FAR_HILLS = "M-240,0 C-200,-22 -170,-40 -130,-38 C-96,-36 -80,-18 -44,-22 C-6,-28 20,-58 62,-56 C104,-54 126,-20 164,-18 C196,-16 220,-8 240,0 Z";

/** Copacabana at the end of the day: the sugarloaf, palms, the wave paving, bulbs strung overhead. */
function beach(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const sea = g - 58 * u;
  const xs = inner(r, 70 * u);
  const mid = middle(xs, w);
  const i = xs.indexOf(mid);
  // on a phone there's the one gap: the sun hangs in it, with the boat below
  const sun = xs.length > 2 ? xs[i - 1] : mid;
  const sunY = sea - (xs.length > 2 ? 52 : 86) * u;
  const loaf = xs.length > 2 ? xs[i + 1] : w * 0.76;
  const air = "#fbd2a4";
  const palms: [number, number][] = [
    [17 * u, 1],
    [w - 17 * u, -1],
  ];
  const k = 0.88 * u;
  const gulls = hang(r, 9 * u);
  return {
    sky: ["#b4d0df", "#fbd6a8"],
    floor: ["#e9cf9a", "#f6e8c6"],
    lights: [
      { x: w / 2, y: sea, rx: w * 0.8, ry: 96 * u, c: "#f49a80", op: 0.42 },
      { x: sun, y: sunY + 6 * u, rx: 320 * u, ry: 190 * u, c: "#ffdf9c", op: 0.95 },
      { x: sun, y: g + (h - g) * 0.4, rx: 260 * u, ry: Math.min(h - g, 90 * u), c: "#fff3d0", op: 0.7 },
    ],
    bunting: false,
    back: (
      <>
        <At x={mid + 60 * u} y={sea} s={[u * 1.7, u * 1.25]}>
          <Hills d={FAR_HILLS} c={far(C.dusk, air, 0.5)} seed="far" />
        </At>
        <At x={loaf} y={sea} s={u * 1.14}>
          <Hills d={SUGARLOAF} c={far(C.green, air, 0.22)} seed="loaf" />
        </At>
        {/* sea haze lying at the foot of the hills */}
        <Haze w={w} y0={sea - 54 * u} y1={sea} c="#fde0b8" to={0.66} />
        <rect x={-6} y={sea} width={w + 12} height={g - sea} fill="#b9d5d8" />
        <D d={rectPath(-6, sea, w + 12, g - sea)} c={C.sea} seed="sea" gap={7} angle={89} fill={0} line={false} />
        <Haze w={w} y0={sea} y1={sea + 30 * u} c="#fbd2a4" from={0.6} to={0} />
        <Line d={`M0,${sea} H${w}`} c={C.sea} seed="horizon" />
        {/* wet sand and the last thin sheet of foam */}
        <Shine d={crests(Array.from({ length: Math.ceil(w / (92 * u)) + 1 }, (_, j) => [j * 92 * u, g - 11 * u, 46 * u]))} w={2.4 * u} />
        <At x={-10} y={g - 6 * u} s={u}>
          <Promenade w={(w + 20) / u} deep={34} seed="rio" />
        </At>
        <Line
          d={drifts(Array.from({ length: Math.round((w * (h - g)) / 9500) }, (_, j) => [rand("sandx", j) * w, g + 40 * u + rand("sandy", j) * Math.max(10, h - g - 52 * u), (14 + 16 * rand("sandr", j)) * u]))}
          c={C.sand}
          seed="sand"
          w={1.2}
          op={0.7}
        />
        {/* on a phone the band stands in two rows, with beach between them */}
        {h - g > 200 * u && (
          <At x={mid - 16 * u} y={g + (h - g) * 0.4} s={u}>
            <Shells seed="rio" />
          </At>
        )}
        {palms.map(([x, dir]) => (
          <At key={dir} x={x} y={g + 6 * u} s={[k * dir, k]}>
            <At x={34} y={3}>
              <Pool rx={84} ry={11} c="#8c6a3c" op={0.5} />
            </At>
            <PalmTrunk seed="rio" />
          </At>
        ))}
        <Bulbs w={w} seed="rio" />
      </>
    ),
    parts: [
      {
        id: "sun",
        x: sun,
        y: sunY,
        node: (
          <>
            <Glow r={62 * u} seed="sun" />
            <D d={ellipsePath(0, 0, 31 * u, 31 * u)} c="#f2a744" seed="sun" gap={4} fill={0.78} w={1.7} />
          </>
        ),
        // it sinks a little as the tune goes on, and comes up again
        pose: (t) => ({ y: 14 * u * Math.sin(t.beat * 0.02), scale: 1 + 0.03 * t.energy }),
      },
      ...(xs.length > 2 ? [0, 1] : [0]).map((n) => ({
        id: `streak${n}`,
        // one lies across the sun; the other is far off, over the open sea
        x: n ? w * 0.47 : sun + 14 * u,
        y: n ? sea - 142 * u : sunY + 13 * u,
        node: (
          <At s={[u * (n ? 0.8 : 0.72), u * (n ? 0.8 : 0.62)]}>
            <Streak seed={`rio${n}`} c={n ? "#f6d3bf" : "#f7b28e"} fill={0.9} />
          </At>
        ),
        pose: (t: Tick) => ({ x: (n ? 34 : 12) * u * sway(t, 72 + n * 14, n * 0.4), op: 0.9 }),
      })),
      {
        id: "glitter",
        x: sun,
        y: sea + 5 * u,
        node: <Shine d={glitter(38 * u, 72 * u, 9, "rio")} c="#fff3c4" w={2.6 * u} />,
        pose: (t) => ({ x: 3 * u * sway(t, 3.1), op: 0.62 + 0.24 * sway(t, 2.3) + 0.14 * t.energy }),
      },
      {
        id: "boat",
        x: mid,
        y: sea + 13 * u,
        node: (
          <At s={u * 1.05}>
            <Sailboat seed="rio" />
          </At>
        ),
        // tacking along the bay, and nodding on the swell
        pose: (t) => ({ x: 17 * u * sway(t, 58), rot: 2.2 * sway(t, 4.8), y: 1.6 * u * sway(t, 3.7) }),
      },
      ...[0, 1].map((k2) => ({
        id: `surf${k2}`,
        x: 0,
        y: sea + (k2 ? 38 : 20) * u,
        node: <Shine d={crests(Array.from({ length: Math.ceil(w / (120 * u)) + 1 }, (_, j) => [(j * 120 + k2 * 60 - 10) * u, (rand("surf", j + k2 * 20) - 0.5) * 8 * u, (k2 ? 15 : 10) * u]))} w={k2 ? 2 : 1.5} />,
        pose: (t: Tick) => ({ x: (k2 ? -1 : 1) * 16 * u * sway(t, 7 + k2 * 2, k2 / 3), op: 0.6 + 0.3 * sway(t, 5, k2 / 2) }),
      })),
      ...(gulls === null
        ? []
        : [
            {
              id: "gulls",
              x: w * 0.5,
              y: gulls,
              node: <path d={birds([[-34 * u, 4 * u, 11 * u], [-8 * u, -5 * u, 9 * u], [21 * u, 3 * u, 7 * u]])} fill="none" stroke="#6d6a78" strokeWidth={1.6} strokeLinecap="round" />,
              pose: (t: Tick) => ({ x: 60 * u * sway(t, 31), y: 5 * u * sway(t, 7), op: 0.75 }),
            },
          ]),
      ...palms.map(([x, dir]) => ({
        id: `palm${dir}`,
        x: x + 34 * k * dir,
        y: g + 6 * u - 208 * k,
        node: (
          <At s={[k * dir, k]}>
            <PalmCrown seed="rio" />
          </At>
        ),
        pose: (t: Tick) => ({ rot: 2.6 * sway(t, 6.4, dir > 0 ? 0 : 0.4) }),
      })),
      ...[0, 1].map((side) => ({
        id: `bulbs${side}`,
        x: 0,
        y: 0,
        node: <BulbGlow w={w} side={side} />,
        // the string blinks one way and then the other, a bar at a time
        pose: (t: Tick) => ({ op: t.playing ? (Math.floor(t.beat / 2) % 2 === side ? 1 : 0.35) : 0.7 }),
      })),
    ],
  };
}

function BulbGlow({ w, side }: { w: number; side: number }) {
  const n = Math.max(6, Math.round(w / 62));
  return (
    <>
      {Array.from({ length: n }, (_, i) => i)
        .filter((i) => i % 2 === side)
        .map((i) => {
          const [x, y] = bulbAt(i, n, w);
          return (
            <At key={i} x={x} y={y + 7}>
              <Pool rx={17} ry={17} c="#ffdf8c" op={0.8} />
            </At>
          );
        })}
    </>
  );
}

const LIGHTS = [C.pink, C.yellow, C.sea, C.purple];

/** A dance floor: a mirror ball throwing spots of light, speaker stacks, tiles that light on the beat. */
function disco(r: Room): Scene {
  const { w, h, ground: g, u, gaps } = r;
  const xs = inner(r, 60 * u);
  const ball = middle(xs, w);
  const by = 96 * u;
  const stacks = gaps.length > 3 ? [Math.max(40 * u, gaps[0]), Math.min(w - 40 * u, gaps[gaps.length - 1])] : [34 * u, w - 34 * u];
  const cols = Math.max(6, Math.round(w / (84 * u)));
  const depth = h - g;
  // the ball throws its spots in rings: bigger, and further apart, the further they've travelled
  const spots = (k: number) =>
    Array.from({ length: 7 }, (_, ring) => {
      const n = 8 + ring * 3;
      const far = (84 + ring * 74) * u;
      return Array.from({ length: n }, (_, i) => {
        if ((i + ring) % 3 !== k) return "";
        const a = ((i + (ring % 2) / 2) / n) * Math.PI * 2;
        const [x, y] = [ball + Math.cos(a) * far * 1.25, by + Math.sin(a) * far * 0.62];
        const s = (4.6 + ring * 1.25) * u;
        return x < 12 || x > w - 12 || y < 14 || y > g - 10 * u ? "" : ellipsePath(x, y, s * 1.3, s);
      }).join(" ");
    }).join(" ");
  const bands = Math.max(8, Math.round(w / (92 * u)));
  return {
    sky: ["#b797d3", "#edc9de"],
    floor: ["#c5a3cf", "#ecd3e6"],
    lights: [
      { x: 0, y: g * 0.5, rx: w * 0.26, ry: g * 0.9, c: "#7a55a6", op: 0.4 },
      { x: w, y: g * 0.5, rx: w * 0.26, ry: g * 0.9, c: "#7a55a6", op: 0.4 },
      { x: ball, y: by, rx: 300 * u, ry: 210 * u, c: "#fff0d2", op: 0.78 },
      { x: ball, y: g + Math.min(depth * 0.45, 60 * u), rx: w * 0.4, ry: Math.min(depth * 0.7, 70 * u), c: "#fff4e4", op: 0.8 },
    ],
    bunting: false,
    back: (
      <>
        {/* a curtain of light and dark down the wall */}
        <path d={Array.from({ length: bands }, (_, i) => rectPath((i * w) / bands, 0, w / bands / 2, g)).join(" ")} fill="#8d62b4" fillOpacity={0.1} />
        <At x={w / 2} y={g}>
          <Pool rx={w * 0.62} ry={12 * u} c="#6d4a92" op={0.42} />
        </At>
        <Line d={`M0,${g} H${w}`} c={C.purple} seed="floorline" w={2} />
        {stacks.map((x) => (
          <At key={x} x={x} y={g + 4} s={u}>
            <Pool rx={64} ry={9} c="#5f4384" op={0.55} />
            <Speakers seed="funk" />
          </At>
        ))}
      </>
    ),
    parts: [
      ...[0, 1, 2, 3].map((k) => ({
        id: `tiles${k}`,
        x: 0,
        y: g,
        node: <D d={tilePath(w, depth, cols, 3, (c, row) => (c + row * 2) % 4 === k)} c={LIGHTS[k]} seed={`tiles${k}`} gap={6} fill={0.62} w={1.1} rough={0.6} />,
        pose: (t: Tick) => ({ op: t.playing ? 0.26 + 0.6 * pulse(t, 4, k, 1.6) : 0.4 }),
      })),
      ...[0, 1].map((side) => ({
        id: `beams${side}`,
        x: ball,
        y: by,
        node: (
          <>
            {[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]
              .filter((_, i) => i % 2 === side)
              .map((k) => (
                <Beam key={k} y0={14 * u} y1={g - by} top={[k * 12 * u - 3 * u, k * 12 * u + 3 * u]} bottom={[k * w * 0.19 - 34 * u, k * w * 0.19 + 34 * u]} c={side ? "#ffeeb4" : "#fbd3e6"} seed={`funk${k}`} from={0.72} to={0.1} hatch={0} />
              ))}
          </>
        ),
        // they swing against one another, and trade the beat between them
        pose: (t: Tick) => ({ rot: (side ? -1 : 1) * 3.4 * sway(t, 9), op: t.playing ? 0.3 + 0.3 * t.energy + 0.35 * pulse(t, 4, side * 2, 1.8) : 0.5 }),
      })),
      ...LIGHTS.slice(0, 3).map((_, k) => ({
        id: `spots${k}`,
        x: 0,
        y: 0,
        node: <path d={spots(k)} fill={["#fff3f6", "#fff1b8", "#d9f1f6"][k]} />,
        pose: (t: Tick) => ({ x: 24 * u * sway(t, 11, k / 3), y: 7 * u * sway(t, 8, k / 3 + 0.25), op: t.playing ? 0.42 + 0.5 * pulse(t, 3, k, 2) : 0.66 }),
      })),
      {
        id: "ball",
        x: ball,
        y: 0,
        node: (
          <At y={by} s={u * 0.92}>
            <circle r={44} fill="#e6ecf7" />
            <MirrorBall up={120} seed="funk" />
          </At>
        ),
        pose: (t) => ({ rot: 1.6 * sway(t, 5) }),
      },
      {
        id: "glint",
        x: ball,
        y: by,
        node: <path d={twinkles([[-30 * u, -26 * u, 15 * u], [34 * u, 4 * u, 11 * u], [6 * u, 30 * u, 8 * u]])} fill="#fffdf0" stroke={C.yellow} strokeWidth={0.9} strokeLinejoin="round" />,
        pose: (t) => ({ op: t.playing ? 0.15 + 0.85 * pulse(t, 2, 1, 3) : 0.7, rot: 1.6 * sway(t, 5) }),
      },
      ...stacks.map((x, i) => ({
        id: `thump${i}`,
        x,
        y: g + 4,
        node: (
          <At s={u}>
            <Thump seed="funk" />
          </At>
        ),
        pose: (t: Tick) => ({ op: 0.75 * pulse(t, 2, 0, 4.4) }),
      })),
    ],
  };
}

const BALLOONS = [C.red, C.yellow, C.blue, C.green, C.pink];

/** A summer stage in the park: a rainbow, clouds, balloons, and confetti when the chorus lands. */
function park(r: Room): Scene {
  const { w, h, ground: g, u, gaps } = r;
  const xs = inner(r, 40 * u);
  const arch = Math.min(w * 0.44, g * 0.94);
  const air = "#dcebf0";
  const cloudAt: [number, number, number][] = [
    [0.17, 0.46, 0.92],
    [0.52, 0.31, 0.7],
    [0.87, 0.42, 1],
  ];
  const paper = (k: number) =>
    Array.from({ length: Math.round((w * g) / 16000) }, (_, i) => {
      const x = rand("confx", i + k * 57) * w;
      const y = rand("confy", i + k * 91) * g;
      const a = rand("confa", i + k * 13) * 7;
      const s = 7 * u + 3;
      return `M${(x - a).toFixed(1)},${y.toFixed(1)} l${s.toFixed(1)},${(a - 3.5).toFixed(1)} l${(a * 0.4).toFixed(1)},${(s * 0.62).toFixed(1)} l${(-s).toFixed(1)},${(3.5 - a).toFixed(1)} Z`;
    }).join(" ");
  // a hill line, w across: its height (in u) at each of eight points along it
  const hill = (ys: number[]) => {
    const step = w / (ys.length - 1);
    const at = (i: number) => `${(i * step).toFixed(1)},${(g - ys[i] * u).toFixed(1)}`;
    return `M-8,${g + 3} L${at(0)} ${ys
      .slice(1)
      .map((y, i) => `C${((i + 0.5) * step).toFixed(1)},${(g - ys[i] * u).toFixed(1)} ${((i + 0.5) * step).toFixed(1)},${(g - y * u).toFixed(1)} ${at(i + 1)}`)
      .join(" ")} L${w + 8},${g + 3} Z`;
  };
  const trees: [number, number, string][] = [
    [Math.max(26 * u, gaps[0]), 0.98, C.green],
    [Math.min(w - 26 * u, gaps[gaps.length - 1]), 1.06, C.leaf],
  ];
  // flowers grow in the gaps, where nobody's standing on them or their names
  const beds = (k: number) =>
    petals(gaps.flatMap((x, i) => Array.from({ length: 3 }, (_, j): [number, number, number] => [x + (rand("bedx", i * 9 + j + k * 40) - 0.5) * 74 * u, g + 16 * u + rand("bedy", i * 7 + j + k * 31) * Math.min(h - g - 30 * u, 66 * u), (2.5 + rand("bedr", i + j + k)) * u])));
  return {
    sky: ["#a9d1ea", "#f7f0d8"],
    floor: ["#c6d99b", "#e4edc8"],
    lights: [
      { x: w * 0.12, y: g * 0.3, rx: 280 * u, ry: 200 * u, c: "#fff6c9", op: 0.9 },
      { x: w * 0.5, y: g + (h - g) * 0.45, rx: w * 0.5, ry: Math.min(h - g, 74 * u), c: "#f8f7cd", op: 0.8 },
    ],
    bunting: true,
    back: (
      <>
        <At x={w / 2} y={g} op={0.86}>
          <Rainbow r={arch} seed="pop" />
        </At>
        <D d={hill([46, 62, 40, 58, 74, 48, 66, 52])} c={far(C.sea, air, 0.42)} seed="blue hills" gap={9} fill={0.5} w={1.1} />
        <D d={hill([22, 34, 44, 24, 30, 48, 36, 26])} c={far(C.green, air, 0.3)} seed="far meadow" gap={8} fill={0.5} w={1.3} />
        {[0.13, 0.3, 0.63, 0.7, 0.9].map((fx, i) => (
          <At key={fx} x={fx * w} y={g - (28 + 8 * rand("copse", i)) * u} s={u * (0.34 + 0.12 * rand("copse", i + 9))} op={0.8}>
            <RoundTree seed={`far${i % 2}`} c={far(C.green, air, 0.25)} />
          </At>
        ))}
        <D d={hill([12, 16, 6, 14, 5, 12, 20, 14])} c={C.green} seed="meadow" gap={7} fill={0.44} w={1.6} />
        {trees.map(([x, s, c], i) => (
          <At key={x} x={x} y={g + 6 * u} s={u * s}>
            <Pool rx={40} ry={7} c="#6f8a48" op={0.6} />
            <RoundTree seed={`near${i}`} c={c} />
          </At>
        ))}
        <Line d={tufts(Array.from({ length: Math.round((w * (h - g)) / 14000) }, (_, i) => [rand("tuftx", i) * w, g + (0.12 + 0.8 * rand("tufty", i)) * (h - g), 9 * u + 2]))} c={C.green} seed="grass" w={1.3} op={0.6} />
        {[C.red, "#fffdf6", C.purple].map((c, k) => (
          <path key={c} d={beds(k)} fill={c} fillOpacity={0.85} stroke={far(c, "#2c2a35", 0.3)} strokeOpacity={0.5} strokeWidth={0.5} />
        ))}
      </>
    ),
    parts: [
      {
        id: "sun",
        x: w * 0.12,
        y: g * 0.41,
        node: (
          <At s={u * 0.86}>
            <Glow r={58} seed="popsun" hatch={false} />
            <Sun seed="pop" />
          </At>
        ),
        pose: (t) => ({ rot: 7 * sway(t, 24), scale: 1 + 0.05 * pulse(t, 2, 0, 2) }),
      },
      ...cloudAt.map(([fx, fy, s], i) => ({
        id: `cloud${i}`,
        x: fx * w,
        y: fy * g,
        node: (
          <At s={u * s}>
            <path d="M-58,18 C-74,16 -72,-6 -54,-7 C-52,-26 -26,-31 -17,-18 C-8,-38 24,-36 27,-15 C42,-24 60,-11 53,3 C70,4 69,20 54,19 C20,23 -24,22 -58,18 Z" fill="#fffef8" />
            <Cloud seed={`pop${i}`} fill={0} c="#a9bccb" />
          </At>
        ),
        pose: (t: Tick) => ({ x: 26 * u * sway(t, 46, i / 3) }),
      })),
      ...xs.map((x, i) => ({
        id: `balloon${i}`,
        x,
        y: g - (22 + 34 * rand("balloon", i)) * u,
        node: (
          <At s={u}>
            <Line d={`M0,0 C5,14 -4,24 1,${40 + 34 * rand("balloon", i)}`} c="#8b8793" seed={`tail${i}`} w={1.1} />
            <Balloon c={BALLOONS[i % BALLOONS.length]} seed={`pop${i}`} />
          </At>
        ),
        pose: (t: Tick) => ({ rot: 4 * sway(t, 5.2, i * 0.37), y: -5 * u * pulse(t, 2, i % 2, 2.4) }),
      })),
      ...[0, 1].flatMap((k) =>
        // each sheet of confetti falls a stage's height and comes round again, one behind the other
        [0, 1].map((half) => ({
          id: `confetti${k}${half}`,
          x: 0,
          y: 0,
          node: <D d={paper(k)} c={k ? C.red : C.yellow} seed={`conf${k}`} gap={2.6} fill={0.7} w={0.9} rough={0.5} />,
          pose: (t: Tick) => ({
            y: (mod((t.playing ? t.beat : 0) / (k ? 11 : 8), 1) + half - 1) * g,
            x: 8 * u * sway(t, 3.4, k / 2),
            op: t.playing ? Math.min(0.85, Math.max(0, (t.energy - 0.68) * 6)) : 0,
          }),
        })),
      ),
    ],
  };
}

const FRONTS: [string, string][] = [
  [C.pink, C.green],
  [C.yellow, C.sea],
  [C.sea, C.red],
  [C.green, C.purple],
];

/** Mardi Gras colours: purple, green and gold. */
const BEADS = [C.plum, C.gold, C.green];

/** A street in the French Quarter: iron galleries, hanging ferns, gas lamps lit for the parade. */
function quarter(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const s = (g / 330) * 0.93;
  const wide = 232 * s;
  const n = Math.ceil(w / wide / 2) * 2 + 1;
  const xs = inner(r, 30 * u);
  const lit = alternate(xs, w);
  const posts = xs.length < 3 ? [20 * u, w - 20 * u] : xs.filter((_, i) => lit(i));
  const lamp = Math.min(1.12 * u, (g / 200) * 0.86);
  const houses = Array.from({ length: n }, (_, i) => i - (n - 1) / 2);
  const deep = h - g;
  // who's home: a window here, a pair of doors there
  const PANES = [rectPath(-78, -272, 38, 76), rectPath(39, -128, 40, 128), rectPath(40, -272, 38, 76), rectPath(-79, -128, 40, 128)];
  return {
    sky: ["#aebfdd", "#fcdcb4"],
    floor: ["#d3c5ae", "#ece2cf"],
    lights: [
      ...posts.flatMap((x) => [
        { x, y: g + 8 * u - 166 * lamp, rx: 190 * u, ry: 150 * u, c: "#ffe3a0", op: 0.75 },
        { x, y: g + Math.min(deep * 0.35, 40 * u), rx: 170 * u, ry: Math.min(deep * 0.6, 50 * u), c: "#fff0c2", op: 0.9 },
      ]),
    ],
    bunting: true,
    back: (
      <>
        {/* the street behind the band sits back in the evening air, paler toward the pavement */}
        <g opacity={0.9}>
          {houses.map((k) => {
            const [front, shutters] = FRONTS[mod(k, FRONTS.length)];
            return (
              <At key={k} x={w / 2 + k * wide} y={g} s={s}>
                <Townhouse c={front} shutters={shutters} seed={`nola${mod(k, FRONTS.length)}`} />
              </At>
            );
          })}
        </g>
        <Haze w={w} y0={g - 230 * s} y1={g} c="#fdeccb" from={0} to={0.52} />
        {houses.map((k) =>
          [0, 1, 2, 3, 4, 5].map((j) => (
            <At key={`${k}${j}`} x={w / 2 + k * wide + (-102 + j * 34) * s} y={g - 186 * s} s={s}>
              <Beads w={34} sag={13 + 5 * rand("beads", j + k * 7)} c={BEADS[mod(j + k, 3)]} />
            </At>
          )),
        )}
        <At y={g}>
          <Line d={setts(w, deep, "nola", u)} c={C.stone} seed="setts" w={1.2} op={0.7} />
        </At>
        {/* the kerb */}
        <D d={rectPath(-6, g - 1, w + 12, 9 * u)} c={C.stone} seed="banquette" gap={5} fill={0.4} w={1.5} />
        {posts.map((x) => (
          <At key={x} x={x} y={g + 8 * u} s={lamp}>
            <Pool rx={34} ry={6} c="#6f5f4a" op={0.5} />
            <GasLamp seed="nola" />
          </At>
        ))}
      </>
    ),
    parts: [
      ...[0, 1].map((side) => ({
        id: `home${side}`,
        x: 0,
        y: g,
        node: (
          <>
            {houses.map((k) => (
              <At key={k} x={w / 2 + k * wide} s={s}>
                <path d={PANES[mod(k + side * 2, 4)]} fill="#ffd98a" fillOpacity={0.75} />
                <At x={mod(k + side * 2, 4) % 3 === 0 ? -59 : 59} y={mod(k + side * 2, 4) % 2 ? -66 : -234}>
                  <Pool rx={52} ry={66} c="#ffdf9a" op={0.6} />
                </At>
              </At>
            ))}
          </>
        ),
        // the party moves from room to room
        pose: (t: Tick) => ({ op: 0.6 + 0.28 * sway(t, 15, side / 2) + 0.12 * pulse(t, 2, side) }),
      })),
      ...posts.map((x, i) => ({
        id: `gas${i}`,
        x,
        y: g + 8 * u - 166 * lamp,
        node: <Glow r={46 * lamp} seed="gas" />,
        pose: (t: Tick) => ({ op: 0.6 + 0.2 * flicker(t, i) + 0.2 * pulse(t, 4), scale: 1 + 0.05 * flicker(t, i + 3) }),
      })),
      ...Array.from({ length: n - 1 }, (_, i) => i - (n - 1) / 2 + 0.5)
        .map((k) => w / 2 + k * wide)
        .filter((x) => x > 14 && x < w - 14 && !posts.some((p) => Math.abs(p - x) < 34 * u))
        .map((x, i) => ({
          id: `fern${i}`,
          x,
          y: g - 146 * s,
          node: (
            <At s={s}>
              <Fern seed="nola" />
            </At>
          ),
          pose: (t: Tick) => ({ rot: 3 * sway(t, 4.4, i * 0.3) + 4 * pulse(t, 4, 1, 2) }),
        })),
    ],
  };
}

/** A loft in the afternoon: one long window, and the city lighting up a few windows at a time. */
function loft(r: Room): Scene {
  const { w, h, ground: g, u, gaps } = r;
  const pane = 44 * u;
  const cols = Math.max(5, Math.floor((w * 0.9) / pane));
  const sill = g - 46 * u;
  // its head stays under the line that names the section and the chord
  const rows = Math.max(2, Math.min(4, Math.floor((sill - HEADER) / (46 * u))));
  const block = 420 * u;
  const n = Math.ceil((cols * pane) / block);
  const top = sill - rows * 46 * u;
  const roofs = Array.from({ length: n }, (_, i) => w / 2 + (i - (n - 1) / 2) * block);
  const half = (cols * pane) / 2;
  const deep = h - g;
  const air = "#fbe8cf";
  // what's out of the window is cut off by its frame
  const outside = (children: ReactNode) => (
    <svg x={w / 2 - half} y={top} width={half * 2} height={sill - top} overflow="hidden">
      <At x={half - w / 2} y={-top}>
        {children}
      </At>
    </svg>
  );
  return {
    sky: ["#ddd8ca", "#efe7d6"],
    floor: ["#d9c5a0", "#efe2c8"],
    lights: [
      { x: w / 2, y: (top + sill) / 2, rx: w * 0.7, ry: g * 0.72, c: "#fff8e2", op: 0.85 },
      { x: w * 0.56, y: g + Math.min(deep * 0.45, 70 * u), rx: w * 0.5, ry: Math.min(deep * 0.7, 80 * u), c: "#fff3cb", op: 0.85 },
    ],
    bunting: false,
    back: (
      <>
        {outside(
          <>
            <rect x={0} y={top} width={w} height={sill - top} fill="#cfe2e8" />
            <Haze w={w} y0={top} y1={sill} c="#fde6c4" from={0} to={0.95} />
            {roofs.concat(w / 2 + ((n + 1) / 2) * block).map((x) => (
              <At key={x} x={x - block / 2} y={sill} s={[u, u * 0.92]}>
                <Skyline seed="loft" c={far(C.dusk, air, 0.55)} />
              </At>
            ))}
            <Haze w={w} y0={sill - 120 * u} y1={sill} c={air} from={0} to={0.75} />
            {roofs.map((x) => (
              <At key={x} x={x} y={sill} s={u}>
                <Rooftops seed="loft" />
              </At>
            ))}
          </>,
        )}
        <At x={w / 2} y={sill} s={u}>
          <LoftWindow cols={cols} rows={rows} seed="loft" />
        </At>
        <At y={g}>
          <At x={w / 2}>
            <Pool rx={w * 0.62} ry={11 * u} c="#9a7f54" op={0.36} />
          </At>
          <Boards w={w} deep={deep} seed="loft" />
        </At>
        {[gaps[0], gaps[gaps.length - 1]].map((x, i) => (
          <At key={x} x={i ? Math.min(x, w - 26 * u) : Math.max(x, 26 * u)} y={g + 13 * u} s={u}>
            <Pool rx={34} ry={7} c="#8a6f46" op={0.55} />
            <Plant kind={i ? 1 : 0} seed="loft" />
          </At>
        ))}
      </>
    ),
    parts: [
      ...LIT_WINDOWS.map((d, k) => ({
        id: `lit${k}`,
        x: 0,
        y: 0,
        node: outside(
          roofs.map((x) => (
            <At key={x} x={x} y={sill} s={u}>
              <D d={d} c={C.yellow} seed={`lit${k}`} gap={2.6} fill={0.85} w={1} />
            </At>
          )),
        ),
        // the additive process: one more set of lights every bar, and then all but the first go out
        pose: (t: Tick) => ({ op: !t.playing ? (k ? 0 : 0.8) : Math.floor(t.beat / t.perBar) % 4 >= k ? 0.95 : 0 }),
      })),
      {
        id: "flock",
        x: 0,
        y: 0,
        node: outside(<path d={birds([[w * 0.415, top + 32 * u, 6 * u], [w * 0.415 + 15 * u, top + 26 * u, 5 * u], [w * 0.415 + 27 * u, top + 35 * u, 6 * u], [w * 0.415 + 41 * u, top + 28 * u, 5 * u]])} fill="none" stroke="#7b7886" strokeWidth={1.4} strokeLinecap="round" />),
        pose: (t) => ({ op: 0.8, y: 3 * u * sway(t, 5) }),
      },
      {
        id: "sunpatch",
        x: 0,
        y: g + 6 * u,
        node: (
          <>
            {gaps.map((x) =>
              [0, 1].map((k) => (
                <path key={`${x}${k}`} d={`M${x - 46 * u + k * 48 * u},0 h${40 * u} l${26 * u},${Math.min(deep * 0.66, 84 * u)} h${-46 * u} Z`} fill="#fff6cf" fillOpacity={0.85} />
              )),
            )}
          </>
        ),
        pose: (t) => ({ x: 34 * u * sway(t, 90), op: 0.6 + 0.3 * t.energy }),
      },
      {
        id: "shafts",
        x: 0,
        y: 0,
        node: (
          <>
            {gaps.map((x) => (
              <Beam key={x} y0={top} y1={g + 16 * u} top={[x - 92 * u, x - 44 * u]} bottom={[x - 40 * u, x + 26 * u]} c="#fffbe6" seed="loft" from={0.55} to={0.12} hatch={0} />
            ))}
          </>
        ),
        // clouds cross the sun now and then
        pose: (t) => ({ x: 34 * u * sway(t, 90), op: 0.62 + 0.24 * sway(t, 26) }),
      },
    ],
  };
}

/** A music room with tall windows, columns, a tiled floor and a chandelier of real candles. */
function hall(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const xs = inner(r, 50 * u);
  const mid = middle(xs, w);
  const even = alternate(xs, w);
  // wide enough, the chandelier hangs over a looking glass with windows to its sides; a phone has
  // one window, and candles on the wall
  const grand = xs.length > 2 && w > 640 * u;
  const s = Math.min(u, (g - 36 * u) / 262);
  const drop = 52 * u;
  const n = Math.max(3, Math.round(w / (190 * u)));
  const windows = grand ? xs.filter((_, i) => !even(i)) : [mid];
  const columns = [...(grand ? xs.filter((x, i) => even(i) && x !== mid) : []), ...(grand && xs.length > 4 ? [] : [24 * u, w - 24 * u])];
  const over = overhead(r, 60 * u);
  const step = r.gaps.length > 1 ? r.gaps[1] - r.gaps[0] : 200;
  const dado = g - 38 * u;
  const head = HEADER + 12 * u;
  const sconces = grand ? null : hang(r, 20 * u);
  const deep = h - g;
  return {
    sky: ["#ead5a6", "#f7ecd2"],
    floor: ["#dccba4", "#f1e7d0"],
    lights: [
      { x: 0, y: 0, rx: w * 0.3, ry: g, c: "#b98a4c", op: 0.34 },
      { x: w, y: 0, rx: w * 0.3, ry: g, c: "#b98a4c", op: 0.34 },
      ...(grand ? [{ x: mid, y: drop + 24 * u, rx: 290 * u, ry: 190 * u, c: "#fff3c4", op: 0.9 }] : over.map((x) => ({ x, y: (sconces ?? 90) - 14 * u, rx: 96 * u, ry: 80 * u, c: "#fff1bd", op: 0.85 }))),
      ...windows.map((x) => ({ x: x + 18 * u, y: g + Math.min(deep * 0.4, 52 * u), rx: 130 * u, ry: Math.min(deep * 0.6, 48 * u), c: "#fffdf0", op: 0.9 })),
    ],
    bunting: false,
    back: (
      <>
        {over.map((x, i) => (
          <At key={x} x={x} y={dado - 5 * u}>
            <Panel w={Math.max(60, step * 0.58)} h={dado - head} seed={`hall${i % 2}`} />
          </At>
        ))}
        <D d={rectPath(-8, dado, w + 16, g - dado)} c={C.stone} seed="dado" gap={8} angle={89} fill={0.2} line={false} />
        <Line d={`M0,${dado} H${w} M0,${dado + 5 * u} H${w} M0,${g - 7 * u} H${w}`} c={C.stone} seed="rail" op={0.8} />
        {windows.map((x) => (
          <At key={x} x={x} y={dado} s={s * 1.06}>
            <path d="M-42,0 V-168 C-42,-224 42,-224 42,-168 V0 Z" fill="#e6f1ec" />
            <ArchWindow seed="hall" />
          </At>
        ))}
        {grand && (
          <At x={mid} y={dado - 58 * u} s={u}>
            <LookingGlass seed="hall" />
          </At>
        )}
        <At y={g}>
          <D d={tilePath(w, deep, Math.max(6, Math.round(w / (88 * u))), 3, (c, row) => (c + row) % 2 === 0)} c="#b8a27a" seed="marble" gap={6} fill={0.34} w={1.1} rough={0.6} />
          {windows.map((x) => (
            // the sun comes in, and lies across the marble
            <path key={x} d={`M${x - 30 * u},4 h${27 * u} l${20 * u},${Math.min(deep * 0.6, 62 * u)} h${-32 * u} Z M${x + 3 * u},4 h${27 * u} l${26 * u},${Math.min(deep * 0.6, 62 * u)} h${-32 * u} Z`} fill="#fffbe2" fillOpacity={0.42} />
          ))}
          <At x={w / 2}>
            <Pool rx={w * 0.62} ry={11 * u} c="#94773f" op={0.34} />
          </At>
        </At>
        <Line d={`M0,${g} H${w}`} c={C.stone} seed="skirting" w={1.8} />
        {columns.map((x) => (
          <At key={x} x={x} y={g + 6 * u} s={[u * 0.95, (g + 8 * u) / 318]}>
            <Pool rx={40} ry={7} c="#8a6f3c" op={0.5} />
            <path d="M-17,-18 C-14,-120 -14,-210 -15,-290 H15 C14,-210 14,-120 17,-18 Z" fill="#f6eedb" />
            <Column seed="hall" />
            <path d="M8,-20 C6,-120 6,-210 7,-288 H15 C14,-210 14,-120 17,-20 Z" fill="#9c8557" fillOpacity={0.25} />
          </At>
        ))}
        {sconces !== null &&
          over.map((x) => (
            <At key={x} x={x} y={sconces} s={u}>
              <Sconce seed="hall" />
            </At>
          ))}
        {Array.from({ length: n }, (_, i) => (
          <At key={i} x={(i * w) / n} y={4}>
            <Swag w={w / n} c={C.purple} seed="hall" />
          </At>
        ))}
      </>
    ),
    parts: grand
      ? [
          {
            id: "chandelier",
            x: mid,
            y: 0,
            node: (
              <At s={u}>
                <Chandelier drop={drop / u} seed="hall" />
              </At>
            ),
            pose: (t) => ({ rot: 0.7 * sway(t, 6) }),
          },
          ...[0, 1].map((k) => ({
            id: `flames${k}`,
            x: mid,
            y: 0,
            node: (
              <At s={u}>
                {CANDLES.filter((_, i) => i % 2 === k).map((x) => (
                  <At key={x} x={x} y={drop / u + 2}>
                    <Pool rx={26} ry={26} c="#ffdc84" op={0.85} />
                  </At>
                ))}
                <path d={flames(CANDLES.filter((_, i) => i % 2 === k).map((x) => [x, drop / u + 9]))} fill="#ffc95c" stroke="#d98a34" strokeWidth={0.9} />
              </At>
            ),
            pose: (t: Tick) => ({ rot: 0.7 * sway(t, 6), op: 0.72 + 0.28 * flicker(t, k) }),
          })),
        ]
      : sconces === null
        ? []
        : [0, 1].map((k) => ({
            id: `flames${k}`,
            x: 0,
            y: sconces,
            node: (
              <>
                {over.map((x) => (
                  <At key={x} x={x + (k ? 13 : -13) * u} y={-19 * u} s={u}>
                    <At y={-7}>
                      <Pool rx={24} ry={24} c="#ffdc84" op={0.85} />
                    </At>
                    <path d={flames([[0, 0]])} fill="#ffc95c" stroke="#d98a34" strokeWidth={0.9} />
                  </At>
                ))}
              </>
            ),
            pose: (t: Tick) => ({ op: 0.72 + 0.28 * flicker(t, k) }),
          })),
  };
}

const RIDGE = "M-300,0 C-260,-26 -226,-60 -186,-62 C-150,-64 -132,-30 -96,-34 C-60,-40 -44,-92 -4,-94 C36,-96 56,-42 92,-40 C126,-38 146,-66 184,-62 C226,-58 262,-22 300,0 Z";

/** On a jetty over a lake at night: the moon breathing, stars coming and going, fireflies in the reeds. */
function lake(r: Room): Scene {
  const { w, h, ground: g, u, gaps } = r;
  const shore = g - 64 * u;
  const xs = inner(r, 60 * u);
  const i = xs.indexOf(middle(xs, w));
  const moon = xs.length > 2 ? xs[i + 1] : w * 0.7;
  const my = Math.max(g * 0.4, HEADER + 36 * u);
  const air = "#cfc6e6";
  const sky = (k: number) =>
    twinkles(
      Array.from({ length: Math.max(6, Math.round(w / 74)) }, (_, j) => [rand("starx", j + k * 41) * w, (0.05 + 0.34 * rand("stary", j + k * 23)) * g, (2.6 + 4.2 * rand("starr", j + k * 11)) * u + 1]),
    );
  const m = Math.ceil(w / (440 * u)) + 1;
  const deep = h - g;
  // posts along the edge of the boards, one to a gap
  const posts = gaps.map((x) => Math.min(w - 12 * u, Math.max(12 * u, x)));
  const lit = xs.length > 2 ? posts[gaps.indexOf(xs[i - 1])] : posts[0];
  return {
    sky: ["#8f99cf", "#dccfea"],
    floor: ["#a897b2", "#d0c2d6"],
    lights: [
      { x: moon, y: my, rx: 300 * u, ry: 210 * u, c: "#fbf3cc", op: 0.72 },
      { x: moon, y: g + Math.min(deep * 0.4, 54 * u), rx: 220 * u, ry: Math.min(deep * 0.6, 56 * u), c: "#f3ead8", op: 0.6 },
      { x: lit, y: g + Math.min(deep * 0.3, 32 * u), rx: 120 * u, ry: Math.min(deep * 0.5, 40 * u), c: "#ffdf9c", op: 0.85 },
      { x: 0, y: 0, rx: w * 0.4, ry: g * 0.8, c: "#6f78b8", op: 0.4 },
    ],
    bunting: false,
    back: (
      <>
        {Array.from({ length: m }, (_, j) => (
          <At key={j} x={(j - 0.35) * 440 * u} y={shore} s={[u * 1.1, u * 1.24]}>
            <Hills d={RIDGE} c={far(C.purple, air, 0.5)} seed="far ridge" gap={10} />
          </At>
        ))}
        <Haze w={w} y0={shore - 92 * u} y1={shore} c="#e6dbee" to={0.7} />
        {Array.from({ length: m }, (_, j) => (
          <At key={j} x={(j + 0.1) * 440 * u} y={shore} s={[u, u * 0.62]}>
            <Hills d={RIDGE} c={far(C.purple, air, 0.12)} seed="ridge" gap={9} />
          </At>
        ))}
        <At y={shore + 2 * u}>
          <D d={pines(w, 34 * u, "lake")} c={far(C.pine, C.dusk, 0.35)} seed="pines" gap={5} angle={86} fill={0.62} w={1.1} rough={0.6} />
        </At>
        {/* the lake, with the wood standing on its head in it */}
        <rect x={-6} y={shore} width={w + 12} height={g - shore + 4} fill="#b3bbdf" />
        <Haze w={w} y0={shore} y1={shore + 26 * u} c="#7f8bb4" from={0.6} to={0} />
        <D d={rectPath(-6, shore, w + 12, g - shore + 4)} c={C.dusk} seed="lake" gap={10} angle={89} fill={0} line={false} />
        <Line d={`M0,${shore} H${w}`} c={C.dusk} seed="shore" w={1.6} />
        <At y={g}>
          <Boards w={w} deep={deep} seed="jetty" c="#8b7a95" />
          <At x={w / 2} y={-2}>
            <Pool rx={w * 0.62} ry={9 * u} c="#5a5488" op={0.4} />
          </At>
        </At>
        {/* rope slung from post to post */}
        <Line d={posts.slice(1).map((x, j) => `M${posts[j]},${g - 26 * u} Q${(x + posts[j]) / 2},${g + 6 * u} ${x},${g - 26 * u}`).join(" ")} c="#a58f74" seed="rope" w={2} />
        {[posts[0], posts[posts.length - 1]].map((x, j) => (
          // on the far side of the last post, or tucked in beside it where the stage ends
          <At key={j} x={x + (j ? (w - x > 70 * u ? 34 : -16) : x > 70 * u ? -34 : 16) * u} y={g + 2 * u} s={u * 0.95}>
            <Reeds seed={`lake${j}`} />
          </At>
        ))}
        {posts.map((x, j) => (
          <At key={j} x={x} y={g + 8 * u} s={u}>
            <Pool rx={20} ry={5} c="#544a6e" op={0.5} />
            <Post seed="lake" />
          </At>
        ))}
        <At x={lit} y={g - 82 * u} s={u}>
          <Line d="M0,48 V-2 q0,-7 8,-7 h4" c={C.iron} seed="crook" w={2.4} />
          <At x={14} y={-9}>
            <Lantern seed="lake" />
          </At>
        </At>
      </>
    ),
    parts: [
      ...[0, 1, 2].map((k) => ({
        id: `stars${k}`,
        x: 0,
        y: 0,
        node: <path d={sky(k)} fill="#fff6cf" stroke="#e2cd8a" strokeWidth={0.6} strokeLinejoin="round" />,
        pose: (t: Tick) => ({ op: 0.64 + 0.34 * sway(t, 6 + k * 1.7, k / 3) }),
      })),
      {
        id: "shooting",
        x: w * 0.42,
        y: g * 0.12,
        node: (
          <At s={u}>
            <path d="M0,0 L-54,-20 L-1,-3 Z" fill="#fff8dc" opacity={0.8} />
            <circle r={2.4} fill="#fffdf0" />
          </At>
        ),
        // once in a while, and gone before you've pointed at it
        pose: (t) => {
          const k = mod(t.sec, 23) / 0.9;
          return k >= 1 ? { op: 0 } : { x: 120 * u * k, y: 44 * u * k, op: Math.sin(k * Math.PI) };
        },
      },
      {
        id: "moonglow",
        x: moon,
        y: my,
        node: <Glow r={70 * u} seed="moon" c="#f3e6b0" />,
        // it breathes in and out over four bars
        pose: (t) => ({ scale: 1 + 0.1 * (t.playing ? Math.sin((t.beat / (t.perBar * 4)) * Math.PI * 2) : sway(t, 11)), op: 0.65 + 0.35 * t.energy }),
      },
      {
        id: "moon",
        x: moon,
        y: my,
        node: (
          <At s={u}>
            <circle r={29} fill="#fbf0c4" />
            <D d={ellipsePath(0, 0, 29, 29)} c="#dcc47c" seed="moon" gap={6} fill={0} w={1.6} />
            <Line d="M-10,-8 a5,4 0 1,1 -1,1 M8,6 a7,6 0 1,1 -1,1 M4,-15 a3,3 0 1,1 -1,1" c="#c7ab62" seed="craters" w={1.1} />
          </At>
        ),
        pose: () => ({}),
      },
      {
        id: "moonpath",
        x: moon,
        y: shore + 5 * u,
        node: <Shine d={glitter(52 * u, 60 * u, 11, "lake")} c="#fff8d0" w={2.4 * u} />,
        pose: (t) => ({ x: 3 * u * sway(t, 5.3), op: 0.6 + 0.22 * sway(t, 3.7) + 0.15 * t.energy }),
      },
      ...[0, 1].map((k) => ({
        id: `ripple${k}`,
        x: 0,
        y: shore + (k ? 46 : 24) * u,
        node: <Shine d={crests(Array.from({ length: Math.ceil(w / (150 * u)) + 1 }, (_, j) => [(j * 150 + k * 70) * u, (rand("rip", j + k * 9) - 0.5) * 10 * u, (k ? 19 : 13) * u]))} w={1.6} />,
        pose: (t: Tick) => ({ x: (k ? -1 : 1) * 14 * u * sway(t, 11, k / 3), op: 0.6 }),
      })),
      ...[0, 1].map((k) => ({
        id: `mist${k}`,
        x: w * (k ? 0.76 : 0.24),
        y: shore + 3 * u,
        node: <Pool rx={w * 0.3} ry={15 * u} c="#f6f0fb" op={0.85} />,
        pose: (t: Tick) => ({ x: 52 * u * sway(t, 41 + k * 12, k / 2), op: 0.72 + 0.2 * sway(t, 19, k / 3) }),
      })),
      {
        id: "lantern",
        x: lit + 14 * u,
        y: g - 69 * u,
        node: <Glow r={40 * u} seed="lantern" hatch={false} />,
        pose: (t) => ({ op: 0.74 + 0.24 * flicker(t, 1) }),
      },
      ...xs.map((x, k) => ({
        id: `firefly${k}`,
        x,
        y: g - 74 * u,
        node: (
          <>
            {[0, 1, 2].map((j) => (
              <At key={j} x={(rand("ffx", j + k * 7) - 0.5) * 70 * u} y={(rand("ffy", j + k * 5) - 0.5) * 84 * u} s={u}>
                <Pool rx={11} ry={11} c="#ffe98a" op={0.9} />
                <circle r={2.3} fill="#fff7c4" stroke="#dfae3c" strokeWidth={0.9} />
              </At>
            ))}
          </>
        ),
        pose: (t: Tick) => ({ x: 15 * u * sway(t, 8.5, k * 0.31), y: 10 * u * sway(t, 5.8, k * 0.47), op: 0.45 + 0.5 * (0.5 + 0.5 * sway(t, 3.9, k * 0.53)) }),
      })),
    ],
  };
}

/** An open field under the wires. The sky is grey until the band builds, and then the sun comes up. */
function field(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const hz = g - 30 * u;
  const xs = inner(r, 30 * u);
  const tree = xs[xs.length - 1] ?? w * 0.8;
  const air = "#dcd2cf";
  // pylons walk off toward the horizon, right to left
  const line = xs.length > 2 ? xs.slice(0, -1).reverse() : [w * 0.5, w * 0.16];
  const tall = Math.min(u * 1.16, (hz - HEADER - 8 * u) / 182);
  const pylons = line.map((x, i) => ({ x, s: tall * 0.78 ** i }));
  const wires = [
    ...pylons.slice(1).flatMap((b, i) => {
      const a = pylons[i];
      return [-1, 1].map((side) => {
        const [x1, y1, x2, y2] = [a.x + side * 46 * a.s, hz + 8 * a.s - 142 * a.s, b.x + side * 46 * b.s, hz + 8 * b.s - 142 * b.s];
        return `M${x1},${y1} Q${(x1 + x2) / 2},${(y1 + y2) / 2 + 26 * u} ${x2},${y2}`;
      });
    }),
    ...[-1, 1].map((side) => `M${pylons[0].x + side * 46 * pylons[0].s},${hz + 8 * pylons[0].s - 142 * pylons[0].s} Q${(pylons[0].x + w) / 2},${hz - 70 * u} ${w + 10},${hz - 190 * u - side * 8}`),
  ].join(" ");
  const last = pylons[pylons.length - 1];
  const flock = hang(r, 12 * u);
  const R = Math.max(w * 0.62, g);
  return {
    sky: ["#a9b2cd", "#eedccb"],
    floor: ["#c6c18c", "#e6e1bb"],
    lights: [
      { x: w / 2, y: hz, rx: w * 0.6, ry: g * 0.5, c: "#fbe3c0", op: 0.75 },
      { x: 0, y: 0, rx: w * 0.5, ry: g * 0.6, c: "#8792b8", op: 0.35 },
      { x: w / 2, y: g + (h - g) * 0.3, rx: w * 0.45, ry: Math.min(h - g, 60 * u), c: "#f6edc0", op: 0.75 },
    ],
    bunting: false,
    back: (
      <>
        <D d={`M-6,${g + 2} V${hz - 40 * u} C${w * 0.12},${hz - 66 * u} ${w * 0.2},${hz - 20 * u} ${w * 0.415},${hz - 34 * u} C${w * 0.52},${hz - 62 * u} ${w * 0.62},${hz - 24 * u} ${w * 0.76},${hz - 44 * u} C${w * 0.88},${hz - 72 * u} ${w * 0.95},${hz - 50 * u} ${w + 6},${hz - 38 * u} V${g + 2} Z`} c={far("#8f98a8", air, 0.45)} seed="far downs" gap={10} fill={0.45} w={1.1} />
        <Haze w={w} y0={hz - 56 * u} y1={hz + 6 * u} c="#f3e4d0" to={0.6} />
        <D d={`M-6,${g + 2} V${hz - 6 * u} C${w * 0.14},${hz - 40 * u} ${w * 0.3},${hz - 26 * u} ${w * 0.46},${hz - 2 * u} C${w * 0.62},${hz - 22 * u} ${w * 0.8},${hz - 34 * u} ${w + 6},${hz - 10 * u} V${g + 2} Z`} c="#a3a878" seed="downs" gap={8} fill={0.55} w={1.6} />
        <Line d={wires} c="#7f7b88" seed="wires" w={1.1} op={0.85} />
        {pylons.map((p) => (
          <At key={p.x} x={p.x} y={hz + 8 * p.s} s={p.s}>
            <Pylon seed="field" />
          </At>
        ))}
        <Line d={`M${last.x - 46 * last.s},${hz + 8 * last.s - 142 * last.s} Q${last.x / 2},${hz - 60 * u} -10,${hz - 58 * u}`} c="#7f7b88" seed="wireoff" w={1} op={0.7} />
        <At x={tree} y={g + 4 * u} s={u * 1.2}>
          <Pool rx={48} ry={7} c="#6f6c3c" op={0.55} />
          <LoneTree seed="field" />
        </At>
      </>
    ),
    parts: [
      {
        id: "dawn",
        x: w / 2,
        y: hz + 6 * u,
        node: (
          // only the half above the horizon
          <svg x={-w} y={-g} width={w * 2} height={g} overflow="hidden">
            <At x={w} y={g}>
              <Pool rx={w * 0.62} ry={g * 0.86} c="#ffcf8c" op={0.95} />
              <Rays r={R} c="#fff0c4" op={0.75} />
              <Pool rx={w * 0.34} ry={g * 0.46} c="#f79a5c" op={0.75} />
              <D d={ellipsePath(0, 0, 46 * u, 46 * u)} c="#f0a24e" seed="dawn" gap={6} fill={0.55} w={1.6} />
            </At>
          </svg>
        ),
        pose: (t) => ({ op: t.playing ? 0.12 + 0.88 * Math.max(0, Math.min(1, (t.energy - 0.3) / 0.6)) : 0.35, scale: 0.72 + 0.28 * t.energy }),
      },
      ...[0, 1, 2].map((k) => ({
        id: `cloud${k}`,
        x: [0.2, 0.56, 0.86][k] * w,
        y: [0.35, 0.27, 0.42][k] * g,
        node: (
          <At s={[u * [1.5, 1.2, 1.35][k], u * 0.7]}>
            {/* lit from underneath, where the sun is */}
            <At y={9} s={[0.62, 1]}>
              <Streak seed={`under${k}`} c="#f6cfb4" fill={0.9} />
            </At>
            <Cloud seed={`field${k}`} c={["#9ea5c0", "#a8abc2", "#b3abbf"][k]} fill={0.62} />
          </At>
        ),
        pose: (t: Tick) => ({ x: 44 * u * sway(t, 64, k / 3), op: 0.9 }),
      })),
      ...pylons.map((p, i) => ({
        id: `beacon${i}`,
        x: p.x,
        y: hz + 8 * p.s - 191 * p.s,
        node: (
          <At s={p.s}>
            <Pool rx={17} ry={17} c="#ff6a55" op={0.9} />
            <circle r={2.8} fill="#e0483c" />
          </At>
        ),
        // slow red lights down the line, one after another
        pose: (t: Tick) => ({ op: t.playing ? 0.25 + 0.75 * pulse(t, 4, i, 1.2) : 0.55 + 0.4 * sway(t, 4, -i / 5) }),
      })),
      ...(flock === null
        ? []
        : [
            {
              id: "flock",
              x: w * 0.4,
              y: flock,
              node: <path d={birds(Array.from({ length: 9 }, (_, j) => [(j - 4) * 15 * u + (rand("bx", j) - 0.5) * 9 * u, Math.abs(j - 4) * 4 * u - 8 * u + (rand("by", j) - 0.5) * 5 * u, (4.4 + 1.6 * rand("br", j)) * u]))} fill="none" stroke="#6d6a78" strokeWidth={1.4} strokeLinecap="round" />,
              pose: (t: Tick) => ({ x: 0.18 * w * sway(t, 47), y: 4 * u * sway(t, 8), op: 0.8 }),
            },
          ]),
      ...[0, 1].map((k) => ({
        id: `grass${k}`,
        x: 0,
        y: g + (k ? 13 : 4) * u,
        node: <path d={longGrass(w, (k ? 25 : 17) * u, `field${k}`, (k ? 11 : 6) * u)} fill="none" stroke={k ? "#8f9560" : "#a9ad78"} strokeWidth={k ? 1.5 : 1.2} strokeLinecap="round" />,
        // wind in it, one row after the other
        pose: (t: Tick) => ({ x: (2.5 + k) * u * sway(t, 3.6, k * 0.2), op: 0.85 }),
      })),
    ],
  };
}

const SCENES: Record<StyleId, (r: Room) => Scene> = {
  swing: club,
  bossa: beach,
  funk: disco,
  pop: park,
  neworleans: quarter,
  minimal: loft,
  baroque: hall,
  ambient: lake,
  postrock: field,
};

/** The stage for a style, laid out for the room there is. */
export const sceneFor = (style: StyleId, room: Room): Scene => SCENES[style](room);

/** A quiet moment: for a first paint, for anyone who asked for less motion, and for pictures. */
export const STILL: Tick = { beat: 0, perBar: 4, playing: false, sec: 0, energy: 0.5 };

/**
 * What a shadow on each stage's floor is drawn in: the floor's own colour, a good deal darker. The
 * players' shadows use it (--stage-shade), so they stand on this floor and not on some other paper.
 */
export const SHADE: Record<StyleId, string> = {
  swing: "#a87d55",
  bossa: "#c09a5c",
  funk: "#9d7fb0",
  pop: "#93a866",
  neworleans: "#a3917e",
  minimal: "#b09a76",
  baroque: "#b39d73",
  ambient: "#75698c",
  postrock: "#99955f",
};

/** A stage as one still drawing, for a picture of it (the link cards). */
export function SceneStill({ style, room }: { style: StyleId; room: Room }) {
  const scene = sceneFor(style, room);
  const { w, h, ground } = room;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
      <WashSvg sky={scene.sky} floor={scene.floor} lights={scene.lights} w={w} h={h} ground={ground} />
      {scene.back}
      {scene.parts.map((p) => {
        const { x = 0, y = 0, rot, scale, op } = p.pose(STILL);
        return (
          <At key={p.id} x={p.x + x} y={p.y + y} rot={rot} s={scale} op={op}>
            {p.node}
          </At>
        );
      })}
    </svg>
  );
}

/**
 * The room behind a band: `per` players to a row, `slot` px each, their feet at `feet`. The gaps
 * between them carry on out to the edges of the stage, so a trio has scenery at its sides.
 */
export function roomFor(w: number, h: number, feet: number, slot: number, per: number, gutter = 8): Room {
  const step = slot + gutter;
  const ground = Math.round(feet - slot * 0.2);
  const first = w / 2 + (per % 2 ? 0.5 : 0) * step;
  const gaps: number[] = [];
  for (let k = -12; k <= 12; k++) {
    const x = Math.round(first + k * step);
    // an edge gap counts while at least a sliver of it shows
    if (x > -step * 0.12 && x < w + step * 0.12) gaps.push(x);
  }
  return { w, h, ground, u: Math.round(Math.max(0.5, Math.min(1.1, ground / 310)) * 100) / 100, gaps, heads: Math.round(feet - slot * 0.875) };
}
