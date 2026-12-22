"use client";

import { useEffect, useRef } from "react";
import { AnimalPortrait } from "@/art/AnimalPortrait";
import { useTroop } from "@/state/store";

export function BandTalk() {
  const chat = useTroop((s) => s.chat);
  const current = useTroop((s) => s.current);
  const running = useTroop((s) => s.gen.running);
  // while a take is being thought up, its own talk (or the huddle), not the last take's
  const msgs = chat.length || running ? chat : (current?.chat ?? []);
  const members = current?.members ?? [];
  const listRef = useRef<HTMLOListElement>(null);

  // while they're talking, the latest is in view; a finished take is read from the top
  useEffect(() => {
    const el = listRef.current;
    if (el && running) el.scrollTop = el.scrollHeight;
  }, [msgs.length, running]);

  // nothing said yet: the panel waits for a take with talk in it (the intro note says how)
  if (!msgs.length && !running) return null;

  // the judge picked one of the director's charts: its word goes with the plan, before the playing
  const judge = current?.critic?.summary && !running && (
    <li key="judge" className="flex gap-xs">
      <span className="inline-block w-[30px] shrink-0 text-center text-l">⚖</span>
      <div className="text-m">
        <span className="font-heavy">Judge</span>
        <div>{current.critic.summary}</div>
      </div>
    </li>
  );
  const firstPlaying = msgs.findIndex((c) => c.phase !== "setup");
  const judgeAt = firstPlaying < 0 ? msgs.length : firstPlaying;

  const nameOf = (id: string) => (id === "director" ? "Director" : id === "critic" ? "Judge" : (members.find((m) => m.id === id)?.name ?? id));
  return (
    <div>
      {!msgs.length && (
        <p className="text-m text-ink-soft">
          the band is huddling<span className="thinking-dots" aria-hidden><i>.</i><i>.</i><i>.</i></span>
        </p>
      )}
      <ol ref={listRef} className="max-h-[min(70vh,640px)] space-y-xs overflow-y-auto pr-xxs">
        {msgs.map((c, i) => {
          const m = members.find((x) => x.id === c.from);
          const to = c.to && c.to !== "band" ? nameOf(c.to) : null;
          const prev = msgs[i - 1];
          const divider =
            !prev || prev.phase !== c.phase || (c.phase === "jam" && prev.bar !== c.bar)
              ? c.phase === "jam" && c.bar !== undefined
                ? [`bar ${c.bar + 1}`, current?.plan[c.bar]?.section].filter(Boolean).join(" · ")
                : c.phase === "count-off"
                  ? "before the count-off"
                  : c.phase === "setup"
                    ? "the plan"
                    : null
              : null;
          return [
            i === judgeAt && judge,
            <li key={c.id} className="flex flex-col gap-xxs">
              {divider && (
                <div className="flex items-center gap-xs text-xs text-ink-soft">
                  <span className="rule-top h-px flex-1" />
                  {divider}
                  <span className="rule-top h-px flex-1" />
                </div>
              )}
              <div className="flex gap-xs">
                <div className="shrink-0">{m ? <AnimalPortrait animal={m.animal} size={30} /> : <span className="inline-block w-[30px] text-center text-l">✎</span>}</div>
                <div className="min-w-0 text-m">
                  <span className="font-heavy">{nameOf(c.from)}</span>
                  {to && <span className="text-ink-soft"> → {to}</span>}
                  <div>{c.text}</div>
                </div>
              </div>
            </li>,
          ];
        })}
        {judgeAt === msgs.length && judge}
      </ol>
    </div>
  );
}
