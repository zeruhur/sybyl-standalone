import { describe, expect, it } from "vitest";
import { buildStory } from "./story";
import { renderStoryPdf, storyToPdfDefinition } from "./storyPdf";

const body = "# Tale\n### S1 *Dock*\nRain.\n@ Run d: 2d6=9 -> Hit\n=> He falls\n[N:Jo|hurt]\n---";

describe("storyToPdfDefinition", () => {
  it("starts with a title page and skips the repeated top heading", () => {
    const def = storyToPdfDefinition(buildStory(body, { title: "Tale", ruleset: "Ironsworn" }, "n", "notation"));
    expect(def.content.slice(0, 3)).toEqual([
      { text: "Tale", style: "title" },
      { text: "Ruleset: Ironsworn", style: "fact" },
      { text: "", pageBreak: "after" }
    ]);
    expect(JSON.stringify(def.content)).not.toContain('"style":"session"');
    expect(def.content.filter((c) => typeof c === "object" && (c as { style?: string }).style === "beat")).toHaveLength(3);
  });
});

describe("renderStoryPdf", () => {
  it("produces a real PDF", async () => {
    const bytes = await renderStoryPdf(buildStory(body, {}, "Tale", "story"));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  }, 30000);
});
