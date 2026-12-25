import { expect, it } from "vitest";
import { GUIDE, MIX, readSettings } from "./settings";
import { desk } from "./voices";

it("brings settings back, and shrugs off anything it can't use", () => {
  const saved = { volume: 0.3, guide: { energy: 0.1, mood: 1, pace: 0, lead: "bear" }, mix: { space: 0, tone: 0.2, drums: 1 } };
  expect(readSettings(JSON.stringify(saved))).toEqual(saved);
  const fresh = { volume: 0.8, guide: GUIDE, mix: MIX };
  for (const raw of [null, "", "{", "3", "[]", '{"volume":0}', '{"volume":"loud","guide":{"energy":7,"lead":"owl"},"mix":null}']) {
    expect(readSettings(raw), String(raw)).toEqual(fresh);
  }
  expect(readSettings('{"mix":{"drums":0}}')).toEqual({ ...fresh, mix: { ...MIX, drums: 0 } });
});

it("leaves the original mix alone in the middle, and only ever turns things up to the right", () => {
  expect(desk(MIX)).toEqual({ wet: 1, dry: 1, shelf: 0, kit: 1 });
  expect(desk({ space: 0, tone: 0, drums: 0 })).toMatchObject({ wet: 0, dry: 1, kit: 0 });
  let last = desk({ space: 0, tone: 0, drums: 0 });
  for (let x = 0.01; x <= 1; x += 0.01) {
    const next = desk({ space: x, tone: x, drums: x });
    for (const key of ["wet", "shelf", "kit"] as const) expect(next[key]).toBeGreaterThan(last[key]);
    last = next;
  }
});
