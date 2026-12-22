// The image a link unfurls with (Open Graph / Twitter): the band playing on the take's own stage,
// the take's title and what it is. Drawn on the server by next/og, which can't read the
// page's CSS, so the theme's light values are spelled out here (from globals.css).

import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { AnimalPortrait } from "@/art/AnimalPortrait";
import { VB_W } from "@/art/puppet";
import { SHADE, SceneStill, roomFor, sceneFor } from "@/art/scenes";
import { toothSvg } from "@/art/scenes/light";
import { STILL_BOX, playerSvg } from "@/art/still";
import { svgString } from "@/art/svgString";
import { Bunting } from "@/components/stage/Bunting";
import type { AnimalId, InstrumentId } from "@/music/types";
import type { ShareCard } from "@/state/card";

export const CARD_SIZE = { width: 1200, height: 630 };

const THEME: Record<string, string> = {
  "--paper": "#f6f0e1",
  "--ink": "#2c2a35",
  "--ink-soft": "#5b5666",
  "--pencil-red": "#c8463c",
  "--pencil-yellow": "#e2a93b",
  "--pencil-blue": "#3b5bab",
  "--pencil-green": "#4f8a3a",
  "--pencil-purple": "#5a4a9e",
};

/** A drawing as an <img> source, with the theme's variables filled in. */
function svgSrc(node: ReactElement, size?: { width: number; height: number }): string {
  let svg = svgString(node).replace(/var\((--[a-z-]+)\)/g, (m, name: string) => THEME[name] ?? m);
  if (size) svg = svg.replace(/<svg([^>]*?)>/, (m, attrs: string) => `<svg${attrs.replace(/\s(width|height|class)="[^"]*"/g, "")} width="${size.width}" height="${size.height}">`);
  return markupSrc(svg);
}

const markupSrc = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

