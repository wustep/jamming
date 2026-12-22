import { describe, expect, it } from "vitest";
import { ANIMAL_LIST, INSTRUMENTS } from "@/music/instruments";
import type { InstrumentId } from "@/music/types";
import { playerSvg } from "./still";

const instruments = Object.keys(INSTRUMENTS) as InstrumentId[];

describe("a player as a picture", () => {
  it("draws anyone on anything, arms and all, with nothing left for a page to fill in", () => {
    instruments.forEach((instrument, i) => {
      const svg = playerSvg(ANIMAL_LIST[i % ANIMAL_LIST.length], instrument);
      expect(svg.length, instrument).toBeGreaterThan(20_000);
      expect(svg, instrument).not.toMatch(/NaN|undefined|Infinity|var\(/);
      // both arms have been given somewhere to go, and both paws are on something
      expect(svg.match(/<path stroke="[^"]+" stroke-width="[\d.]+" d="M/g)?.length ?? 0, instrument).toBeGreaterThanOrEqual(8);
      expect(svg, instrument).not.toMatch(/translate\((100|140) 205\)/);
    });
  });

  it("is the same picture every time: a card is cached by its link", () => {
    expect(playerSvg("fox", "trumpet")).toBe(playerSvg("fox", "trumpet"));
  });

  it("shades the floor in the stage's own colour", () => {
    expect(playerSvg("cat", "sax", { shade: "#123456" })).toContain("#123456");
  });
});
