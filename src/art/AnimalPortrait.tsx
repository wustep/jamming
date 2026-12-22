import type { AnimalId } from "@/music/types";
import { ANIMALS } from "@/music/instruments";
import { Blush, Mouth, Pupil, Sclera, animalArt } from "./animals";
import { hash } from "./sketch";

/** Head-only doodle for pickers and chat avatars. */
export function AnimalPortrait({ animal, size = 64, className }: { animal: AnimalId; size?: number; className?: string }) {
  const art = animalArt(animal);
  const def = ANIMALS[animal];
  const sd = hash(animal + "portrait");
  const r = art.face.eyeR;
  return (
    <svg viewBox="30 0 180 170" width={size} height={(size * 170) / 180} className={className} role="img" aria-label={`${def.name} the ${def.species}`}>
      {art.ears?.map((e, i) => <g key={i}>{e.node}</g>)}
      {art.head}
      <Blush at={art.face.blush[0]} seed={sd} />
      <Blush at={art.face.blush[1]} seed={sd + 1} />
      {art.face.eyes.map((e, i) => (
        <g key={i} transform={`translate(${e.x} ${e.y})`}>
          {art.face.sclera && <Sclera r={art.face.sclera} />}
          <Pupil r={r} />
        </g>
      ))}
      {art.front}
      <Mouth face={art.face} seed={sd + 2} />
    </svg>
  );
}
