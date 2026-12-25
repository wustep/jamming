import { useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { AnimalPortrait } from "@/art/AnimalPortrait";
import { RoughBox } from "@/components/ui/rough";
import { ANIMALS } from "@/music/instruments";
import type { Player } from "./player";
import { GUIDE, LEADS, MIX, sameGuide, type Guide, type Lead, type Mix } from "./settings";
import styles from "./concert.module.css";

const LEAD_INSTRUMENT: Record<Lead, string> = { fox: "guitar", bear: "piano", bunny: "violin", penguin: "vibraphone" };

function Fader({ label, title, value, step = 1, waiting, onChange }: {
  label: string;
  title: string;
  value: number;
  step?: number;
  waiting?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className={styles.setting} title={title}>
      <span className="type-label">{label}</span>
      <input
        type="range"
        className="sketch-range"
        min={0}
        max={100}
        step={step}
        value={Math.round(value * 100)}
        data-waiting={waiting}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber / 100)}
      />
    </label>
  );
}

function Group({ id, title, mark, children }: { id: string; title: string; mark?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className={styles.group}>
      <div id={id} className={`text-s text-ink-soft ${styles.when}`}>{title}{mark}</div>
      {children}
    </div>
  );
}

/** Directions for the band, then faders for the sound. A direction stays pencilled
 * in, its thumb uncoloured, until the band reaches it. */
export function SettingsPanel({ ref, id, player, guide, mix, onChange }: {
  ref: Ref<HTMLDivElement>;
  id: string;
  player: RefObject<Player | null>;
  guide: Guide;
  mix: Mix;
  onChange: (next: { guide?: Guide; mix?: Mix }) => void;
}) {
  const lap = useRef<SVGCircleElement>(null);
  const [waiting, setWaiting] = useState("");

  useEffect(() => {
    let total = 0;
    const timer = setInterval(() => {
      if (!player.current) return;
      const left = player.current.wait();
      total = Math.max(total, left);
      lap.current!.style.strokeDashoffset = String(left ? left / total : 0);
      const heard = player.current.position().guide;
      const keys = Object.keys(guide) as (keyof Guide)[];
      setWaiting(left ? keys.filter((key) => heard[key] !== guide[key]).join() || "all" : "");
    }, 100);
    return () => clearInterval(timer);
  }, [player, guide]);

  const pending = (key: keyof Guide) => waiting.split(",").includes(key);
  const changed = !sameGuide(guide, GUIDE) || (Object.keys(MIX) as (keyof Mix)[]).some((key) => mix[key] !== MIX[key]);

  return (
    <RoughBox seed="ambient-settings" className={styles.paper} rough={{ shape: "pill", wash: "var(--neutral-1)", weight: "l" }}>
      <div ref={ref} id={id} className={styles.settings} role="group" aria-label="Music settings">
        <Group
          id={`${id}-guide`}
          title="Next phrase"
          mark={
            <svg className={styles.lap} data-waiting={waiting !== ""} width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <circle cx="7" cy="7" r="5" />
              <circle ref={lap} cx="7" cy="7" r="5" pathLength={1} transform="rotate(-90 7 7)" />
            </svg>
          }
        >
          <Fader label="Energy" title="A few quiet players to the whole band" value={guide.energy} step={5}
            waiting={pending("energy")} onChange={(energy) => onChange({ guide: { ...guide, energy } })} />
          <Fader label="Mood" title="Dusky to sunlit harmony" value={guide.mood} step={25}
            waiting={pending("mood")} onChange={(mood) => onChange({ guide: { ...guide, mood } })} />
          <Fader label="Pace" title="Slower to faster" value={guide.pace} step={5}
            waiting={pending("pace")} onChange={(pace) => onChange({ guide: { ...guide, pace } })} />
          <div className={styles.setting} role="group" aria-labelledby={`${id}-lead`}>
            <span id={`${id}-lead`} className="type-label">Lead</span>
            <div className={styles.leads}>
              {LEADS.map((animal) => {
                const chosen = guide.lead === animal;
                const name = `${ANIMALS[animal].name}, ${LEAD_INSTRUMENT[animal]}`;
                return (
                  <button
                    key={animal}
                    type="button"
                    className="pick"
                    aria-label={name}
                    aria-pressed={chosen}
                    title={chosen ? `${name}. Tap again to share the tune around.` : name}
                    data-selected={chosen}
                    data-waiting={chosen && pending("lead")}
                    onClick={() => onChange({ guide: { ...guide, lead: chosen ? null : animal } })}
                  >
                    <AnimalPortrait animal={animal} size={46} />
                  </button>
                );
              })}
            </div>
          </div>
        </Group>
        <Group
          id={`${id}-mix`}
          title="Right now"
          mark={changed && (
            <button type="button" className={`text-action ${styles.reset}`} onClick={() => onChange({ guide: GUIDE, mix: MIX })}>Reset</button>
          )}
        >
          <Fader label="Space" title="Close and dry to echoing across the lake" value={mix.space} onChange={(space) => onChange({ mix: { ...mix, space } })} />
          <Fader label="Tone" title="Mellow to bright" value={mix.tone} onChange={(tone) => onChange({ mix: { ...mix, tone } })} />
          <Fader label="Drums" title="How loud Hoot plays" value={mix.drums} onChange={(drums) => onChange({ mix: { ...mix, drums } })} />
        </Group>
      </div>
    </RoughBox>
  );
}