// The app's hand-drawn faces, fetched once per server instance from Google Fonts (as TTF, which
// next/og can read). If they can't be had, the card draws in the default face rather than failing.
const fonts = new Map<string, Promise<ArrayBuffer | null>>();
function googleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  if (!fonts.has(key)) {
    const p = (async () => {
      try {
        const css = await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`, { signal: AbortSignal.timeout(3000) }).then((r) => r.text());
        const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];
        if (!url) return null;
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        return res.ok ? await res.arrayBuffer() : null;
      } catch {
        return null;
      }
    })();
    // a failure is retried by the next card instead of sticking for the server's lifetime
    void p.then((data) => data || fonts.delete(key));
    fonts.set(key, p);
  }
  return fonts.get(key)!;
}

async function cardFonts() {
  const [hand, script] = await Promise.all([googleFont("Patrick Hand", 400), googleFont("Caveat", 700)]);
  return [
    ...(hand ? [{ name: "Hand", data: hand, weight: 400 as const, style: "normal" as const }] : []),
    ...(script ? [{ name: "Script", data: script, weight: 700 as const, style: "normal" as const }] : []),
  ];
}

const STAR = "M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z";

/** Words over the scenery keep a halo of paper, as they do on the page (.on-scenery). */
const HALO = "0 0 5px rgba(255,253,246,0.95), 0 0 10px rgba(255,253,246,0.8)";

/** Where the bottom of the players' pictures is: the names and instruments go under them. */
const FEET = 524;

/** At most this many players fit across; the rest are counted. */
const MAX_SHOWN = 6;

const GAP = 12;

/** Jamming's own card: the band you start with. */
const HOUSE_BAND: { animal: AnimalId; instrument: InstrumentId; leader: boolean }[] = [
  { animal: "bear", instrument: "piano", leader: false },
  { animal: "frog", instrument: "bass", leader: false },
  { animal: "owl", instrument: "drums", leader: false },
  { animal: "fox", instrument: "trumpet", leader: true },
];

/** The card for a shared take, or Jamming's own card when there's no take (or the link is bad). */
export async function shareCardImage(card: ShareCard | null): Promise<ImageResponse> {
  const fonts = await cardFonts();
  const { width, height } = CARD_SIZE;
  const ink = THEME["--ink"];
  const soft = THEME["--ink-soft"];
  const shown = card?.band.slice(0, MAX_SHOWN) ?? [];
  const more = (card?.band.length ?? 0) - shown.length;
  const players = card ? shown : HOUSE_BAND;
  // a horn or a cymbal reaches past its player, so the outer ones keep off the card's edges
  // (a player's picture has room round it for ears and slides, which their neighbours may share)
  const size = Math.min(card ? 228 : 252, Math.floor((more > 0 ? 960 : 1080) / Math.max(3, players.length)) - GAP);
  const title = card?.title ?? "A band of doodled animals that improvise";
  // Jamming's own card is the park, bunting and all: it's the brightest of the stages
  const stage = card?.styleId ?? "pop";
  const feet = card ? FEET : 596;
  const k = size / VB_W;
  const picture = { width: Math.round(STILL_BOX.w * k), height: Math.round(STILL_BOX.h * k) };
  const room = roomFor(width, height, feet, size, players.length, GAP);
  const titleSize = title.length > 34 ? 60 : title.length > 22 ? 72 : 84;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: THEME["--paper"], color: ink, fontFamily: "Hand", padding: "0 64px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={svgSrc(<SceneStill style={stage} room={room} />)} width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={markupSrc(toothSvg(width, height))} width={width} height={height} style={{ position: "absolute", top: 0, left: 0, opacity: 0.3 }} alt="" />
        {/* a patch of bare paper where the words go; the rest of the stage is left to be seen */}
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={svgSrc(<TitlePaper reach={Math.max(430, title.length * titleSize * 0.5)} />)} width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        {sceneFor(stage, room).bunting && (
          // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
          <img src={svgSrc(<Bunting />, { width, height: 64 })} width={width} height={64} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        )}
        <div style={{ position: "absolute", left: 0, top: feet - picture.height, width, display: "flex", justifyContent: "center", gap: GAP }}>
          {players.map((p, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: size }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
              <img src={markupSrc(playerSvg(p.animal, p.instrument, { featured: p.leader, shade: SHADE[stage] }))} {...picture} style={{ marginLeft: STILL_BOX.x * k, marginRight: STILL_BOX.x * k }} alt="" />
              {card && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ display: "flex", fontFamily: "Script", fontSize: 34, lineHeight: 1, color: shown[i].ink, textShadow: HALO }}>
                    {shown[i].name}
                    {p.leader ? (
                      // the hand fonts have no star
                      // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img>
                      <img src={svgSrc(<svg viewBox="0 0 24 24"><path d={STAR} fill={THEME["--pencil-red"]} /></svg>)} width={22} height={22} style={{ marginLeft: 6, marginTop: 6 }} alt="leader" />
                    ) : null}
                  </div>
                  <div style={{ display: "flex", fontSize: 22, lineHeight: 1.1, color: ink, textShadow: HALO }}>{shown[i].plays.toLowerCase()}</div>
                </div>
              )}
            </div>
          ))}
          {more > 0 && <div style={{ display: "flex", fontSize: 32, color: soft, alignSelf: "center", textShadow: HALO }}>+{more} more</div>}
        </div>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 62 }}>
          <div style={{ display: "flex", fontFamily: "Script", fontSize: 48, lineHeight: 1.1, color: THEME["--pencil-red"], textShadow: HALO }}>Jamming</div>
          <div style={{ display: "flex", fontSize: 28, color: ink, textShadow: HALO }}>{card ? "someone sent you a jam" : ""}</div>
        </div>
        <div style={{ display: "flex", fontSize: titleSize, lineHeight: 1.05, marginTop: 4, textShadow: HALO }}>{title}</div>
        <div style={{ display: "flex", fontSize: 32, color: card ? soft : ink, marginTop: 8, textShadow: HALO }}>{card ? [card.homage, card.facts].filter(Boolean).join(" · ") : "Pick the band, hand them instruments, and let them make something up."}</div>
      </div>
    ),
    {
      ...CARD_SIZE,
      fonts,
      // the card is a function of the link alone, so caches may keep it
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800" },
    },
  );
}

/** Bare paper behind the title, as far across as the words go (`reach`) and gone before the band. */
function TitlePaper({ reach }: { reach: number }) {
  const { width, height } = CARD_SIZE;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
      <defs>
        <radialGradient id="paper" gradientUnits="userSpaceOnUse" cx={0} cy={0} r={1} gradientTransform={`translate(${Math.round(reach * 0.45)} 172) scale(${Math.round(reach * 0.95)} 176)`}>
          <stop offset="0" stopColor={THEME["--paper"]} stopOpacity={0.9} />
          <stop offset="0.5" stopColor={THEME["--paper"]} stopOpacity={0.74} />
          <stop offset="0.78" stopColor={THEME["--paper"]} stopOpacity={0.3} />
          <stop offset="1" stopColor={THEME["--paper"]} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="url(#paper)" />
    </svg>
  );
}

/**
 * The app's icon: Rusty the fox (the default band's leader) on the paper, for the browser tab,
 * a phone's home screen and an installed app. `inset` is the face's share of the square: an
 * Android maskable icon is cropped to a circle and keeps its middle 80%.
 */
export function appIcon(px: number, inset = 0.82): ImageResponse {
  const face = Math.round(px * inset);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: THEME["--paper"] }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> */}
        <img src={svgSrc(<AnimalPortrait animal="fox" size={face} />)} width={face} height={Math.round((face * 170) / 180)} alt="" />
      </div>
    ),
    { width: px, height: px },
  );
}
