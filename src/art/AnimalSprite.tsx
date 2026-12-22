"use client";

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import type { AnimalId, InstrumentId, MemberFrameState } from "@/music/types";
import { ANIMALS } from "@/music/instruments";
import type { Pt } from "./affine";
import { IDLE_STATE, Puppet, VB_H, VB_W } from "./puppet";

export { IDLE_STATE, isPhrasing } from "./puppet";

export interface SpriteHandle {
  /**
   * Draw one frame. `clock` (seconds) replaces the wall clock, so a frame can be stepped and
   * replayed exactly (the art lab's scrubber); `reset` forgets the last frame's time first.
   */
  update(state: MemberFrameState, clock?: { t: number; reset?: boolean }): void;
  /** Where the paws were last drawn (viewBox units), for spotting crossed or teleporting arms. */
  hands(): Record<"L" | "R", Pt>;
  /** Where the shoulders were last drawn: the body leans, dips and bows, so they move too. */
  shoulders(): Record<"L" | "R", Pt>;
  /** How far this player's paws reach at this instrument (arm.ts). */
  reach(): number;
  /** The take just ended: a happy little hop, eyes squeezed shut. */
  cheer(): void;
}

export interface AnimalSpriteProps {
  animal: AnimalId;
  instrument: InstrumentId;
  name?: string;
  /** Rendered width in px (height follows the 240×270 aspect). */
  size?: number;
  className?: string;
}

export const AnimalSprite = forwardRef<SpriteHandle, AnimalSpriteProps>(function AnimalSprite(
  { animal, instrument, name, size = 240, className },
  ref,
) {
  const def = ANIMALS[animal];
  const puppet = useMemo(() => new Puppet(animal, instrument), [animal, instrument]);
  const drawing = useMemo(() => puppet.render(), [puppet]);
  // who's driving: the last state from outside, and when it came
  const drive = useRef({ at: -1, state: IDLE_STATE as MemberFrameState });

  useImperativeHandle(
    ref,
    () => ({
      cheer: () => puppet.cheer(),
      update(state: MemberFrameState, clock?: { t: number; reset?: boolean }) {
        drive.current = { at: performance.now(), state };
        puppet.step(state, clock);
      },
      hands: () => puppet.hands(),
      shoulders: () => puppet.shoulders(),
      reach: () => puppet.arms.reach,
    }),
    [puppet],
  );

  // Asked for less motion, the paws keep playing and the rest of the body holds nearly still.
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => puppet.setCalm(reduced.matches);
    set();
    reduced.addEventListener("change", set);
    return () => reduced.removeEventListener("change", set);
  }, [puppet]);

  // Arms and instrument placement are posed per frame, so the server-rendered sprite is only
  // half drawn: pose it once before the first paint, then show it.
  const svgRef = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    puppet.step(drive.current.at < 0 ? IDLE_STATE : drive.current.state);
    if (svgRef.current) svgRef.current.style.opacity = "1";
  }, [puppet]);

  // Stay alive (breathing, blinking) when nobody is driving us.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const { at, state } = drive.current;
      const since = performance.now() - at;
      if (since > 150) {
        // Not driven: settle into idle, letting old onsets age naturally.
        const e = since / 1000;
        puppet.step(at < 0 ? IDLE_STATE : { ...state, playing: false, active: [], nextOnsetIn: Infinity, nextPitch: null, upcoming: [], recent: state.recent.map((o) => ({ ...o, age: o.age + e })) });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [puppet]);

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      width={size}
      height={(size * VB_H) / VB_W}
      ref={svgRef}
      className={className}
      style={{ overflow: "visible", opacity: 0, transition: "opacity 160ms ease-out" }}
      role="img"
      aria-label={`${name ?? def.name} the ${def.species} on ${instrument}`}
    >
      {drawing}
      {name && (
        <text x={120} y={266} textAnchor="middle" fontFamily="var(--font-script), cursive" fontSize={22} fontWeight={700} fill={def.ink}>
          {name}
        </text>
      )}
    </svg>
  );
});
