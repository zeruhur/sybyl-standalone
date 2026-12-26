import { describe, expect, it } from "vitest";
import { SAMPLE_CAMPAIGN_BODY } from "../sampleCampaign";
import { openThreads, proposalTag, readThreadOutput, threadInstructions } from "./threads";

const LOG = [
  "### S1 *Pier*",
  "```",
  "=> She hides a letter. [Thread:The Letter|Open]",
  "```",
  "### S4 *Guildhall*",
  "@ Compare seals d: 2d6=9 -> Success => The seal is the Guild's. [#Thread:the letter]",
  "[Thread:Old Debt|Open]",
  "[Thread:Old Debt|Open>Closed]"
].join("\n");

describe("openThreads", () => {
  it("ties facts to their thread through references, with the scene", () => {
    expect(openThreads(LOG)).toEqual([
      { name: "The Letter", state: "Open", facts: ["S1: => She hides a letter.", "S4: => The seal is the Guild's."] }
    ]);
  });

  it("keeps only the latest facts, and orders threads by last touch", () => {
    const log = ["=> a [Thread:A|Open]", "=> b [Thread:B|Open]", "=> a2 [#Thread:A]", "=> a3 [#Thread:A]"].join("\n");
    expect(openThreads(log)).toEqual([
      { name: "B", state: "Open", facts: ["=> b"] },
      { name: "A", state: "Open", facts: ["=> a2", "=> a3"] }
    ]);
  });

  it("gives a thread opened on its own line the statement above, but not a later state change", () => {
    const log = "=> The wick was cut.\n[N:Oswin|missing]\n[Thread:Who?|Open]\n=> Rain.\n[Thread:Who?|Open>Urgent]";
    expect(openThreads(log)).toEqual([{ name: "Who?", state: "Urgent", facts: ["=> The wick was cut."] }]);
  });

  it("leaves out abandoned threads, and reads the sample campaign", () => {
    expect(openThreads("[Thread:A|Abandoned]")).toEqual([]);
    expect(openThreads(SAMPLE_CAMPAIGN_BODY)).toEqual([
      { name: "Who cut the wick?", state: "Open", facts: ["S2: => Nobody ran out of oil. Someone put the light out on purpose."] }
    ]);
  });
});

describe("readThreadOutput", () => {
  const threads = openThreads(LOG);
  const read = (text: string, streaming = false) => readThreadOutput(text, threads, LOG, streaming);

  it("keeps references to open threads and drops tags for any other", () => {
    expect(read("=> A clerk pales. [#Thread:the letter]\n=> Bells. [#Thread:Invented]").text).toBe(
      "=> A clerk pales. [#Thread:The Letter]\n=> Bells."
    );
  });

  it("moves a reference on its own line to the statement above, brackets or not", () => {
    for (const ref of ["#Thread:The Letter", "=> [#Thread:the letter]", "[Thread:The Letter|Open]", '#Thread: "The Letter".']) {
      expect(read(`=> A clerk pales.\n\n${ref}`).text).toBe("=> A clerk pales. [#Thread:The Letter]");
    }
    expect(read("=> A clerk pales. [#Thread:The Letter]\n#Thread:The Letter").text).toBe("=> A clerk pales. [#Thread:The Letter]");
    expect(read("=> Bells.\n#Thread:Invented").text).toBe("=> Bells.");
    expect(read("#Thread:The Letter\n=> Bells.").text).toBe("=> Bells.");
  });

  it("adds missing brackets to a reference inside a line, and leaves prose alone", () => {
    expect(read("=> A clerk pales #Thread:the letter").text).toBe("=> A clerk pales [#Thread:The Letter]");
    expect(read("Rain.\nThread: the red one snaps.").text).toBe("Rain.\nThread: the red one snaps.");
  });

  it("never lets the model change a thread's state in the text", () => {
    expect(read("=> Solved. [Thread:The Letter|Open>Closed]").text).toBe("=> Solved. [#Thread:The Letter]");
  });

  it("turns control lines into proposals", () => {
    expect(read('=> The clerk flees.\n=> THREAD OPEN: "Where did the clerk go?"\n**THREAD CLOSE:** [Thread:The Letter|Closed]')).toEqual({
      text: "=> The clerk flees.",
      proposals: [
        { action: "open", name: "Where did the clerk go?" },
        { action: "close", name: "The Letter" }
      ]
    });
  });

  it("ignores proposals that make no sense, and more than one of each", () => {
    expect(read("THREAD OPEN: none\nTHREAD OPEN: Old Debt\nTHREAD CLOSE: Old Debt\nTHREAD CLOSE: Unknown").proposals).toEqual([]);
    expect(read("THREAD OPEN: One\nTHREAD OPEN: Two").proposals).toEqual([{ action: "open", name: "One" }]);
  });

  it("hides a control line while it's still streaming in, but not in a finished answer", () => {
    expect(read("=> Rain.\nTHREAD OP", true).text).toBe("=> Rain.");
    expect(read("=> Rain.\n=> THR", true).text).toBe("=> Rain.");
    expect(read("=> Rain.\nThe thread frays.", true).text).toBe("=> Rain.\nThe thread frays.");
    expect(read("=> Rain.\nT").text).toBe("=> Rain.\nT");
  });
});

describe("proposalTag", () => {
  it("builds the tag from the log as it is now", () => {
    expect(proposalTag({ action: "open", name: "New" }, LOG)).toBe("[Thread:New|Open]");
    expect(proposalTag({ action: "close", name: "the letter" }, LOG)).toBe("[Thread:The Letter|Open>Closed]");
    expect(proposalTag({ action: "close", name: "Old Debt" }, LOG)).toBeUndefined();
  });
});

it("mentions marking and closing only when a thread is open", () => {
  expect(threadInstructions([])).not.toContain("[#Thread:");
  expect(threadInstructions([])).not.toContain("THREAD CLOSE");
  expect(threadInstructions(openThreads(LOG))).toContain('"The Letter"');
});
