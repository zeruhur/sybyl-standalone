import { describe, expect, it } from "vitest";
import { extractDashboard } from "./dashboard";

describe("extractDashboard", () => {
  it("keeps the latest state of each thread, defaulting to Open", () => {
    const dash = extractDashboard("[Thread:Find the heir]\n[Thread:Pay the debt|Open]\n[Thread:Find the heir|Closed]");
    expect(dash.threads).toEqual([
      { name: "Find the heir", state: "Closed" },
      { name: "Pay the debt", state: "Open" }
    ]);
  });

  it("parses clock and track progress, latest wins", () => {
    const dash = extractDashboard("[Clock:Alarm 2/6] then [Clock:Alarm 3 / 6]\n[Track:Escape 1/4]");
    expect(dash.clocks).toEqual([{ name: "Alarm", current: 3, total: 6 }]);
    expect(dash.tracks).toEqual([{ name: "Escape", current: 1, total: 4 }]);
  });

  it("skips progress tags without an N/M value", () => {
    expect(extractDashboard("[Clock:Alarm]\n[Track:Escape half]").clocks).toEqual([]);
  });

  it("scans the whole body but not the frontmatter", () => {
    const body = "---\nnotes: \"[Thread:Ghost]\"\n---\n" + "filler\n".repeat(500) + "[Thread:Deep]";
    expect(extractDashboard(body).threads).toEqual([{ name: "Deep", state: "Open" }]);
  });
});

describe("extractDashboard PCs", () => {
  it("lists numeric stats, top-level and inside categories, with accumulated values", () => {
    const dash = extractDashboard("[PC:Alex|HP 8|stat:Stress 2, Edge 1|wounded]\n[PC:Alex|HP-2|Stress+1]");
    expect(dash.pcs).toEqual([
      {
        name: "Alex",
        stats: [
          { label: "HP", value: 6 },
          { label: "Stress", value: 3 },
          { label: "Edge", value: 1 }
        ]
      }
    ]);
  });

  it("leaves out adjustments with no value set yet", () => {
    expect(extractDashboard("[PC:Kai|HP-2]").pcs).toEqual([{ name: "Kai", stats: [] }]);
  });
});
