import { isOptionNote } from "./beats";
import { extractOutline } from "./outline";

/** The part of a log the next "story so far" update has to add. */
export interface SummaryChunk {
  /** The log text of the scenes to add, as written. */
  text: string;
  /** First and last scene in `text` (`S3`, `S7`). */
  fromLabel: string;
  throughLabel: string;
  /** True when the update starts from the top of the log, so any previous summary is replaced
   * rather than extended (there was none, or the scene it ended at is gone). */
  startsFresh: boolean;
}

/** The closed scenes not yet in the summary: everything after the scene `through` names, up to
 * (not including) the last scene in the log, which is still being played. Undefined when there's
 * nothing new to add. `closedScene` is a scene the player is closing: if it's the last one, it counts
 * as finished too. */
export function nextSummaryChunk(body: string, through?: string, closedScene?: string): SummaryChunk | undefined {
  const scenes = extractOutline(body).filter((e) => e.kind === "scene");
  const last = scenes.length - 1;
  // Index of the first scene left out.
  const current = last >= 0 && scenes[last].label === closedScene ? scenes.length : last;
  if (current < 1) return undefined;

  let start = 0;
  let startsFresh = true;
  if (through) {
    // The last occurrence, in case a label was reused.
    const i = scenes.map((s) => s.label).lastIndexOf(through);
    if (i >= 0) {
      start = i + 1;
      startsFresh = false;
    }
  }
  if (start >= current) return undefined;

  const lines = body.split(/\r?\n/);
  // A fresh summary also takes in what comes before the first scene (campaign header, setup).
  const fromLine = startsFresh ? 1 : scenes[start].line;
  const text = lines.slice(fromLine - 1, current < scenes.length ? scenes[current].line - 1 : undefined).filter((line) => !isOptionNote(line)).join("\n").trim();
  return { text, fromLabel: scenes[start].label, throughLabel: scenes[current - 1].label, startsFresh };
}

/** The request for an updated summary: the previous one (unless starting fresh) merged with the
 * new scenes. */
export function buildSummaryPrompt(chunk: SummaryChunk, previous: string | undefined): string {
  const range = chunk.fromLabel === chunk.throughLabel ? `scene ${chunk.fromLabel}` : `scenes ${chunk.fromLabel}-${chunk.throughLabel}`;
  const prior = !chunk.startsFresh && previous?.trim() ? previous.trim() : "";
  return `Update the "story so far" summary of this solo campaign.

${prior ? `Previous summary:\n${prior}` : "There is no previous summary yet."}

New ${range}, as logged in Lonelog notation (@ action, ? question, d: roll, -> outcome, => consequence, N (Name)/PC: "speech", [Type:Name|...] tags):
${chunk.text}

Write the updated summary: ${prior ? "the previous summary and the new scenes merged into one text" : "a summary of these scenes"}.
Third person, past tense, neutral. Keep the names, places, discoveries, open questions and consequences that still matter; drop moment-to-moment detail and dice results.
At most 400 words. Plain prose, no headings, no Lonelog notation, no commentary.`;
}
