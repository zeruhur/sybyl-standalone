import { describe, expect, it } from "vitest";
import { namesElement, parseLonelogContext, serializeContext } from "./parser";

describe("parseLonelogContext", () => {
  it("recognizes a scene header with a description", () => {
    const ctx = parseLonelogContext("### S1 *The docks at night*\n@ Sneak past the guard");
    expect(ctx.lastSceneId).toBe("S1");
    expect(ctx.lastSceneDesc).toBe("The docks at night");
  });

  it("recognizes a scene header with an empty description", () => {
    // Start Scene with a blank description emits `### S2 **`; dropping the asterisks broke this.
    const ctx = parseLonelogContext("### S1 *Docks*\n\n### S2 **");
    expect(ctx.lastSceneId).toBe("S2");
    expect(ctx.lastSceneDesc).toBe("");
  });

  it("does not treat a header without the asterisk pair as a scene", () => {
    const ctx = parseLonelogContext("### S1 *Docks*\n### S2");
    expect(ctx.lastSceneId).toBe("S1");
  });

  it("keeps the thread prefix and accepts headers without a heading marker", () => {
    expect(parseLonelogContext("T2-S3 *Rooftops*").lastSceneId).toBe("T2-S3");
    expect(parseLonelogContext("S4.1 *Cellar*").lastSceneId).toBe("S4.1");
  });

  it("accumulates tags for each name (Lonelog v1.7 §4.1)", () => {
    const body = [
      "@ Talk to [N:Jonah|wary] at [L:Pier 9|foggy]",
      "-> He scowls. [N:Jonah|wary>hostile]",
      "[Clock:Alarm 2/6]",
      "[Clock:Alarm 3/6]",
      "[Track:Escape 1/4]",
      "[Thread:Find the heir|Open]",
      "[PC:Mara|HP 5]",
      "[PC:Mara|HP 3]"
    ].join("\n");
    const ctx = parseLonelogContext(body);
    expect(ctx.activeNPCs).toEqual(["Jonah|hostile"]);
    expect(ctx.activeLocations).toEqual(["Pier 9|foggy"]);
    expect(ctx.activeClocks).toEqual(["Alarm 3/6"]);
    expect(ctx.activeTracks).toEqual(["Escape 1/4"]);
    expect(ctx.openThreads).toEqual([{ name: "Find the heir", state: "Open", facts: ["-> He scowls. [N:Jonah|wary>hostile]"] }]);
    expect(ctx.pcState).toEqual(["Mara|HP 3"]);
  });

  it("ignores frontmatter", () => {
    const ctx = parseLonelogContext("---\npcs: \"[PC:Ghost|old]\"\n---\n@ Act");
    expect(ctx.pcState).toEqual([]);
    expect(ctx.recentBeats).toEqual(["@ Act"]);
  });

  it("collects beats and prose, skipping headers and tag-only lines, capped at 30", () => {
    const ctx = parseLonelogContext("# Campaign\n### S1 *Docks*\n[N:Jonah]\n@ Act\n? Locked?\n-> No\nThe rain picks up.");
    expect(ctx.recentBeats).toEqual(["@ Act", "? Locked?", "-> No", "The rain picks up."]);

    const many = Array.from({ length: 35 }, (_, i) => `@ beat ${i}`).join("\n");
    const capped = parseLonelogContext(many).recentBeats;
    expect(capped).toHaveLength(30);
    expect(capped[0]).toBe("@ beat 5");
  });

  it("takes beats from the last depthLines lines only", () => {
    const body = ["@ Old", ...Array.from({ length: 20 }, () => "filler"), "@ New"].join("\n");
    expect(parseLonelogContext(body, 10).recentBeats).not.toContain("@ Old");
    expect(parseLonelogContext(body, 30).recentBeats).toContain("@ Old");
  });

  it("keeps the current scene, the PCs and open threads from before the window", () => {
    const body = ["### S1 *Pier*", "=> She hides a letter. [Thread:The Letter|Open]", "[Thread:Storm|Open]", "[Thread:Storm|Open>Closed]", "[PC:Mara|HP 5]", ...Array.from({ length: 80 }, () => "filler")].join("\n");
    const text = serializeContext(parseLonelogContext(body, 10));
    expect(text).toContain("Current scene: S1 *Pier*");
    expect(text).toContain("PC: [PC:Mara|HP 5]");
    expect(text).toContain("  [Thread:The Letter|Open]\n    S1: => She hides a letter.");
    expect(text).not.toContain("Storm");
  });

  it("doesn't spend beats on code fences and prose marks", () => {
    expect(parseLonelogContext("```\n@ Act\n```\n\\---\nRain.\n---\\").recentBeats).toEqual(["@ Act", "Rain."]);
  });

  it("handles CRLF line endings", () => {
    const ctx = parseLonelogContext("### S1 *Docks*\r\n@ Act\r\n");
    expect(ctx.lastSceneId).toBe("S1");
    expect(ctx.recentBeats).toEqual(["@ Act"]);
  });
});

