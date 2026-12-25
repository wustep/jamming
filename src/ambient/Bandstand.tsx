"use client";

import { memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import { AnimalSprite, type SpriteHandle } from "@/art/AnimalSprite";
import { PAPER_TOOTH, Pool } from "@/art/scenes/light";
import { lakeside } from "@/art/scenes/lakeside";
import { L, S, PENCIL } from "@/art/sketch";
import type { AnimalId } from "@/music/types";
import { Evening, type EveningHandle } from "./Evening";
import type { Player } from "./player";
import type { Movement } from "./score";
import { framesFor, pedalAt, stageLayout } from "./stage";
import styles from "./concert.module.css";

type PedalHandle = { draw: (pedal: ReturnType<typeof pedalAt>, attack: number) => void };

function Pedal({ ref }: { ref: Ref<PedalHandle> }) {
  const lamp = useRef<SVGGElement>(null);
  const halo = useRef<SVGCircleElement>(null);
  const lap = useRef<SVGEllipseElement>(null);
  useImperativeHandle(ref, () => ({
    draw(pedal, attack) {
      lamp.current!.setAttribute("color", !pedal ? "#38444d" : pedal.recording ? "#ff3929" : "#65ff8b");
      lamp.current!.style.opacity = pedal ? "1" : "0.35";
      halo.current!.setAttribute("r", String(8 + attack * 9));
      lap.current!.style.strokeDashoffset = String(1 - (pedal?.phase ?? 0));
    },
  }), []);

  return (
    <svg aria-hidden className={styles.pedal} viewBox="0 0 240 270">
      <L d="M142 254 C120 255 87 274 59 255 S57 227 72 213" w={2.1} ink={PENCIL} seed={617} />
      <L d="M175 254 C211 278 242 227 206 240 S206 268 222 255" ink={PENCIL} seed={618} />
      <path stroke={PENCIL} strokeWidth={4} d="M219 258 l6 -6" />
      <path stroke="#efbd68" strokeWidth={2} d="M225 252 l5 -5" />
      <S d="M137 237 L177 237 L182 259 L180 265 L135 265 L133 259 Z" ink={PENCIL} base="#2f4258" seed={731} w={1.7} rough={0.4} />
      <S d="M137 232 L177 232 L182 259 L133 259 Z" ink={PENCIL} base="#74b9bb" hatch="#438f99" seed={734} w={1.6} rough={0.45} />
      <path d="M143 239 h2 m24 0 h2" stroke={PENCIL} strokeWidth={4} strokeLinecap="round" />
      <ellipse cx="157" cy="251" rx="10" ry="6.5" fill="#fff7d5" stroke={PENCIL} strokeWidth={4} />
      <g ref={lamp} color="#344350">
        <circle ref={halo} cx="157" cy="238" r="8" fill="currentColor" opacity="0.32" />
        <circle cx="157" cy="238" r="5" stroke={PENCIL} strokeWidth="1.3" fill="currentColor" />
        <circle cx="156" cy="237" r="1.7" fill="white" opacity="0.8" />
        <ellipse ref={lap} cx="157" cy="251" rx="10" ry="6.5" pathLength={1} strokeDasharray="1" strokeDashoffset="1" fill="none" stroke="currentColor" strokeWidth={2.4} />
      </g>
    </svg>
  );
}

export const Bandstand = memo(function Bandstand({ player }: { player: RefObject<Player | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Generate the detailed SVG rigs once the stage is measured. They can't be
  // posed on the server and would otherwise add ~1.5 MB of paths to the HTML.
  const [stage, setStage] = useState<ReturnType<typeof stageLayout>>();
  const sprites = useRef(new Map<AnimalId, SpriteHandle>());
  const pedals = useRef(new Map<AnimalId, PedalHandle>());
  const evening = useRef<EveningHandle>(null);
  const light = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = canvas.current!;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const layout = stageLayout(w, h);
      lakeside(el, layout.view);
      setStage(layout);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!stage) return;
    const members = stage.players.map((p) => p.member);
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let movement: Movement;
    let frames: ReturnType<typeof framesFor>;
    let raf = 0, last = -Infinity;
    let sky: number | undefined;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!player.current || now - last < 1000 / 30 - 1) return;
      const elapsed = Math.min(1, (now - last) / 1000);
      last = now;
      const position = player.current.position();
      const { beat, playing, seconds, spb, guide } = position;
      if (position.movement !== movement) {
        movement = position.movement;
        frames = framesFor(movement, members);
      }
      // The light follows the mood of the phrase being played, a few seconds behind it.
      const mood = 2 * guide.mood - 1;
      const before = sky;
      sky = sky === undefined ? mood : playing ? sky + (mood - sky) * (1 - Math.exp(-elapsed / 2.5)) : sky;
      if (Math.abs(mood - sky) < 0.002) sky = mood;
      if (sky !== before) light.current!.style.setProperty("--sky", sky.toFixed(3));
      for (const [animal, sprite] of sprites.current) {
        const state = frames.compute(animal, beat, playing, spb);
        state.bpm = 60 / spb;
        sprite.update(state);
        const pedal = pedals.current.get(animal);
        if (!pedal) continue;
        const tape = playing ? pedalAt(movement, animal, beat) : null;
        // Flash on the recorded pick, even during a different live phrase.
        const take = tape && !tape.recording ? frames.compute(animal, tape.tapeBeat, true, spb) : state;
        const age = take.recent[0]?.age ?? Infinity;
        pedal.draw(tape, !tape || calm.matches ? 0 : Math.exp(-age * 7));
      }
      if (playing && !calm.matches) {
        const bar = Math.min(movement.energy.length - 1, Math.floor(beat / 4));
        const level = movement.energy[bar];
        const next = movement.energy[bar + 1] ?? level;
        evening.current?.draw(seconds, level + (next - level) * (beat / 4 - bar));
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [player, stage]);

  return (
    <div className={styles.scene}>
      <canvas ref={canvas} aria-hidden />
      {/* Under the lamps, the boat and the fireflies, so they still glow after dark. */}
      <div ref={light}>
        <div className={styles.night} />
        <div className={styles.dusk} />
        <div className={styles.dawn} />
      </div>
      {stage && <Evening ref={evening} view={stage.view} />}
      <div className={styles.tooth} style={{ backgroundImage: PAPER_TOOTH }} />
      {stage?.players.map(({ member: { animal, instrument }, x, feet, size }) => (
        <div
          key={animal}
          className={styles.seat}
          style={{ width: size, left: x - size / 2, top: feet - size * 248 / 240, zIndex: Math.round(feet) }}
        >
          <svg aria-hidden className={styles.wash} viewBox="0 0 240 270">
            <g transform="translate(120 238)">
              <Pool rx={156} ry={50} c="#ffca73" op={0.52} />
              <Pool rx={112} ry={23} c="#382141" op={0.56} />
            </g>
          </svg>
          <AnimalSprite animal={animal} instrument={instrument} ref={(sprite) => {
            if (sprite) sprites.current.set(animal, sprite);
            else sprites.current.delete(animal);
          }} />
          {instrument === "guitar" && <Pedal ref={(pedal) => {
            if (pedal) pedals.current.set(animal, pedal);
            else pedals.current.delete(animal);
          }} />}
        </div>
      ))}
    </div>
  );
});
