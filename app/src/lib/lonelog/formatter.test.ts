import { describe, expect, it } from "vitest";
import { formatAdventureSeed, formatAskOracle, formatDeclareAction, formatInterpretOracle, formatOptions, formatSpeak } from "./formatter";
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

it("writes one => per consequence, whatever symbol the model used", () => {
  const opts = { wrapInCodeBlock: false };
  const answer = "=> A clerk nods.\n-> Marta steps closer.\n\n=> -> Rain.\nBells -> silence.";
  const lines = "=> A clerk nods.\n=> Marta steps closer.\n=> Rain.\n=> Bells -> silence.";
  expect(formatDeclareAction("Knock", "", answer, opts)).toBe(`@ Knock\n${lines}`);
  expect(formatAskOracle("Here?", "Yes", answer, opts)).toBe(`? Here?\n-> Yes\n${lines}`);
  expect(formatInterpretOracle(answer, opts)).toBe(lines);
});

describe("dialogue", () => {
  const opts = { wrapInCodeBlock: false, pcName: "Wren Hale" };

  it("keeps speech as dialogue lines, however the model marked the speaker", () => {
    const answer = [
      '=> N (Marta): "Not here." [#Thread:The Letter]',
      '[N:Marta|afraid]: "Go." =>',
      '**Marta:** «Go.»',
      'N:Marta: (whispers) “Go.”',
      'N: "Who is it?"',
      '=> Jonah Reed: "Traitor!"',
      '=> The letter says: "Come alone."',
      "She closes the door."
    ].join("\n");
    expect(formatDeclareAction("Ask Marta", "", answer, opts)).toBe(
      [
        "@ Ask Marta",
        'N (Marta): "Not here." [#Thread:The Letter]',
        'N (Marta): "Go."',
        "N (Marta): «Go.»",
        'N (Marta): (whispers) “Go.”',
        'N: "Who is it?"',
        'N (Jonah Reed): "Traitor!"',
        '=> The letter says: "Come alone."',
        "=> She closes the door."
      ].join("\n")
    );
  });

  it("drops lines that speak for the PC", () => {
    const answer = 'PC: "Please."\nWren: "Please."\nN (Wren Hale): "Please."\nN (Marta): "No."';
    expect(formatSpeak('PC: "Open up."', "2d6=5 -> Fail", answer, opts)).toBe('PC: "Open up."\nd: 2d6=5 -> Fail\nN (Marta): "No."');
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
