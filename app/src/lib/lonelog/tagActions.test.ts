import { describe, expect, it } from "vitest";
import { extractDashboard } from "./dashboard";
import { cleanTagText, counterStepTag, newElementTag, pcStatTag, threadStateTag } from "./tagActions";

describe("tag actions", () => {
  it("builds the v1.7 change forms", () => {
    expect(counterStepTag("Clock", "Alarm", 1)).toBe("[Clock:Alarm+1]");
    expect(counterStepTag("Timer", "Dawn", -1)).toBe("[Timer:Dawn-1]");
    expect(threadStateTag("Escape", "Open", "Closed")).toBe("[Thread:Escape|Open>Closed]");
    expect(pcStatTag("Alex", "HP", -1)).toBe("[PC:Alex|HP-1]");
  });

  it("builds new elements and rejects bad input", () => {
    expect(newElementTag("Clock", "  Alarm ", 6)).toBe("[Clock:Alarm 0/6]");
    expect(newElementTag("Track", "Escape", 8)).toBe("[Track:Escape 0/8]");
    expect(newElementTag("Timer", "Dawn", 3)).toBe("[Timer:Dawn 3]");
    expect(newElementTag("Thread", "Find | the ]heir")).toBe("[Thread:Find the heir|Open]");
    expect(newElementTag("Clock", "Alarm", 0)).toBeUndefined();
    expect(newElementTag("Clock", "Alarm")).toBeUndefined();
    expect(newElementTag("Thread", "  ")).toBeUndefined();
    expect(cleanTagText("a\nb|c]")).toBe("a b c");
  });

  it("round-trips through the tag replay", () => {
    const log = [
      newElementTag("Clock", "Act 2 Alarm", 6),
      counterStepTag("Clock", "Act 2 Alarm", 1),
      counterStepTag("Clock", "Act 2 Alarm", 1),
      newElementTag("Timer", "Dawn", 3),
      counterStepTag("Timer", "Dawn", -1),
      newElementTag("Thread", "Escape"),
      threadStateTag("Escape", "Open", "Closed"),
      "[PC:Alex|stat:HP 8, Stress 0]",
      pcStatTag("Alex", "HP", -1),
      pcStatTag("Alex", "Stress", 1)
    ].join("\n");
    const dash = extractDashboard(log);
    expect(dash.clocks).toEqual([{ name: "Act 2 Alarm", current: 2, total: 6 }]);
    expect(dash.timers).toEqual([{ name: "Dawn", current: 2 }]);
    expect(dash.threads).toEqual([{ name: "Escape", state: "Closed" }]);
    expect(dash.pcs[0].stats).toEqual([
      { label: "HP", value: 7 },
      { label: "Stress", value: 1 }
    ]);
  });
});
