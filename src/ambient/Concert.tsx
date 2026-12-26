"use client";

import { useEffect, useRef, useState } from "react";
import { L } from "@/art/sketch";
import { RoughBox, RoughButton } from "@/components/ui/rough";
import { Bandstand } from "./Bandstand";
import { Player } from "./player";
import { SettingsPanel } from "./SettingsPanel";
import { loadSettings, saveSettings, type Settings } from "./settings";
import styles from "./concert.module.css";

const icons = {
  play: "M7 4 L20 12 L7 20 Z",
  pause: "M6 5 H9 V19 H6 Z M15 5 H18 V19 H15 Z",
  volume: "M3 9 H7 L12 5 V19 L7 15 H3 Z M16 9 Q19 12 16 15 M19 6 Q25 12 19 18",
  muted: "M3 9 H7 L12 5 V19 L7 15 H3 Z M16 10 L21 15 M21 10 L16 15",
  shuffle: "M2 6 C11 6 11 18 21 18 M18 15 L21 18 L18 21 M2 18 Q7 18 9 14 M14 9 Q16 6 21 6 M18 3 L21 6 L18 9",
  close: "M5 5 L19 19 M19 5 L5 19",
  controls: "M3 6 H21 M3 12 H21 M3 18 H21 M8 4 V8 M16 10 V14 M10 16 V20",
  settings: "M6 3 V21 M12 3 V21 M18 3 V21 M3.5 15 H8.5 M9.5 7 H14.5 M15.5 13 H20.5",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
      {(name === "play" || name === "pause") && <path d={icons[name]} fill="currentColor" />}
      <L d={icons[name]} ink="currentColor" w={1.8} seed={981} rough={0.38} />
    </svg>
  );
}

/** A tap brings the controls button up for this long on a touch screen. */
const AWAKE = 5000;

type View = "hidden" | "controls" | "settings";

export function Concert() {
  const player = useRef<Player | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  // Nothing on the page shows these until the controls open, so what the
  // server drew with the defaults still matches.
  const [saved] = useState(loadSettings);
  const [{ volume, guide, mix }, setSettings] = useState(saved);
  const [muted, setMuted] = useState(false);
  const [view, setView] = useState<View>("hidden");
  const [playing, setPlaying] = useState(true);
  const [awake, setAwake] = useState(false);
  const open = view !== "hidden";

  useEffect(() => {
    const session = new Player(saved);
    player.current = session;
    const unlock = () => session.unlock();
    const resumeIfVisible = () => { if (!document.hidden) unlock(); };
    const key = (event: KeyboardEvent) => {
      const wasBlocked = session.blocked;
      unlock();
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const pressed = event.key.toLowerCase();
      if (pressed === "u") setView((now) => now === "hidden" ? "controls" : "hidden");
      if (pressed === "s") setView((now) => now === "settings" ? "controls" : "settings");
      if (pressed === "escape") {
        if (panel.current?.contains(document.activeElement)) settingsButton.current?.focus();
        setView((now) => now === "settings" ? "controls" : "hidden");
      }
      // Space belongs to whichever control has focus. The first press may only be waking the sound.
      if (pressed === " " && !(event.target as Element).closest?.("button, input")) {
        event.preventDefault();
        if (!wasBlocked) setPlaying(session.toggle());
      }
    };
    // There's no hover on a touch screen to find the button with. Any tap shows where it is.
    let doze: ReturnType<typeof setTimeout>;
    const wake = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      setAwake(true);
      clearTimeout(doze);
      doze = setTimeout(() => setAwake(false), AWAKE);
    };
    // Some browsers grant activation on touchend or pointerup, others on press.
    const gestures = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "pageshow"];
    for (const name of gestures) window.addEventListener(name, unlock, { capture: true, passive: true });
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("keydown", key, true);
    document.addEventListener("visibilitychange", resumeIfVisible);
    session.start();
    return () => {
      for (const name of gestures) window.removeEventListener(name, unlock, true);
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("visibilitychange", resumeIfVisible);
      clearTimeout(doze);
      session.dispose();
      player.current = null;
    };
  }, [saved]);

  function change(next: Partial<Settings>) {
    const settings = { volume, guide, mix, ...next };
    setSettings(settings);
    saveSettings(settings);
  }

  function changeVolume(value: number) {
    player.current?.setVolume(value);
    setMuted(value === 0);
    // Keep the last audible level to come back to, here and on the next visit.
    if (value > 0) change({ volume: value });
  }

  return (
    <main className={styles.concert} aria-label="Jamming Ambient">
      <Bandstand player={player} />
      {/* Release the corner's focus when switching views. Tab goes straight
          to the transport while it's open, with Hide at the end of the row. */}
      <button
        key={open ? "close" : "reveal"}
        tabIndex={open ? -1 : 0}
        className={styles.reveal}
        aria-label={open ? "Close playback panel" : "Show controls"}
        aria-expanded={open}
        aria-keyshortcuts="U"
        title={open ? "Hide controls (U)" : "Show controls (U)"}
        data-awake={awake}
        onClick={() => setView(open ? "hidden" : "controls")}
      >
        <Icon name="controls" />
      </button>
      {open && (
        <div className={styles.dock}>
          <RoughBox seed="controls" className={styles.paper} rough={{ shape: "pill", wash: "var(--neutral-1)", weight: "l" }}>
            <div className={styles.controls} role="group" aria-label="Playback">
              <RoughButton
                seed="play"
                shape="ellipse"
                aria-label={playing ? "Pause" : "Play"}
                aria-keyshortcuts="Space"
                title={playing ? "Pause (Space)" : "Play (Space)"}
                onClick={() => {
                  if (player.current) setPlaying(player.current.toggle());
                }}
              >
                <Icon name={playing ? "pause" : "play"} />
              </RoughButton>
              <button className="pick" aria-label="New piece" title="New piece" onClick={() => {
                player.current?.newPiece();
                setPlaying(true);
              }}>
                <Icon name="shuffle" />
              </button>
              <button
                className="pick"
                aria-label={muted ? "Unmute" : "Mute"}
                title={muted ? "Unmute" : "Mute"}
                onClick={() => changeVolume(muted ? volume : 0)}
              >
                <Icon name={muted ? "muted" : "volume"} />
              </button>
              <input
                type="range"
                className="sketch-range"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                aria-label="Volume"
                onChange={(event) => changeVolume(event.currentTarget.valueAsNumber / 100)}
              />
              <button
                ref={settingsButton}
                className="pick"
                aria-label="Music settings"
                aria-expanded={view === "settings"}
                aria-controls="ambient-settings"
                aria-keyshortcuts="S"
                title="Music settings (S)"
                data-selected={view === "settings"}
                onClick={() => setView(view === "settings" ? "controls" : "settings")}
              >
                <Icon name="settings" />
              </button>
              <button className="pick" aria-label="Hide controls" title="Hide controls (U)" onClick={() => setView("hidden")}>
                <Icon name="close" />
              </button>
            </div>
          </RoughBox>
          {view === "settings" && (
            <SettingsPanel
              ref={panel}
              id="ambient-settings"
              player={player}
              guide={guide}
              mix={mix}
              onChange={(next) => {
                if (next.guide) player.current?.setGuide(next.guide);
                if (next.mix) player.current?.setMix(next.mix);
                change(next);
              }}
            />
          )}
        </div>
      )}
    </main>
  );
}
