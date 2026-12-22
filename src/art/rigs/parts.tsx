// The small working parts of the instruments: tubing, rails, pads, screws. A crayon line this short
// only scribbles (a trumpet's three valves came out as a tangle), so these are drawn clean, like the
// animals' eyes, and the big bodies keep the wobbly line and the hatching.

import type { ReactNode, Ref } from "react";
import { mix } from "../sketch";

/** A length of tubing along `d`: its outline, the metal, and the light running down it. */
export function Tube({ d, w, ink, fill, shine = 0.75 }: { d: string; w: number; ink: string; fill: string; shine?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={ink} strokeWidth={w + 2.4} />
      <path d={d} stroke={fill} strokeWidth={w} />
      {shine > 0 && <path d={d} stroke={mix(fill, "#ffffff", 0.65)} strokeWidth={w * 0.28} strokeOpacity={shine} transform={`translate(${(-w * 0.12).toFixed(2)} ${(-w * 0.2).toFixed(2)})`} />}
    </g>
  );
}

/** A plain plate: a rail, a hoop, a ferrule. */
export function Plate({ x, y, w, h, r = 1, ink, fill, sw = 1.2 }: { x: number; y: number; w: number; h: number; r?: number; ink: string; fill: string; sw?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={ink} strokeWidth={sw} />;
}

/** A round pad or key cup, with a glint on it. */
export function Cup({ x, y, r, ink, fill, dot, at }: { x: number; y: number; r: number; ink: string; fill: string; dot?: boolean; at?: Ref<SVGCircleElement> }): ReactNode {
  return (
    <>
      <circle ref={at} cx={x} cy={y} r={r} fill={fill} stroke={ink} strokeWidth={1.1} />
      {dot && <path d={`M${x - r * 0.45} ${y - r * 0.15} a${r * 0.5} ${r * 0.5} 0 0 1 ${r * 0.5} ${-r * 0.4}`} stroke="#fffdf4" strokeWidth={0.9} fill="none" strokeLinecap="round" />}
    </>
  );
}
