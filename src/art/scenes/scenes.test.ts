import { createElement as h } from "react";
import { describe, expect, it } from "vitest";
import { STYLES } from "@/music/styles";
import type { StyleId } from "@/music/types";
import { svgString } from "../svgString";
import { SHADE, STILL, SceneStill, pulse, roomFor, sceneFor, type Tick } from "./index";
import { washCss } from "./light";

const styles = Object.keys(STYLES) as StyleId[];
// a wide stage with one, four and six players, and a phone with two and three to a row
const rooms = [roomFor(1000, 412, 345, 220, 1), roomFor(1000, 412, 345, 220, 4), roomFor(1000, 340, 272, 154, 6), roomFor(366, 540, 262, 133, 2), roomFor(366, 430, 210, 92, 3)];
const at = (beat: number, energy: number): Tick => ({ beat, perBar: 4, playing: true, sec: beat * 0.55 + 1000, energy });

describe("the stages", () => {
  it("draws every style's stage at every size, without a hole in it", () => {
    for (const style of styles)
      for (const room of rooms) {
        const svg = svgString(h(SceneStill, { style, room }));
        expect(svg.length, style).toBeGreaterThan(5000);
        expect(svg, style).not.toMatch(/NaN|undefined|Infinity/);
      }
  });

  it("moves its parts only within sight, at any moment of a take", () => {
    for (const style of styles)
      for (const room of rooms) {
        const scene = sceneFor(style, room);
        expect(new Set(scene.parts.map((p) => p.id)).size, style).toBe(scene.parts.length);
        for (const p of scene.parts)
          for (const t of [STILL, at(0, 0.2), at(0.5, 0.5), at(13.37, 0.7), at(255.9, 1)]) {
            const { op = 1, x = 0, y = 0, rot = 0, scale = 1 } = p.pose(t);
            for (const v of [op, x, y, rot, scale]) expect(Number.isFinite(v), `${style} ${p.id}`).toBe(true);
            expect(op, `${style} ${p.id}`).toBeGreaterThanOrEqual(0);
            expect(op, `${style} ${p.id}`).toBeLessThanOrEqual(1.2);
            expect(Math.abs(x), `${style} ${p.id}`).toBeLessThan(room.w / 4);
            expect(Math.abs(rot), `${style} ${p.id}`).toBeLessThan(10);
          }
      }
  });

  it("looks the same every time a moment comes round", () => {
    for (const style of styles) {
      const [a, b] = [sceneFor(style, rooms[1]), sceneFor(style, rooms[1])];
      expect(a.parts.map((p) => p.pose(at(7.25, 0.6)))).toEqual(b.parts.map((p) => p.pose(at(7.25, 0.6))));
    }
  });

  it("lights every stage, and gives its players a shadow of its own", () => {
    for (const style of styles) {
      expect(SHADE[style], style).toMatch(/^#[0-9a-f]{6}$/);
      for (const room of rooms) {
        const { sky, floor, lights } = sceneFor(style, room);
        expect(lights.length, style).toBeGreaterThan(0);
        // light painted on the page and light drawn on a card are the same light
        const css = washCss({ sky, floor, lights }, room.ground, room.h);
        expect(css, style).not.toMatch(/NaN|undefined|Infinity/);
        expect(css.match(/radial-gradient/g)?.length, style).toBe(lights.length);
        for (const l of lights) {
          expect(l.op, style).toBeGreaterThan(0);
          expect(l.op, style).toBeLessThanOrEqual(1);
          expect(Math.min(l.rx, l.ry), style).toBeGreaterThan(0);
        }
      }
    }
  });

  it("keeps what hangs on a phone's wall under the line of text", () => {
    const phone = rooms[4]; // three to a row: the lowest ceiling there is
    expect(sceneFor("baroque", phone).parts.some((p) => p.id === "chandelier")).toBe(false);
    expect(sceneFor("baroque", rooms[1]).parts.some((p) => p.id === "chandelier")).toBe(true);
    // the neon note stands 69 tall on its foot
    const neon = sceneFor("swing", phone).parts.find((p) => p.id === "neon");
    if (neon) expect(neon.y - 69 * phone.u).toBeGreaterThan(64);
  });

  it("raises the sun over the field as the band builds", () => {
    const dawn = sceneFor("postrock", rooms[1]).parts.find((p) => p.id === "dawn")!;
    expect(dawn.pose(at(8, 0.3)).op!).toBeLessThan(0.2);
    expect(dawn.pose(at(8, 0.9)).op!).toBeGreaterThan(0.9);
  });

  it("keeps the confetti for the loud choruses", () => {
    const paper = sceneFor("pop", rooms[1]).parts.filter((p) => p.id.startsWith("confetti"));
    expect(paper.length).toBeGreaterThan(0);
    for (const p of paper) {
      expect(p.pose(STILL).op).toBe(0);
      expect(p.pose(at(8, 0.6)).op).toBe(0);
      expect(p.pose(at(8, 0.95)).op!).toBeGreaterThan(0.5);
    }
  });
});

describe("the room behind the band", () => {
  it("finds the gaps between the players, carried on to the edges", () => {
    // four across: three gaps between them and one at each end
    expect(roomFor(1000, 412, 345, 220, 4).gaps).toEqual([44, 272, 500, 728, 956]);
    // three across: nobody stands in a gap
    for (const x of roomFor(1000, 412, 345, 220, 3).gaps) for (const player of [272, 500, 728]) expect(Math.abs(x - player)).toBeGreaterThan(100);
  });
});

describe("pulse", () => {
  it("hits on its beat and dies away before the next", () => {
    expect(pulse(at(4, 0.5), 4)).toBe(1);
    expect(pulse(at(5, 0.5), 2, 1)).toBe(1);
    expect(pulse(at(5.9, 0.5), 2, 0)).toBeLessThan(0.1);
    expect(pulse(STILL, 4)).toBe(0);
  });
});
