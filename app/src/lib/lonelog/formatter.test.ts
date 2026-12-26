import { describe, expect, it } from "vitest";
import { formatAdventureSeed, formatOptions } from "./formatter";
import { parseLonelogContext } from "./parser";
import { nextSummaryChunk } from "./storySummary";
import { openThreads } from "./threads";

describe("formatAdventureSeed", () => {
  it("writes a Lonelog v1.7 tbl: result block, not gen:", () => {
    const out = formatAdventureSeed("- Premise: A town floods.\n- Hook: d6=4 -> A bell rings\nloose line", {
      wrapInCodeBlock: false
    });
    expect(out).toBe("tbl: Adventure Seed\n  Premise: -> A town floods.\n  Hook: d6=4 -> A bell rings\n  -> loose line");
  });
});

describe("formatOptions", () => {
  const options = formatOptions("=> 1. Follow the clerk (quietly)\n\n- **Ask** [N:Jonah|wary] about [Thread:The Letter|Closed]\n2) Wait", { wrapInCodeBlock: false });

  it("writes each option as a meta note, with nothing that breaks the note or changes state", () => {
    expect(options).toBe("(option: 1. Follow the clerk [quietly])\n(option: **Ask** Jonah about The Letter)\n(option: 2. Wait)");
  });

  it("keeps options out of what the AI reads later", () => {
    const log = `### S1 *Pier*\n=> She hides a letter.\n${options}\n[Thread:The Letter|Open]\n### S2 *Hall*`;
    expect(parseLonelogContext(log).recentBeats).toEqual(["=> She hides a letter."]);
    expect(openThreads(log)[0].facts).toEqual(["S1: => She hides a letter."]);
    expect(nextSummaryChunk(log)?.text).not.toContain("option");
  });
});
