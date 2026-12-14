import { describe, expect, it } from "vitest";
import { extractOutline, sceneAtLine } from "./outline";
import { describeElement, tagAt, tagNameCompletions } from "./tagAssist";

describe("extractOutline", () => {
  it("lists sessions and scenes in order, in both formats", () => {
    const body = [
      "# Campaign",
      "## Session 1",
      "### S1 *Library after hours*",
      "@ Search the shelves",
      "S2 *Alley*",
      "=== Session 2 ===",
      "### T2-S1 *City archives* @(Jordan)",
      "### S3 **"
    ].join("\n");
    expect(extractOutline(body)).toEqual([
      { kind: "session", label: "Session 1", description: "", line: 2 },
      { kind: "scene", label: "S1", description: "Library after hours", line: 3 },
      { kind: "scene", label: "S2", description: "Alley", line: 5 },
      { kind: "session", label: "Session 2", description: "", line: 6 },
      { kind: "scene", label: "T2-S1", description: "City archives", line: 7 },
      { kind: "scene", label: "S3", description: "", line: 8 }
    ]);
  });

  it("finds the scene a line belongs to", () => {
    const outline = extractOutline("## Session 1\nintro\n### S1 *A*\nx\n### S2 *B*\ny\n## Session 2\nz");
    expect(sceneAtLine(outline, 2)).toBeUndefined();
    expect(sceneAtLine(outline, 4)?.label).toBe("S1");
    expect(sceneAtLine(outline, 6)?.label).toBe("S2");
    expect(sceneAtLine(outline, 8)).toBeUndefined();
  });
});

describe("tagAt", () => {
  const doc = "[N:Jonah|friendly]\n=> He turns [N:Jonah|friendly>hostile|-friendly] [Clock:Alarm 2/6]\n[Clock:Alarm+1]";

  it("returns the hovered tag's current state from the whole log", () => {
    const line = "=> He turns [N:Jonah|friendly>hostile|-friendly] [Clock:Alarm 2/6]";
    const jonah = tagAt(line, 14, doc)!;
    expect(line.slice(jonah.from, jonah.to)).toBe("[N:Jonah|friendly>hostile|-friendly]");
    expect(describeElement(jonah.element!)).toEqual({ title: "N: Jonah", rows: ["hostile"] });
    const alarm = tagAt(line, line.indexOf("Alarm"), doc)!;
    expect(describeElement(alarm.element!)).toEqual({ title: "Clock: Alarm", rows: ["3/6"] });
  });

  it("is undefined outside a tag", () => {
    expect(tagAt("=> He turns [N:Jonah]", 3, doc)).toBeUndefined();
  });
});

describe("tagNameCompletions", () => {
  const doc = "[N:Jonah|friendly] [N:Mira] [L:Docks] [E:Storm 1/4] [Clock:Alarm 0/6]";

  it("offers names of the same type, from the start of the typed name", () => {
    expect(tagNameCompletions("=> meet [N:Jo", doc)).toEqual({ from: 11, names: ["Jonah", "Mira"] });
    expect(tagNameCompletions("[#L:", doc)?.names).toEqual(["Docks"]);
    expect(tagNameCompletions("[E:", doc)?.names).toEqual(["Storm", "Alarm"]);
  });

  it("is undefined outside a tag's name", () => {
    expect(tagNameCompletions("[N:Jonah|frie", doc)).toBeUndefined();
    expect(tagNameCompletions("plain text", doc)).toBeUndefined();
  });
});
