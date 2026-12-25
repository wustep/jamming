import { useImperativeHandle, useRef, type Ref } from "react";
import { Glow, Pool } from "@/art/scenes/light";
import type { Landscape } from "@/art/scenes/lakeside";
import { At, Lantern, Line, Reeds, Sailboat, Shine, Streak, birds, drifts, rand, twinkles } from "@/art/scenes/props";

export type EveningHandle = { draw: (seconds: number, energy: number) => void };

/** The band's clock runs through the changes of movement, so the boat never
 * jumps back across the lake. The drawing stays put under reduced motion. */
export function Evening({ view, ref }: { view: Landscape; ref: Ref<EveningHandle> }) {
  const { w, h, u, sun, sky, radius, lake, ground } = view;
  const flock = useRef<SVGGElement>(null);
  const sail = useRef<SVGGElement>(null);
  const light = useRef<SVGGElement>(null);
  const glints = useRef<SVGGElement>(null);
  const flies = useRef<SVGGElement>(null);
  const inset = Math.min(w * 0.043, u * 66);
  const lanternScale = Math.min(u, w / 1020);

  useImperativeHandle(ref, () => ({
    draw(t, energy) {
      // A gust carries the flock through the valley. Turn back outside the frame.
      const flight = (t / 82 + 0.4) % 1;
      flock.current!.setAttribute("transform", `translate(${w * (flight * 1.6 - 0.24)} ${sky * (0.67 + 0.16 * Math.sin(t / 9))})`);
      sail.current!.setAttribute("transform", `translate(${w * 0.034 * Math.sin(t / 27)} ${1.6 * u * Math.sin(t * 1.8)}) rotate(${2 * Math.sin(t * 1.35)})`);
      light.current!.style.opacity = String(0.13 + energy * 0.59);
      glints.current!.style.opacity = String(0.62 + 0.28 * Math.sin(t * 1.3));
      glints.current!.setAttribute("transform", `translate(${4 * u * Math.sin(t / 2)} 0)`);
      const groups = flies.current!.children;
      for (let i = 0; i < groups.length; i++) {
        const group = groups[i];
        const phase = t * (0.33 + i * 0.06) + i * 4;
        group.setAttribute("transform", `translate(${u * 17 * Math.sin(phase)} ${u * 11 * Math.cos(phase * 1.4)})`);
        group.setAttribute("opacity", String(0.2 + (0.6 + energy * 0.2) * (0.5 + 0.5 * Math.sin(phase * 2.3))));
      }
    },
  }), [w, sky, u]);

  return (
    <svg aria-hidden width={w} height={h}>
      <At x={0.22 * w} y={sky * 0.88} s={u} op={0.25}>
        <Streak seed="peach" c="#ffb997" />
      </At>
      <At x={0.78 * w} y={sky * 0.76} s={u * 1.2} op={0.25}>
        <Streak seed="rose" c="#ff9786" />
      </At>
      <g ref={light} opacity={0.25}>
        <At x={sun} y={sky}>
          <Glow r={radius * 2.45} c="#ffcb79" seed="dusk" hatch={false} />
        </At>
        <At x={sun} y={lake + 4 * u}>
          <Pool rx={radius * 3.2} ry={radius * 1.3} c="#ffe9ad" op={0.85} />
        </At>
      </g>
      <g ref={flock} transform={`translate(${w * 0.4} ${sky * 0.67})`}>
        <At s={u} rot={-9}>
          <Line d={birds([[-33, -11, 7], [-16, 4, 10], [5, -6, 8], [21, -17, 5], [37, -19, 4]])} c="#413352" w={1.7} seed="swifts" />
        </At>
      </g>
      <At x={view.boat} y={lake + (ground - lake) * 0.21}>
        <g ref={sail}>
          <At s={u * 0.91}>
            <At s={[1, -0.56]} op={0.22}><Sailboat seed="distant" /></At>
            <Sailboat seed="distant" />
            <Shine d={drifts([[-17, 2, 19], [-11, 7, 8], [-8, 12, 12]])} c="#ffe4aa" w={1.4} />
          </At>
        </g>
      </At>
      <g ref={glints} opacity={0.8}>
        <At x={sun} y={lake} s={u}>
          <path fill="#fff5cd" d={twinkles([[-18, 11, 5], [22, 27, 4], [6, 46, 6], [43, 61, 4], [-33, 75, 4]])} />
          <Shine d={drifts([[-12, 5, 12], [-27, 18, 20], [8, 35, 18], [-46, 56, 29], [17, 78, 22]])} c="#fff1b9" />
        </At>
      </g>
      {[-1, 1].map((side) => (
        <At key={side} x={side < 0 ? inset : w - inset} y={ground + 10 * u} s={[-side * lanternScale, lanternScale]}>
          <Pool rx={88} ry={17} c="#ffc168" op={0.64} />
          <At x={-29} s={1.24}><Reeds seed={`rush${side}`} /></At>
          <Line d="M0,2 V-95 q0,-13 12,-13 H22" c="#413751" w={4} seed="crook" />
          <At x={20} y={-108} s={1.24}>
            <At y={22}><Glow r={45} c="#ffb044" seed="shore" /></At>
            <Lantern seed="shore" />
            <At y={22}><Pool rx={12} ry={16} c="#fff6b2" op={1} /></At>
          </At>
        </At>
      ))}
      <g ref={flies}>
        {[0, 1, 2, 3].map((k) => (
          <g key={k} opacity={0.7}>
            {Array.from({ length: Math.ceil(w / (145 * u)) }, (_, j) => {
              const i = j * 4 + k;
              return (
                <At key={i} x={rand("meadow", i) * w} y={ground + rand("height", i) * (h - ground)} s={u * (0.5 + rand("size", i))}>
                  <Pool rx={11} ry={11} c="#ffcf5f" />
                  <circle r={1.9} fill="#fff7ad" />
                </At>
              );
            })}
          </g>
        ))}
      </g>
    </svg>
  );
}
