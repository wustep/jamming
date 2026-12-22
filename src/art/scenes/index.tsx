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
import {
  ArchWindow, At, Balloon, Boards, Bricks, Bulbs, C, CANDLES, Chandelier, Cloud, Column, D, Drape, Fern, GasLamp, Glow, Hills, Line, LIT_WINDOWS, LightCone,
  LoftWindow, LoneTree, MirrorBall, NeonNote, PalmCrown, PalmTrunk, Pendant, Promenade, Pylon, Rainbow, Rooftops, Shells, Speakers, Swag, Thump, Townhouse,
  bulbAt, crests, flames, rand, tilePath, tufts, twinkles,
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
  /** CSS colours: the wall or sky (top, bottom), and the floor. */
  sky: [string, string];
  floor: string;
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
  const drop = 96 * u;
  return {
    sky: ["#ecd5c1", "#f3e5cd"],
    floor: "#e9d3b2",
    bunting: false,
    back: (
      <>
        {brick.map((x) => (
          <At key={x} x={x} y={g * 0.5} s={u}>
            <Bricks seed={`club${Math.round(x)}`} cols={4} rows={7} />
          </At>
        ))}
        <Line d={`M0,${g - 34 * u} H${w}`} c={C.wood} seed="dado" w={1.4} op={0.7} />
        <At y={g}>
          <Boards w={w} deep={h - g} seed="club" />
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
        node: <LightCone y={drop + 30 * u} reach={g - drop - 22 * u} spread={128 * u} seed="club" />,
        pose: (t: Tick) => ({ op: 0.34 + 0.22 * t.energy + 0.12 * pulse(t, t.perBar) }),
      })),
      ...(brick.length
        ? [
            {
              id: "neon",
              x: mid - 8 * u,
              y: g * 0.5 + 22 * u,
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
  const sun = xs.length > 2 ? xs[i - 1] : w * 0.3;
  const loaf = xs.length > 2 ? xs[i + 1] : w * 0.68;
  const palms: [number, number][] = [
    [17 * u, 1],
    [w - 17 * u, -1],
  ];
  const k = 0.88 * u;
  return {
    sky: ["#d9e6e6", "#fbe3c2"],
    floor: "#f0dfb8",
    bunting: false,
    back: (
      <>
        <At x={mid + 40 * u} y={sea} s={u * 1.2} op={0.6}>
          <Hills d={FAR_HILLS} c={C.dusk} seed="far" />
        </At>
        <At x={loaf} y={sea} s={u * 1.14}>
          <Hills d={SUGARLOAF} c={C.green} seed="loaf" />
        </At>
        <D d={rectPath(-6, sea, w + 12, g - sea)} c={C.sea} seed="sea" gap={7} angle={89} fill={0.42} line={false} />
        <Line d={`M0,${sea} H${w}`} c={C.sea} seed="horizon" />
        <At x={-10} y={g - 6 * u} s={u}>
          <Promenade w={(w + 20) / u} deep={34} seed="rio" />
        </At>
        {/* on a phone the band stands in two rows, with beach between them */}
        {h - g > 200 * u && (
          <At x={mid - 16 * u} y={g + (h - g) * 0.4} s={u}>
            <Shells seed="rio" />
          </At>
        )}
        {palms.map(([x, dir]) => (
          <At key={dir} x={x} y={g + 6 * u} s={[k * dir, k]}>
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
        y: sea - 52 * u,
        node: (
          <>
            <Glow r={62 * u} seed="sun" />
            <D d={ellipsePath(0, 0, 30 * u, 30 * u)} c={C.yellow} seed="sun" gap={4} fill={0.6} w={1.7} />
          </>
        ),
        // it sinks a little as the tune goes on, and comes up again
        pose: (t) => ({ y: 14 * u * Math.sin(t.beat * 0.02), scale: 1 + 0.03 * t.energy }),
      },
      ...[0, 1].map((k2) => ({
        id: `surf${k2}`,
        x: 0,
        y: sea + (k2 ? 40 : 18) * u,
        node: <Line d={crests(Array.from({ length: Math.ceil(w / (120 * u)) + 1 }, (_, j) => [(j * 120 + k2 * 60 - 10) * u, (rand("surf", j + k2 * 20) - 0.5) * 8 * u, 13 * u]))} c="#ffffff" seed={`surf${k2}`} w={2} />,
        pose: (t: Tick) => ({ x: (k2 ? -1 : 1) * 16 * u * sway(t, 7 + k2 * 2, k2 / 3), op: 0.55 + 0.3 * sway(t, 5, k2 / 2) }),
      })),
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
        pose: (t: Tick) => ({ op: t.playing ? (Math.floor(t.beat / 2) % 2 === side ? 0.9 : 0.35) : 0.6 }),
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
          return <circle key={i} cx={x} cy={y + 7} r={9} fill={C.yellow} opacity={0.42} />;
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
  const stacks = gaps.length > 3 ? [Math.max(40 * u, gaps[0]), Math.min(w - 40 * u, gaps[gaps.length - 1])] : [34 * u, w - 34 * u];
  const cols = Math.max(6, Math.round(w / (84 * u)));
  const depth = h - g;
  const spots = (k: number) => {
    const n = Math.max(5, Math.round(w / (150 * u)));
    return Array.from({ length: n }, (_, i) => {
      const x = ((i + 0.2 + rand("spotx", i + k * 31) * 0.7) / n) * w;
      const y = g * (0.24 + 0.62 * rand("spoty", i + k * 17));
      const s = (9 + 7 * rand("spots", i + k * 7)) * u;
      return ellipsePath(x, y, s * 1.25, s);
    }).join(" ");
  };
  return {
    sky: ["#e2cfe6", "#f2dfe2"],
    floor: "#ead9e4",
    bunting: false,
    back: (
      <>
        <Line d={`M0,${g} H${w}`} c={C.purple} seed="floorline" w={2} />
        {stacks.map((x) => (
          <At key={x} x={x} y={g + 4} s={u}>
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
        node: <D d={tilePath(w, depth, cols, 3, (c, row) => (c + row * 2) % 4 === k)} c={LIGHTS[k]} seed={`tiles${k}`} gap={6} fill={0.5} w={1.1} rough={0.6} />,
        pose: (t: Tick) => ({ op: t.playing ? 0.24 + 0.5 * pulse(t, 4, k, 1.6) : 0.34 }),
      })),
      ...LIGHTS.slice(0, 3).map((c, k) => ({
        id: `spots${k}`,
        x: 0,
        y: 0,
        node: <D d={spots(k)} c={c} seed={`spots${k}`} gap={4} fill={0.55} line={false} />,
        pose: (t: Tick) => ({ x: 26 * u * sway(t, 9, k / 3), y: 10 * u * sway(t, 7, k / 3 + 0.25), op: t.playing ? 0.42 + 0.5 * pulse(t, 3, k, 2) : 0.55 }),
      })),
      {
        id: "ball",
        x: ball,
        y: 0,
        node: (
          <At y={96 * u} s={u * 0.92}>
            <MirrorBall up={120} seed="funk" />
          </At>
        ),
        pose: (t) => ({ rot: 1.6 * sway(t, 5) }),
      },
      {
        id: "glint",
        x: ball,
        y: 96 * u,
        node: <D d={twinkles([[-30 * u, -26 * u, 12 * u], [34 * u, 4 * u, 9 * u], [6 * u, 30 * u, 7 * u]])} c={C.yellow} seed="glint" gap={2.4} fill={0.9} w={1} />,
        pose: (t) => ({ op: t.playing ? 0.15 + 0.85 * pulse(t, 2, 1, 3) : 0.6, rot: 1.6 * sway(t, 5) }),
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
  const { w, h, ground: g, u } = r;
  const xs = inner(r, 40 * u);
  const arch = Math.min(w * 0.44, g * 0.94);
  const cloudAt: [number, number, number][] = [
    [0.12, 0.42, 0.9],
    [0.5, 0.3, 0.7],
    [0.86, 0.46, 1],
  ];
  const paper = (k: number) =>
    Array.from({ length: Math.round((w * g) / 16000) }, (_, i) => {
      const x = rand("confx", i + k * 57) * w;
      const y = rand("confy", i + k * 91) * g;
      const a = rand("confa", i + k * 13) * 7;
      const s = 7 * u + 3;
      return `M${(x - a).toFixed(1)},${y.toFixed(1)} l${s.toFixed(1)},${(a - 3.5).toFixed(1)} l${(a * 0.4).toFixed(1)},${(s * 0.62).toFixed(1)} l${(-s).toFixed(1)},${(3.5 - a).toFixed(1)} Z`;
    }).join(" ");
  return {
    sky: ["#cfe2ee", "#f3efdf"],
    floor: "#dbe5bd",
    bunting: true,
    back: (
      <>
        <At x={w / 2} y={g} op={0.8}>
          <Rainbow r={arch} seed="pop" />
        </At>
        <D d={`M-6,${g + 2} C${w * 0.1},${g - 30 * u} ${w * 0.24},${g - 34 * u} ${w * 0.38},${g - 8 * u} C${w * 0.54},${g - 26 * u} ${w * 0.7},${g - 40 * u} ${w * 0.84},${g - 14 * u} C${w * 0.92},${g - 20 * u} ${w * 0.97},${g - 18 * u} ${w + 6},${g - 12 * u} V${g + 2} Z`} c={C.green} seed="meadow" gap={7} fill={0.42} w={1.6} />
        <Line d={tufts(Array.from({ length: Math.round((w * (h - g)) / 9000) }, (_, i) => [rand("tuftx", i) * w, g + (0.15 + 0.75 * rand("tufty", i)) * (h - g), 11 * u + 2]))} c={C.green} seed="grass" w={1.4} op={0.7} />
      </>
    ),
    parts: [
      ...cloudAt.map(([fx, fy, s], i) => ({
        id: `cloud${i}`,
        x: fx * w,
        y: fy * g,
        node: (
          <At s={u * s}>
            <Cloud seed={`pop${i}`} fill={0.16} c="#a9bccb" />
          </At>
        ),
        pose: (t: Tick) => ({ x: 30 * u * sway(t, 46, i / 3) }),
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
  return {
    sky: ["#d8dfe9", "#f6e4cf"],
    floor: "#e5dccb",
    bunting: true,
    back: (
      <>
        <g opacity={0.72}>
          {Array.from({ length: n }, (_, i) => {
            const k = i - (n - 1) / 2;
            const [front, shutters] = FRONTS[mod(k, FRONTS.length)];
            return (
              <At key={k} x={w / 2 + k * wide} y={g} s={s}>
                <Townhouse c={front} shutters={shutters} seed={`nola${mod(k, FRONTS.length)}`} />
              </At>
            );
          })}
        </g>
        <Line d={`M0,${g} H${w} M0,${g + 9 * u} H${w}`} c={C.stone} seed="banquette" w={1.8} />
        <Line d={Array.from({ length: Math.round((w * (h - g)) / 2600) }, (_, i) => `M${rand("setx", i) * w},${g + 14 * u + rand("sety", i) * (h - g)} q${8 * u},${-8 * u} ${17 * u},0`).join(" ")} c={C.stone} seed="setts" w={1.2} op={0.8} />
        {posts.map((x) => (
          <At key={x} x={x} y={g + 8 * u} s={lamp}>
            <GasLamp seed="nola" />
          </At>
        ))}
      </>
    ),
    parts: [
      ...posts.map((x, i) => ({
        id: `gas${i}`,
        x,
        y: g + 8 * u - 166 * lamp,
        node: <Glow r={40 * lamp} seed="gas" />,
        pose: (t: Tick) => ({ op: 0.5 + 0.2 * flicker(t, i) + 0.25 * pulse(t, 4), scale: 1 + 0.05 * flicker(t, i + 3) }),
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
  const { w, h, ground: g, u } = r;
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
  // what's out of the window is cut off by its frame
  const outside = (children: ReactNode) => (
    <svg x={w / 2 - half} y={top} width={half * 2} height={sill - top} overflow="hidden">
      <At x={half - w / 2} y={-top}>
        {children}
      </At>
    </svg>
  );
  return {
    sky: ["#ebe8dd", "#f1ecdf"],
    floor: "#e8dcc4",
    bunting: false,
    back: (
      <>
        <D d={rectPath(w / 2 - half, top, half * 2, sill - top)} c={C.sea} seed="day" gap={11} angle={-30} fill={0.24} line={false} />
        {outside(
          roofs.map((x) => (
            <At key={x} x={x} y={sill} s={u}>
              <Rooftops seed="loft" />
            </At>
          )),
        )}
        <At x={w / 2} y={sill} s={u}>
          <LoftWindow cols={cols} rows={rows} seed="loft" />
        </At>
        <At y={g}>
          <Boards w={w} deep={h - g} seed="loft" />
        </At>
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
        id: "sunpatch",
        x: 0,
        y: g + 6 * u,
        node: (
          <D
            d={r.gaps.map((x) => [0, 1].map((k) => `M${x - 46 * u + k * 48 * u},0 h${40 * u} l${22 * u},${(h - g) * 0.6} h${-46 * u} Z`).join(" ")).join(" ")}
            c={C.yellow}
            seed="sunpatch"
            gap={6}
            fill={0.34}
            line={false}
          />
        ),
        pose: (t) => ({ x: 34 * u * sway(t, 90), op: 0.5 + 0.3 * t.energy }),
      },
    ],
  };
}

/** A music room with tall windows, columns, a tiled floor and a chandelier of real candles. */
function hall(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const xs = inner(r, 50 * u);
  const mid = middle(xs, w);
  const glazed = alternate(xs, w);
  const s = Math.min(u, (g - 36 * u) / 262);
  const drop = 52 * u;
  const n = Math.max(3, Math.round(w / (190 * u)));
  const columns = [...xs.filter((_, i) => !glazed(i)), ...(xs.length < 3 ? [24 * u, w - 24 * u] : [])];
  const windows = xs.filter((_, i) => glazed(i));
  return {
    sky: ["#f0e2c0", "#f6ecd6"],
    floor: "#ece0c8",
    bunting: false,
    back: (
      <>
        <Line d={`M0,${g - 26 * u} H${w} M0,${g - 32 * u} H${w}`} c={C.stone} seed="rail" op={0.8} />
        {windows.map((x) => (
          <At key={x} x={x} y={g - 32 * u} s={s * 1.06}>
            <ArchWindow seed="hall" />
          </At>
        ))}
        <At y={g}>
          <D d={tilePath(w, h - g, Math.max(6, Math.round(w / (88 * u))), 3, (c, row) => (c + row) % 2 === 0)} c={C.stone} seed="marble" gap={6} fill={0.3} w={1.1} rough={0.6} />
        </At>
        <Line d={`M0,${g} H${w}`} c={C.stone} seed="skirting" w={1.8} />
        {columns.map((x) => (
          <At key={x} x={x} y={g + 6 * u} s={[u * 0.95, (g + 8 * u) / 318]}>
            <Column seed="hall" />
          </At>
        ))}
        {Array.from({ length: n }, (_, i) => (
          <At key={i} x={(i * w) / n} y={4}>
            <Swag w={w / n} c={C.purple} seed="hall" />
          </At>
        ))}
      </>
    ),
    parts: [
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
              <circle key={x} cx={x} cy={drop / u + 2} r={15} fill={C.yellow} opacity={0.3} />
            ))}
            <D d={flames(CANDLES.filter((_, i) => i % 2 === k).map((x) => [x, drop / u + 9]))} c={C.yellow} seed={`flames${k}`} gap={2.2} fill={0.9} w={1} />
          </At>
        ),
        pose: (t: Tick) => ({ rot: 0.7 * sway(t, 6), op: 0.72 + 0.28 * flicker(t, k) }),
      })),
    ],
  };
}

const RIDGE = "M-300,0 C-260,-26 -226,-60 -186,-62 C-150,-64 -132,-30 -96,-34 C-60,-40 -44,-92 -4,-94 C36,-96 56,-42 92,-40 C126,-38 146,-66 184,-62 C226,-58 262,-22 300,0 Z";

/** Beside a lake at night: the moon breathing, stars coming and going, fireflies in the reeds. */
function lake(r: Room): Scene {
  const { w, h, ground: g, u } = r;
  const shore = g - 26 * u;
  const xs = inner(r, 60 * u);
  const i = xs.indexOf(middle(xs, w));
  const moon = xs.length > 2 ? xs[i + 1] : w * 0.7;
  const sky = (k: number) =>
    twinkles(
      Array.from({ length: Math.max(6, Math.round(w / 80)) }, (_, j) => [rand("starx", j + k * 41) * w, (0.06 + 0.56 * rand("stary", j + k * 23)) * g, (3.4 + 4.6 * rand("starr", j + k * 11)) * u + 1]),
    );
  const m = Math.ceil(w / (440 * u)) + 1;
  return {
    sky: ["#bfc3e0", "#dcd5ea"],
    floor: "#c9d3e6",
    bunting: false,
    back: (
      <>
        {Array.from({ length: m }, (_, j) => (
          <At key={j} x={(j + 0.1) * 440 * u} y={shore} s={u}>
            <Hills d={RIDGE} c={C.purple} seed="ridge" gap={9} />
          </At>
        ))}
        <Line d={`M0,${shore} H${w}`} c={C.dusk} seed="shore" w={1.8} />
        <D d={rectPath(-6, shore, w + 12, h - shore + 6)} c={C.dusk} seed="lake" gap={11} angle={89} fill={0} line={false} />
        <Line
          d={xs.map((x, j) => [-16, -7, 3, 12, 20].map((dx, k) => `M${x + dx * u},${g + 12 * u} q${(k - 2) * 2 * u},${-22 * u} ${(k - 2) * 5 * u},${(-46 - 18 * rand("reed", j * 5 + k)) * u}`).join(" ")).join(" ")}
          c={C.green}
          seed="reeds"
          w={1.8}
          op={0.75}
        />
      </>
    ),
    parts: [
      {
        id: "moonglow",
        x: moon,
        y: g * 0.42,
        node: <Glow r={66 * u} seed="moon" c="#efe3b4" />,
        // it breathes in and out over four bars
        pose: (t) => ({ scale: 1 + 0.1 * (t.playing ? Math.sin((t.beat / (t.perBar * 4)) * Math.PI * 2) : sway(t, 11)), op: 0.65 + 0.35 * t.energy }),
      },
      {
        id: "moon",
        x: moon,
        y: g * 0.42,
        node: (
          <At s={u}>
            <D d={ellipsePath(0, 0, 29, 29)} c="#e7d48f" seed="moon" gap={5} fill={0.6} w={1.7} />
            <Line d="M-10,-8 a5,4 0 1,1 -1,1 M8,6 a7,6 0 1,1 -1,1 M4,-15 a3,3 0 1,1 -1,1" c="#c7ab62" seed="craters" w={1.1} />
          </At>
        ),
        pose: () => ({}),
      },
      ...[0, 1, 2].map((k) => ({
        id: `stars${k}`,
        x: 0,
        y: 0,
        node: <D d={sky(k)} c="#f4e3a0" seed={`stars${k}`} gap={2} fill={0.9} w={0.9} rough={0.4} />,
        pose: (t: Tick) => ({ op: 0.62 + 0.36 * sway(t, 6 + k * 1.7, k / 3) }),
      })),
      ...[0, 1].map((k) => ({
        id: `ripple${k}`,
        x: 0,
        y: shore + (k ? 34 : 14) * u,
        node: <Line d={crests(Array.from({ length: Math.ceil(w / (150 * u)) + 1 }, (_, j) => [(j * 150 + k * 70) * u, (rand("rip", j + k * 9) - 0.5) * 10 * u, 17 * u]))} c="#ffffff" seed={`ripple${k}`} w={1.8} />,
        pose: (t: Tick) => ({ x: (k ? -1 : 1) * 14 * u * sway(t, 11, k / 3), op: 0.6 }),
      })),
      ...xs.map((x, k) => ({
        id: `firefly${k}`,
        x,
        y: g - 74 * u,
        node: (
          <>
            {[0, 1, 2].map((j) => {
              const fx = (rand("ffx", j + k * 7) - 0.5) * 70 * u;
              const fy = (rand("ffy", j + k * 5) - 0.5) * 84 * u;
              return (
                <g key={j}>
                  <circle cx={fx} cy={fy} r={8 * u} fill="#f6df8a" opacity={0.42} />
                  <circle cx={fx} cy={fy} r={2.6 * u} fill="#dfae3c" />
                </g>
              );
            })}
          </>
        ),
        pose: (t: Tick) => ({ x: 15 * u * sway(t, 8.5, k * 0.31), y: 10 * u * sway(t, 5.8, k * 0.47), op: 0.4 + 0.5 * (0.5 + 0.5 * sway(t, 3.9, k * 0.53)) }),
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
  // pylons walk off toward the horizon, right to left
  const line = xs.length > 2 ? xs.slice(0, -1).reverse() : [w * 0.5, w * 0.16];
  const pylons = line.map((x, i) => ({ x, s: u * 1.16 * 0.78 ** i }));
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
  return {
    sky: ["#d3d6e0", "#ebe4da"],
    floor: "#dfddb9",
    bunting: false,
    back: (
      <>
        <D d={`M-6,${g + 2} V${hz - 6 * u} C${w * 0.14},${hz - 40 * u} ${w * 0.3},${hz - 26 * u} ${w * 0.46},${hz - 2 * u} C${w * 0.62},${hz - 22 * u} ${w * 0.8},${hz - 34 * u} ${w + 6},${hz - 10 * u} V${g + 2} Z`} c="#a3a878" seed="downs" gap={8} fill={0.5} w={1.6} />
        <Line d={wires} c="#8b8793" seed="wires" w={1.1} op={0.8} />
        {pylons.map((p) => (
          <At key={p.x} x={p.x} y={hz + 8 * p.s} s={p.s}>
            <Pylon seed="field" />
          </At>
        ))}
        <Line d={`M${last.x - 46 * last.s},${hz + 8 * last.s - 142 * last.s} Q${last.x / 2},${hz - 60 * u} -10,${hz - 58 * u}`} c="#8b8793" seed="wireoff" w={1} op={0.7} />
        <At x={tree} y={g + 4 * u} s={u * 1.2}>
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
              <ellipse rx={w * 0.52} ry={g * 0.62} fill="#f6c98a" opacity={0.34} />
              <ellipse rx={w * 0.36} ry={g * 0.42} fill="#f3b36c" opacity={0.36} />
              <D d={ellipsePath(0, 0, w * 0.3, g * 0.34)} c="#ee9d5e" seed="dawn" gap={9} fill={0} line={false} />
            </At>
          </svg>
        ),
        pose: (t) => ({ op: t.playing ? 0.12 + 0.88 * Math.max(0, Math.min(1, (t.energy - 0.3) / 0.6)) : 0.35, scale: 0.72 + 0.28 * t.energy }),
      },
      ...[0, 1, 2].map((k) => ({
        id: `cloud${k}`,
        x: [0.2, 0.55, 0.88][k] * w,
        y: [0.34, 0.27, 0.4][k] * g,
        node: (
          <At s={[u * [1.5, 1.2, 1.35][k], u * 0.7]}>
            <Cloud seed={`field${k}`} c="#a9adbf" fill={0.34} />
          </At>
        ),
        pose: (t: Tick) => ({ x: 44 * u * sway(t, 64, k / 3) }),
      })),
      {
        id: "grass",
        x: 0,
        y: g,
        node: <Line d={tufts(Array.from({ length: Math.round((w * (h - g)) / 5200) }, (_, j) => [rand("gx", j) * w, (0.08 + 0.8 * rand("gy", j)) * (h - g), 15 * u + 3]))} c="#8b9058" seed="grass" w={1.5} op={0.85} />,
        pose: (t) => ({ x: 3 * u * sway(t, 3.6) }),
      },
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

/** A stage as one still drawing, for a picture of it (the link cards). */
export function SceneStill({ style, room }: { style: StyleId; room: Room }) {
  const scene = sceneFor(style, room);
  const { w, h, ground } = room;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={scene.sky[0]} />
          <stop offset="1" stopColor={scene.sky[1]} />
        </linearGradient>
      </defs>
      <rect width={w} height={ground} fill="url(#sky)" />
      <rect y={ground} width={w} height={h - ground} fill={scene.floor} />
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
  return { w, h, ground, u: Math.round(Math.max(0.5, Math.min(1.1, ground / 310)) * 100) / 100, gaps };
}
