"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DoodleDefs } from "@/art/DoodleDefs";
import { troopAudio } from "@/audio/engine";
import { BrainsButton, BrainsSheet } from "@/components/BrainsSheet";
import { ControlPanel } from "@/components/ControlPanel";
import { DebugPanel } from "@/components/DebugPanel";
import { KeyDialog } from "@/components/KeyDialog";
import { NotebookPage, NotebookTabs, pageProps, useNotebook } from "@/components/Notebook";
import { PlayAlong } from "@/components/PlayAlong";
import { Stage } from "@/components/Stage";
import { Transport } from "@/components/Transport";
import { Squiggle } from "@/components/ui/rough";
import { useScrollMore } from "@/components/ui/scrollMore";
import { useWakeLock } from "@/components/ui/wakeLock";
import type { SheetStats } from "@/sheet/SheetMusic";
import { useDebug } from "@/state/debug";
import { usePlayAlong } from "@/state/playalong";
import { useTroop } from "@/state/store";

export function Home() {
  const hydrate = useTroop((s) => s.hydrate);
  const playing = useTroop((s) => s.playing);
  const debugOpen = useDebug((s) => s.open);
  const setDebugOpen = useDebug((s) => s.setOpen);
  const [sheetStats, setSheetStats] = useState<SheetStats | null>(null);
  const notebook = useNotebook();
  const { page, wide } = notebook;
  const panelRef = useRef<HTMLDivElement>(null);
  useScrollMore(panelRef);
  useWakeLock(playing);

  useEffect(() => {
    hydrate();
    // dev-only handle for automated play-throughs (transport + store)
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __jamming?: unknown }).__jamming = { audio: troopAudio, store: useTroop, debug: useDebug, playAlong: usePlayAlong, levels: () => import("@/audio/levels") };
    }
    try {
      if (new URLSearchParams(location.search).has("debug")) setDebugOpen(true);
    } catch {
      /* ignore */
    }
  }, [hydrate, setDebugOpen]);

  const getBeat = useCallback(() => troopAudio.getBeat(), []);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-m pb-xxl pt-m sm:px-l">
      <DoodleDefs />
      <BrainsSheet />
      <KeyDialog />
      <header className="mb-s">
        <div className="flex items-start justify-between gap-s">
          <div className="min-w-0">
            <h1 className="font-brand text-xxl font-heavy">Jamming</h1>
            <Squiggle width={200} seed="title" color="var(--pencil-red)" />
          </div>
          <BrainsButton />
        </div>
      </header>

      {/* Below lg the page is one column, and main's pieces join the grid so the band's setup can be
          the notebook's first page: right under the stage, with the chart one tap away. */}
      <div className="grid gap-l lg:grid-cols-[minmax(0,1fr)_360px]">
        <main className="contents min-w-0 lg:block">
          <div className="order-1 min-w-0 lg:order-none">
            <Stage />
            <div className="mt-s">
              <Transport />
            </div>
            <div className="mt-s empty:hidden">
              <PlayAlong />
            </div>
            {debugOpen && <DebugPanel sheetStats={sheetStats} />}
          </div>
          <div className="order-2 min-w-0 max-lg:-mb-s lg:order-none lg:mb-xs lg:mt-m">
            <NotebookTabs {...notebook} />
          </div>
          <div className="order-3 min-w-0 empty:hidden lg:order-none">
            <NotebookPage page={page} getBeat={getBeat} onStats={setSheetStats} />
          </div>
        </main>
        <div ref={panelRef} {...(wide ? {} : pageProps("setup"))} className={`scroll-more order-3 min-w-0 ${page === "setup" ? "" : "max-lg:hidden"} lg:sticky lg:top-m lg:order-none lg:max-h-[calc(100vh-2*var(--space-m))] lg:self-start lg:overflow-y-auto`}>
          <ControlPanel />
        </div>
      </div>
      <footer className="mt-xl text-center text-s text-ink-soft max-lg:pb-xl">
        <details
          // clear the phone's fixed transport bar, which the padding below makes room for
          className="group scroll-mb-[calc(var(--space-xxl)+var(--space-xl))]"
          onToggle={(e) => {
            // the credits unfold at the very bottom: bring them up into view
            const el = e.currentTarget;
            if (!el.open) return;
            requestAnimationFrame(() => {
              const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
              el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
            });
          }}
        >
          <summary className="tap text-action inline-flex cursor-pointer list-none items-center">Credits</summary>
          <p className="mx-auto mt-xs max-w-[48rem]">
            Samples: Salamander Grand Piano (Alexander Holm), Splendid Grand, Greg Sullivan’s Wurlitzer and CP80, Smolken double bass, VCSL drums and vibraphone, LinnDrum (LM-2), MusyngKite (harpsichord, organ, string pad and choir included) and FluidR3 soundfonts — via smplr. Notation by VexFlow.
          </p>
        </details>
      </footer>
    </div>
  );
}
