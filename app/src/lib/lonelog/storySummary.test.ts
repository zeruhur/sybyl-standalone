import { describe, expect, it } from "vitest";
import { buildSummaryPrompt, nextSummaryChunk } from "./storySummary";

const log = [
  "# Lighthouse",
  "Setup line",
  "### S1 *Shore*",
  "@ Walk",
  "### S2 *Door*",
  "@ Knock",
  "## Session 2",
  "### S3 *Stairs*",
  "@ Climb"
].join("\n");

describe("nextSummaryChunk", () => {
  it("starts from the top, setup included, and stops before the current scene", () => {
    expect(nextSummaryChunk(log)).toEqual({
      text: "# Lighthouse\nSetup line\n### S1 *Shore*\n@ Walk\n### S2 *Door*\n@ Knock\n## Session 2",
      fromLabel: "S1",
      throughLabel: "S2",
      startsFresh: true
    });
  });

  it("continues after the scene the summary ends at", () => {
    expect(nextSummaryChunk(log, "S1")).toMatchObject({ text: "### S2 *Door*\n@ Knock\n## Session 2", fromLabel: "S2", startsFresh: false });
  });

  it("has nothing to add when only the current scene is new", () => {
    expect(nextSummaryChunk(log, "S2")).toBeUndefined();
    expect(nextSummaryChunk("### S1 *Only*\n@ x")).toBeUndefined();
  });

  it("starts fresh if the scene it ended at is gone", () => {
    expect(nextSummaryChunk(log, "S9")?.startsFresh).toBe(true);
  });
});

describe("buildSummaryPrompt", () => {
  it("merges with the previous summary unless starting fresh", () => {
    const chunk = nextSummaryChunk(log, "S1")!;
    expect(buildSummaryPrompt(chunk, "Mara reached the shore.")).toContain("Previous summary:\nMara reached the shore.");
    expect(buildSummaryPrompt(chunk, "Mara reached the shore.")).toContain("New scene S2");
    const fresh = nextSummaryChunk(log)!;
    expect(buildSummaryPrompt(fresh, "stale")).toContain("There is no previous summary yet.");
  });
});
