"use client";

import { useEffect, useRef, useState } from "react";
import { L } from "@/art/sketch";
import { RoughBox, RoughButton } from "@/components/ui/rough";
import { Bandstand } from "./Bandstand";
import { Player } from "./player";
import styles from "./concert.module.css";

const icons = {
  play: "M7 4 L20 12 L7 20 Z",
  pause: "M6 5 H9 V19 H6 Z M15 5 H18 V19 H15 Z",
  volume: "M3 9 H7 L12 5 V19 L7 15 H3 Z M16 9 Q19 12 16 15 M19 6 Q25 12 19 18",
  muted: "M3 9 H7 L12 5 V19 L7 15 H3 Z M16 10 L21 15 M21 10 L16 15",
  shuffle: "M2 6 C11 6 11 18 21 18 M18 15 L21 18 L18 21 M2 18 Q7 18 9 14 M14 9 Q16 6 21 6 M18 3 L21 6 L18 9",
  close: "M5 5 L19 19 M19 5 L5 19",
  controls: "M3 6 H21 M3 12 H21 M3 18 H21 M8 4 V8 M16 10 V14 M10 16 V20",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
      {(name === "play" || name === "pause") && <path d={icons[name]} fill="currentColor" />}
      <L d={icons[name]} ink="currentColor" w={1.8} seed={981} rough={0.38} />
    </svg>
  );
}

const INITIAL_VOLUME = 0.8;

export function Concert() {
  const player = useRef<Player | null>(null);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [volume, setVolume] = useState(INITIAL_VOLUME);
  const previousVolume = useRef(INITIAL_VOLUME);

  useEffect(() => {
    const session = new Player(INITIAL_VOLUME);
    player.current = session;
    const unlock = () => session.unlock();
    const resumeIfVisible = () => { if (!document.hidden) unlock(); };
    const key = (event: KeyboardEvent) => {
      unlock();
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() === "u") setOpen((visible) => !visible);
      if (event.key === "Escape") setOpen(false);
    };
    // Some browsers grant activation on touchend or pointerup, others on press.
    const gestures = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "pageshow"];
    for (const name of gestures) window.addEventListener(name, unlock, { capture: true, passive: true });
    window.addEventListener("keydown", key, true);
    document.addEventListener("visibilitychange", resumeIfVisible);
    session.start();
    return () => {
      for (const name of gestures) window.removeEventListener(name, unlock, true);
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("visibilitychange", resumeIfVisible);
      session.dispose();
      player.current = null;
    };
  }, []);

  function changeVolume(value: number) {
    if (value > 0) previousVolume.current = value;
    player.current?.setVolume(value);
    setVolume(value);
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
        onClick={() => setOpen((visible) => !visible)}
      >
        <Icon name="controls" />
      </button>
      {open && (
        <div className={styles.dock}>
          <RoughBox seed="controls" rough={{ shape: "pill", wash: "var(--neutral-1)", weight: "l" }}>
            <div className={styles.controls} role="group" aria-label="Playback">
              <RoughButton
                seed="play"
                shape="ellipse"
                aria-label={playing ? "Pause" : "Play"}
                title={playing ? "Pause" : "Play"}
                onClick={() => {
                  player.current?.toggle();
                  setPlaying(!playing);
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
                aria-label={volume ? "Mute" : "Unmute"}
                title={volume ? "Mute" : "Unmute"}
                onClick={() => changeVolume(volume ? 0 : previousVolume.current)}
              >
                <Icon name={volume ? "volume" : "muted"} />
              </button>
              <input
                type="range"
                className="sketch-range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                aria-label="Volume"
                onChange={(event) => changeVolume(event.currentTarget.valueAsNumber / 100)}
              />
              <button className="pick" aria-label="Hide controls" title="Hide controls (U)" onClick={() => setOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
          </RoughBox>
        </div>
      )}
    </main>
  );
}