describe("serializeContext", () => {
  it("renders only the sections that have content", () => {
    const ctx = parseLonelogContext("### S1 *Docks*\n@ Meet [N:Jonah|wary]");
    expect(serializeContext(ctx)).toBe(
      ["Current scene: S1 *Docks*", "NPCs: [N:Jonah|wary]", "Recent beats:", "  @ Meet [N:Jonah|wary]"].join("\n")
    );
  });

  it("is empty for an empty note", () => {
    expect(serializeContext(parseLonelogContext(""))).toBe("");
  });
});

describe("tbl: lines (Lonelog v1.7)", () => {
  it("count as beats", () => {
    expect(parseLonelogContext("tbl: Loot -> A broken sword").recentBeats).toEqual(["tbl: Loot -> A broken sword"]);
  });
});

describe("storyline point of view (Lonelog v1.7 §5.3.3)", () => {
  const log = ["T1-S1 *Lighthouse tower, dusk* @(Alex)", "T2-S1 *City archives* @(Jordan)", "@ Search the shelves", "T1-S2 *Back to the lighthouse*", "@ Climb"].join("\n");

  it("finds the current storyline's POV, declared on its first scene line", () => {
    expect(parseLonelogContext(log).pov).toBe("Alex");
    expect(parseLonelogContext(`${log}\nT2-S2 *Archives, later*`).pov).toBe("Jordan");
  });

  it("tells the model who a bare @ means", () => {
    expect(serializeContext(parseLonelogContext(log))).toContain('Point of view in this storyline: Alex (a bare "@" action is Alex\'s)');
  });

  it("has no POV outside storylines or without a declaration", () => {
    expect(parseLonelogContext("S1 *Docks*\n@ Act").pov).toBe("");
    expect(parseLonelogContext("T3-S1 *Nowhere*").pov).toBe("");
  });
});

describe("elements named in the player's text", () => {
  const body = ["[N:Jonah Reed|wary]", "[N:Jonah Reed|wary>hostile]", "[N:Mara Voss|ally]", "[L:The Old Mill|burned]", "[Clock:Alarm 2/6]", ...Array.from({ length: 80 }, () => "filler")].join("\n");

  it("reach the model with their current state, however old", () => {
    expect(parseLonelogContext(body, 10).activeNPCs).toEqual([]);
    const ctx = parseLonelogContext(body, 10, "Go back to Jonah at the old mill before the alarm");
    expect(ctx.activeNPCs).toEqual(["Jonah Reed|hostile"]);
    expect(ctx.activeLocations).toEqual(["The Old Mill|burned"]);
    expect(ctx.activeClocks).toEqual(["Alarm 2/6"]);
  });

  it("match whole words only, and no common words", () => {
    expect(namesElement("Annabel waits", "N", "Anna")).toBe(false);
    expect(namesElement("The door opens", "L", "The Old Mill")).toBe(false);
    expect(namesElement("Read the reed", "N", "Jonah Reed")).toBe(false);
    expect(namesElement("Torno da Niccolò.", "N", "Niccolò")).toBe(true);
    expect(namesElement("Ask C++ (old)", "N", "C++ (old)")).toBe(true);
  });
});
