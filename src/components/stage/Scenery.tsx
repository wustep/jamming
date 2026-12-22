"use client";

import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from "react";
import { STILL, roomFor, sceneFor, type Pose, type Room, type Tick } from "@/art/scenes";
import { PAPER_TOOTH, washCss } from "@/art/scenes/light";
import type { StyleId } from "@/music/types";
import { Bunting } from "./Bunting";

// The drawn stage behind the band (src/art/scenes), sized to the row of players it stands behind.
// It's drawn in the browser once the row has been measured, and fades in on the paper: the
// server's page stays small, and nothing is laid out twice.

export interface SceneryHandle {
  /** Draw one moment: `beat` is -Infinity when stopped; `energy` is how hard the band is playing now. */
  update(beat: number, perBar: number, energy: number): void;
}

/** The stage's own padding (p-s): the scenery runs under it, out to the frame's pencil line. */
const BLEED = 12;

const css = (p: Pose) => {
  const t: string[] = [];
  if (p.x || p.y) t.push(`translate(${(p.x ?? 0).toFixed(1)}px, ${(p.y ?? 0).toFixed(1)}px)`);
  if (p.rot) t.push(`rotate(${p.rot.toFixed(2)}deg)`);
  if (p.scale !== undefined && p.scale !== 1) t.push(`scale(${p.scale.toFixed(3)})`);
  return { transform: t.join(" ") || "none", opacity: p.op === undefined ? "1" : Math.max(0, Math.min(1, p.op)).toFixed(2) };
};

function useRoom(rowRef: RefObject<HTMLDivElement | null>, players: number, per: number): Room | null {
  const [room, setRoom] = useState<Room | null>(null);
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const slot = row.querySelector<HTMLElement>(".band-slot");
      const sprite = slot?.querySelector("svg");
      if (!slot || !sprite) return;
      const box = row.getBoundingClientRect();
      const at = sprite.getBoundingClientRect();
      const next = roomFor(
        Math.round(box.width) + 2 * BLEED,
        Math.round(row.offsetTop + box.height) + BLEED,
        row.offsetTop + at.bottom - box.top + BLEED,
        Math.round(slot.offsetWidth),
        per,
      );
      setRoom((r) => (r && JSON.stringify(r) === JSON.stringify(next) ? r : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => ro.disconnect();
  }, [rowRef, players, per]);
  return room;
}

interface SceneryProps {
  style: StyleId;
  /** The row of players it stands behind. */
  rowRef: RefObject<HTMLDivElement | null>;
  players: number;
  /** Players in the front row (a phone wraps the band onto two). */
  per: number;
}

export const Scenery = memo(forwardRef<SceneryHandle, SceneryProps>(function Scenery({ style, rowRef, players, per }, ref) {
  const room = useRoom(rowRef, players, per);
  const scene = useMemo(() => (room ? sceneFor(style, room) : null), [style, room]);
  const els = useRef(new Map<string, SVGSVGElement>());
  const energy = useRef({ v: 0.5, at: 0 });
  /** Already in the still pose, for someone who asked for less motion. */
  const held = useRef(false);

  useImperativeHandle(
    ref,
    () => {
      const reduced = typeof matchMedia === "undefined" ? null : matchMedia("(prefers-reduced-motion: reduce)");
      return {
        update(beat, perBar, target) {
          if (!scene) return;
          if (reduced?.matches) {
            // hold every part in its quiet pose, not wherever the last frame left it
            if (!held.current) for (const p of scene.parts) Object.assign(els.current.get(p.id)?.style ?? {}, css(p.pose(STILL)));
            held.current = true;
            return;
          }
          held.current = false;
          const sec = performance.now() / 1000;
          const e = energy.current;
          // it follows the band over a couple of seconds, so the light rises with a build
          const dt = Math.min(0.5, sec - e.at);
          e.at = sec;
          const playing = Number.isFinite(beat) && beat >= 0;
          e.v += ((playing ? target : 0.5) - e.v) * (1 - Math.exp(-dt / 1.4));
          const tick: Tick = { beat: playing ? beat : 0, perBar, playing, sec, energy: e.v };
          for (const p of scene.parts) {
            const el = els.current.get(p.id);
            if (!el) continue;
            const { transform, opacity } = css(p.pose(tick));
            if (el.style.transform !== transform) el.style.transform = transform;
            if (el.style.opacity !== opacity) el.style.opacity = opacity;
          }
        },
      };
    },
    [scene],
  );

  if (!room || !scene) return null;
  return (
    <div key={style} className="scenery" data-scene={style} style={{ inset: `-${BLEED}px -${BLEED}px auto`, height: room.h }} aria-hidden>
      <div className="scenery-wash" style={{ background: washCss(scene, room.ground, room.h) }} />
      <svg className="scenery-still" width={room.w} height={room.h}>
        {scene.back}
      </svg>
      {scene.parts.map((p) => (
        <svg
          key={p.id}
          ref={(el) => {
            if (el) els.current.set(p.id, el);
            else els.current.delete(p.id);
          }}
          className="scenery-part"
          width={1}
          height={1}
          style={{ left: p.x, top: p.y, ...css(p.pose(STILL)) }}
        >
          {p.node}
        </svg>
      ))}
      <div className="scenery-tooth" style={{ backgroundImage: PAPER_TOOTH }} />
      {scene.bunting && <Bunting />}
    </div>
  );
}));
