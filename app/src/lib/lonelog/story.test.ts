import { describe, expect, it } from "vitest";
import { buildStory, parseInline, tagsToNames } from "./story";
import { storyToMarkdown } from "./storyMarkdown";

const body = [
  "# The Lighthouse",
  "",
  "## Session 1",
  "### S1 *Shore at dusk*",
  "",
  "Mara walks the wet sand toward the [L:Lighthouse].",
  "The tide is coming in.",
  "",
  "```",
  "@ Sneak past [N:Jonah|guard] d: 2d6=8 -> Fail => Jonah turns",
  "? Is the door locked?",
  "-> Yes, but...",
  "=> It's locked, but the hinges are rusted",
  "tbl: Weather",
  "  Sky: d6=2 -> Overcast",
  "[Clock:Alarm 1/6]",
  "(note: check the rules for climbing)",
  "```",
  "",
  "\\---",
  "Rain starts. (note: aside)",
  "---\\"
].join("\n");

describe("buildStory", () => {
  it("gives each line of dialogue its own paragraph", () => {
    const log = '@ Knock\nN (Marta): "Who is it?" [#Thread:The Letter]\nPC: "Wren."\nN: "Go away."\n=> The light goes out.';
    const texts = (mode: "story" | "notation") => buildStory(log, { pc_name: "Wren" }, "n", mode).blocks.map((b) => ("text" in b ? b.text : ""));
    expect(texts("story")).toEqual(["Knock", 'Marta: "Who is it?"', 'Wren: "Wren."', '"Go away."', "The light goes out."]);
    expect(texts("notation")[2]).toBe('PC: "Wren."');
  });

  it("keeps notation as beats and tags in notation mode, dropping fences and meta notes", () => {
    const doc = buildStory(body, { title: "The Lighthouse", ruleset: "Ironsworn" }, "note", "notation");
    expect(doc.title).toBe("The Lighthouse");
    expect(doc.facts).toEqual(["Ruleset: Ironsworn"]);
    expect(doc.blocks).toEqual([
      { kind: "heading", level: 1, text: "The Lighthouse" },
      { kind: "heading", level: 2, text: "Session 1" },
      { kind: "scene", label: "S1", description: "Shore at dusk" },
      { kind: "paragraph", text: "Mara walks the wet sand toward the [L:Lighthouse]. The tide is coming in." },
      { kind: "beat", symbol: "@", text: "Sneak past [N:Jonah|guard]", detail: [] },
      { kind: "beat", symbol: "d:", text: "2d6=8 -> Fail", detail: [] },
      { kind: "beat", symbol: "=>", text: "Jonah turns", detail: [] },
      { kind: "beat", symbol: "?", text: "Is the door locked?", detail: [] },
      { kind: "beat", symbol: "->", text: "Yes, but...", detail: [] },
      { kind: "beat", symbol: "=>", text: "It's locked, but the hinges are rusted", detail: [] },
      { kind: "beat", symbol: "tbl:", text: "Weather", detail: ["Sky: d6=2 -> Overcast"] },
      { kind: "tags", text: "[Clock:Alarm 1/6]" },
      { kind: "paragraph", text: "Rain starts." }
    ]);
  });

  it("keeps only the narrative in story mode", () => {
    const doc = buildStory(body, {}, "lighthouse", "story");
    expect(doc.title).toBe("lighthouse");
    expect(doc.blocks).toEqual([
      { kind: "heading", level: 1, text: "The Lighthouse" },
      { kind: "heading", level: 2, text: "Session 1" },
      { kind: "scene", label: "S1", description: "Shore at dusk" },
      { kind: "paragraph", text: "Mara walks the wet sand toward the Lighthouse. The tide is coming in." },
      { kind: "action", text: "Sneak past Jonah" },
      { kind: "paragraph", text: "Jonah turns" },
      { kind: "paragraph", text: "It's locked, but the hinges are rusted" },
      { kind: "paragraph", text: "Rain starts." }
    ]);
  });

  it("drops a multi-line tag in story mode and keeps it on one line in notation mode", () => {
    const tag = "[PC:Mara\n  | HP 8\n  | gear: rope\n]\nAfter.";
    expect(buildStory(tag, {}, "n", "story").blocks).toEqual([{ kind: "paragraph", text: "After." }]);
    expect(buildStory(tag, {}, "n", "notation").blocks[0]).toEqual({ kind: "tags", text: "[PC:Mara | HP 8 | gear: rope ]" });
  });
});

describe("tagsToNames", () => {
  it("keeps names of characters and places, drops other tags", () => {
    expect(tagsToNames("Meet [N:Jonah|hostile] at [L:Docks] [Clock:Alarm+1].")).toBe("Meet Jonah at Docks.");
    expect(tagsToNames("[#N:Bandits×6] attack")).toBe("Bandits attack");
  });
});

describe("parseInline", () => {
  it("splits bold, italic, code and tags", () => {
    expect(parseInline("A **bold** and *soft* `x` [N:Jo] end")).toEqual([
      { text: "A " },
      { text: "bold", bold: true },
      { text: " and " },
      { text: "soft", italic: true },
      { text: " " },
      { text: "x", code: true },
      { text: " " },
      { text: "[N:Jo]", tag: true },
      { text: " end" }
    ]);
  });
});

describe("storyToMarkdown", () => {
  it("writes a title page, skips the repeated top heading, and fences notation lines", () => {
    const md = storyToMarkdown(buildStory(body, { title: "The Lighthouse", ruleset: "Ironsworn" }, "n", "notation"));
    expect(md.startsWith("# The Lighthouse\n\n*Ruleset: Ironsworn*\n\n## Session 1\n\n### S1 · Shore at dusk\n\n")).toBe(true);
    expect(md).toContain("```\n@ Sneak past [N:Jonah|guard]\nd: 2d6=8 -> Fail\n");
    expect(md).toContain("tbl: Weather\n  Sky: d6=2 -> Overcast\n[Clock:Alarm 1/6]\n```\n\nRain starts.");
  });

  it("renders actions in italics in story mode", () => {
    expect(storyToMarkdown(buildStory(body, {}, "n", "story"))).toContain("*Sneak past Jonah*\n\nJonah turns");
  });
});
