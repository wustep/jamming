"use client";

import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { BandTalk } from "@/components/BandTalk";
import { Listening } from "@/components/Listening";
import { SavedJams, Takes } from "@/components/Transport";
import { RoughBox } from "@/components/ui/rough";
import { SheetMusic, type SheetStats } from "@/sheet/SheetMusic";
import { useTroop } from "@/state/store";

/** The notebook's pages. The band's setup is one only on a phone: a wide screen keeps it beside the stage. */
export type Page = "setup" | "chart" | "built" | "talk" | "takes";

const PAGES: Page[] = ["setup", "chart", "built", "talk", "takes"];

/** The page the player turned to, and the model run (if any) they turned to it in. */
export interface Turned {
  page: Page;
  run: string | null;
}

/**
 * The page that's open. While the band is thinking a take up, that's what they're saying to each
 * other, unless you turn the page during it; once they play, it's back to the one you had open.
 */
export function pageToShow(o: { pages: readonly Page[]; wide: boolean; turned: Turned | null; thinking: string | null }): Page {
  const first: Page = o.wide ? "chart" : "setup";
  const page = o.thinking && o.turned?.run !== o.thinking ? "talk" : (o.turned?.page ?? first);
  return !o.pages.includes(page) || (o.wide && page === "setup") ? first : page;
}

const WIDE = "(min-width: 1024px)"; // Tailwind's lg, where the setup moves beside the stage
const onWide = (cb: () => void) => {
  const q = matchMedia(WIDE);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};

/** Which pages there are for this take, and which one is open. */
export function useNotebook() {
  const wide = useSyncExternalStore(
    onWide,
    () => matchMedia(WIDE).matches,
    () => false,
  );
  const talk = useTroop((s) => s.gen.running || s.chat.length > 0 || !!s.current?.chat?.length);
  const takes = useTroop((s) => s.takes.length > 0 || s.saved.length > 0);
  const run = useTroop((s) => (s.gen.running ? s.gen.runId : null));
  const thinking = useTroop((s) => (s.gen.running && !s.playing ? s.gen.runId : null));
  const [turned, setTurned] = useState<Turned | null>(null);
  const pages = PAGES.filter((p) => (p === "talk" ? talk : p === "takes" ? takes : true));
  return { wide, pages, page: pageToShow({ pages, wide, turned, thinking }), turn: (page: Page) => setTurned({ page, run }) };
}

const tabId = (p: Page) => `page-tab-${p}`;
export const pageId = (p: Page) => `page-${p}`;

/** What's labelled by its tab, for the panel that shows it. */
export const pageProps = (p: Page) => ({ id: pageId(p), role: "tabpanel", "aria-labelledby": tabId(p) });

function TabLabel({ page }: { page: Page }) {
  const count = useTroop((s) => s.takes.length);
  const running = useTroop((s) => s.gen.running);
  switch (page) {
    case "setup":
      return "Setup";
    case "chart":
      return "Chart";
    case "built":
      return "How it’s built";
    case "talk":
      return (
        <>
          Band talk
          {running && <span aria-hidden> •</span>}
        </>
      );
    case "takes":
      return (
        <>
          Takes{count > 0 && <span className="ml-xxs font-ui text-s font-normal text-ink-soft">{count}</span>}
        </>
      );
  }
}

export function NotebookTabs({ pages, page, wide, turn }: ReturnType<typeof useNotebook>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const shown = pages.filter((p) => !(wide && p === "setup"));
    const i = shown.indexOf(page);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: shown.length - 1 }[e.key];
    if (to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const next = shown[(to + shown.length) % shown.length];
    turn(next);
    document.getElementById(tabId(next))?.focus();
  };
  return (
    <div role="tablist" aria-label="Notebook" className="flex overflow-x-auto max-sm:justify-between sm:gap-xs" onKeyDown={onKeyDown}>
      {pages.map((p) => (
        <button
          key={p}
          id={tabId(p)}
          type="button"
          role="tab"
          aria-selected={p === page}
          aria-controls={p === page ? pageId(p) : undefined}
          tabIndex={p === page ? 0 : -1}
          data-selected={p === page}
          onClick={() => turn(p)}
          className={`pick tap type-label shrink-0 whitespace-nowrap px-xxs py-xxs sm:px-xs ${p === page ? "" : "text-ink-soft"} ${p === "setup" ? "lg:hidden" : ""}`}
        >
          <TabLabel page={p} />
        </button>
      ))}
    </div>
  );
}

/** The open page (the setup is the control panel's own). */
export function NotebookPage({ page, getBeat, onStats }: { page: Page; getBeat: () => number; onStats: (s: SheetStats) => void }) {
  const score = useTroop((s) => s.current);
  const playing = useTroop((s) => s.playing);
  const playToken = useTroop((s) => s.playToken);
  const play = useTroop((s) => s.play);
  if (page === "setup" || (!score && page !== "talk" && page !== "takes")) return null;
  // every page is as tall as the chart's on a wide screen, so turning one doesn't move the tabs
  return (
    <div {...pageProps(page)}>
      <RoughBox seed="sheet" rough={{ weight: "m" }} className={`sheet-paper ${page === "chart" ? "p-xs" : "p-s lg:min-h-[min(70vh,640px)]"}`} title={page === "chart" ? "Click a bar to play from there" : undefined}>
        {page === "chart" && score && <SheetMusic score={score} getBeat={getBeat} playing={playing} playToken={playToken} onSeekBar={(bar) => void play(bar)} onStats={onStats} className="h-[min(70vh,640px)]" />}
        {page === "built" && <Listening />}
        {page === "talk" && <BandTalk />}
        {page === "takes" && (
          <div className="grid gap-m md:grid-cols-2">
            <Takes />
            <SavedJams />
          </div>
        )}
      </RoughBox>
    </div>
  );
}
