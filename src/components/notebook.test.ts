import { describe, expect, it } from "vitest";
import { pageToShow, type Page } from "./Notebook";

const all: Page[] = ["setup", "chart", "built", "talk", "takes"];
const at = { pages: all, wide: true, turned: null, thinking: null };

describe("the notebook's open page", () => {
  it("starts on the chart on a wide screen, and on the band's setup on a phone", () => {
    expect(pageToShow(at)).toBe("chart");
    expect(pageToShow({ ...at, wide: false })).toBe("setup");
  });

  it("stays where it was turned, but never on a page this screen or this take doesn't have", () => {
    const turned = (page: Page) => ({ page, run: null });
    expect(pageToShow({ ...at, turned: turned("built") })).toBe("built");
    // the window was widened with the setup open: it's beside the stage now
    expect(pageToShow({ ...at, turned: turned("setup") })).toBe("chart");
    // the last take was deleted with the list open
    expect(pageToShow({ ...at, pages: ["setup", "chart", "built"], turned: turned("takes") })).toBe("chart");
  });

  it("shows the band talking a take up, unless you turned the page meanwhile, then goes back", () => {
    const before = { page: "built" as Page, run: null };
    expect(pageToShow({ ...at, turned: before, thinking: "r1" })).toBe("talk");
    expect(pageToShow({ ...at, turned: before, thinking: null })).toBe("built");
    expect(pageToShow({ ...at, turned: { page: "chart", run: "r1" }, thinking: "r1" })).toBe("chart");
    // the next run is a new conversation
    expect(pageToShow({ ...at, turned: { page: "chart", run: "r1" }, thinking: "r2" })).toBe("talk");
  });
});
