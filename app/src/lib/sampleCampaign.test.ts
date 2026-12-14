import { describe, expect, it } from "vitest";
import { SAMPLE_CAMPAIGN_BODY } from "./sampleCampaign";
import { extractDashboard } from "./lonelog/dashboard";
import { extractOutline } from "./lonelog/outline";
import { buildStory } from "./lonelog/story";

describe("sample campaign", () => {
  it("gives the Dashboard something in every section", () => {
    const d = extractDashboard(SAMPLE_CAMPAIGN_BODY);
    expect(d.pcs[0].stats).toEqual([{ label: "HP", value: 5 }, { label: "Supply", value: 2 }]);
    expect(d.threads.map((t) => [t.name, t.state])).toEqual([
      ["Why did the lantern go out?", "Closed"],
      ["Who cut the wick?", "Open"]
    ]);
    expect(d.clocks.map((c) => [c.name, c.current, c.total])).toEqual([["Storm Front", 2, 6]]);
    expect(d.tracks.map((c) => [c.name, c.current, c.total])).toEqual([["Find Oswin", 2, 6]]);
    expect(d.timers.map((t) => [t.name, t.current])).toEqual([["Daylight", 2]]);
  });

  it("has two sessions and three scenes", () => {
    const outline = extractOutline(SAMPLE_CAMPAIGN_BODY);
    expect(outline.map((e) => e.label)).toEqual(["Session 1", "S1", "S2", "Session 2", "S3"]);
  });

  it("reads as a story without the notes or notation", () => {
    const text = JSON.stringify(buildStory(SAMPLE_CAMPAIGN_BODY, {}, "s", "story").blocks);
    expect(text).not.toContain("note:");
    expect(text).not.toContain("d100");
    expect(text).toContain("Someone put the light out on purpose.");
  });
});
