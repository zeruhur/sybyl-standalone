/** Story threads as the model's long-term memory. The context can't hold a whole campaign, so what
 * carries cause and effect across scenes is each open thread with the last things that happened to
 * it. A fact belongs to a thread when its line carries the thread's tag, normally the reference form
 * `[#Thread:Name]` (Lonelog v1.7 §4.1.6), which changes no state. So the log stays the only record.
 *
 * The model writes references itself. Opening or closing a thread is the player's call: the model
 * proposes it on a control line (`THREAD OPEN: name`), which never reaches the note, and the player
 * confirms it in ThreadProposals.tsx. */

import { isAsideMetaNote, LINE_START_BEAT, SCENE_LINE, splitCompactBeats } from "./beats";
import { applyTag, elementKey, scanTags, TagElement, threadState } from "./tags";
import { cleanTagText, newElementTag, threadStateTag } from "./tagActions";

export interface ThreadMemory {
  name: string;
  state: string;
  /** The latest log lines tied to the thread, oldest first, with their scene: `S4: => The seal…`. */
  facts: string[];
}

export interface ThreadProposal {
  action: "open" | "close";
  name: string;
}

export const FACTS_PER_THREAD = 2;
/** Keeps the context bounded when a campaign leaves many threads open. */
export const MAX_CONTEXT_THREADS = 12;
const MAX_FACT_LENGTH = 240;
const MAX_NAME_LENGTH = 80;

const FENCE = /^(```|~~~)/;
const TAG = /\[#?[A-Z][A-Za-z]*:[^\]\n]*\]/g;
const THREAD_TAG = /\s*\[#?Thread:([^\]|\n]*)[^\]\n]*\]/g;

function isOpen(state: string): boolean {
  return !/^(closed|abandoned)$/i.test(state.trim());
}

function toFact(line: string): string {
  const text = line.replace(THREAD_TAG, "").replace(/\s{2,}/g, " ").trim();
  return text.length > MAX_FACT_LENGTH ? `${text.slice(0, MAX_FACT_LENGTH - 1).trimEnd()}…` : text;
}

/** Every thread in the log with its state and latest facts, the most recently touched last. */
function replayThreads(body: string): ThreadMemory[] {
  const state = new Map<string, TagElement>();
  const facts = new Map<string, string[]>();
  let scene = "";
  // The last line that says something, for a tag written on a line of its own under it.
  let lastStatement = "";

  function addFact(key: string, text: string) {
    const fact = toFact(text);
    if (!fact) return;
    const list = facts.get(key) ?? [];
    const entry = scene ? `${scene}: ${fact}` : fact;
    if (list[list.length - 1] !== entry) list.push(entry);
    facts.set(key, list.slice(-FACTS_PER_THREAD));
  }

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    const header = SCENE_LINE.exec(line);
    if (header) {
      scene = `${header[1] ?? ""}S${header[2]}`;
      lastStatement = "";
    }
    if (line === "" || FENCE.test(line) || isAsideMetaNote(line)) continue;
    const tagsOnly = line.replace(TAG, "").trim() === "";
    const statements = tagsOnly || header || line.startsWith("#") ? [] : splitCompactBeats(line);

    for (const occ of scanTags(line)) {
      if (occ.type !== "Thread") continue;
      const isNew = !state.has(elementKey(occ.type, occ.head));
      const key = applyTag(state, occ);
      if (!key) continue;
      const element = state.get(key);
      if (element) {
        // Re-inserted, so the map runs from the least to the most recently touched.
        state.delete(key);
        state.set(key, element);
      }
      const own = statements.find((s) => s.toLowerCase().includes(`thread:${occ.head.toLowerCase()}`));
      if (own) addFact(key, own);
      // Only for the tag that opens the thread: a later lone tag is a state change, often logged
      // from the Dashboard, and the line above it may have nothing to do with it.
      else if (tagsOnly && isNew) addFact(key, lastStatement);
    }
    if (statements.length) {
      // On a compact line, what the line led to rather than the whole line.
      lastStatement = LINE_START_BEAT.test(line) ? statements[statements.length - 1] : line;
    }
  }

  return [...state].map(([key, el]) => ({ name: el.name, state: threadState(el), facts: facts.get(key) ?? [] }));
}

/** The open threads (anything not Closed or Abandoned), the most recently touched last. */
export function openThreads(body: string): ThreadMemory[] {
  return replayThreads(body).filter((t) => isOpen(t.state));
}

/** What a play request adds so its answer follows from the log and stays tied to the threads. */
export function threadInstructions(open: ThreadMemory[]): string {
  const lines = [
    "Continuity: the answer must follow from what is already established (the latest beats first, then characters, places, clocks and threads) and never contradict it."
  ];
  if (open.length) {
    lines.push(
      `Open thread names: ${open.map((t) => `"${t.name}"`).join(", ")}.`,
      "If a line you write changes or reveals something about one of these threads, end that line with [#Thread:Name], copying the name exactly. Leave lines unmarked when no thread is involved; never force a thread in."
    );
  }
  lines.push(
    "Only if your answer raises a new, lasting story question that no open thread covers, add one last line: THREAD OPEN: short name"
  );
  if (open.length) {
    lines.push("Only if your answer fully settles an open thread, add one last line: THREAD CLOSE: exact name");
  }
  lines.push("Most answers need neither of these last lines. Write no other tags.");
  return lines.join("\n");
}

const CONTROL_LINE = /^[\s>=*`_-]*THREAD[ _-]?(OPEN|CLOSE)\**\s*:\**\s*(.*)$/i;
/** The end of a streamed answer that may be growing into a control line. */
const PARTIAL_CONTROL_LINE = /(^|\n)[ \t]*(?:=>[ \t]*)?(?:T|TH|THR|THRE|THREA|THREAD[^\n]*)$/;

/** A line that is only a thread reference, whatever the model put around it. */
const LONE_REFERENCE = /^[\s>=*`_-]*(\[?)#?Thread:([^\]|\n]*)[^\]\n]*\]?[\s*`_.]*$/i;

function openThreadNamed(threads: ThreadMemory[], name: string): ThreadMemory | undefined {
  const wanted = name.replace(/^[\s"'“”«»]+|[\s"'“”«»*`_.]+$/g, "").toLowerCase();
  return threads.find((t) => t.name.toLowerCase() === name.trim().toLowerCase() || t.name.toLowerCase() === wanted);
}

/** Writes `#Thread:Name` without its brackets, as small models do, as a real reference. */
function bracketReferences(line: string, threads: ThreadMemory[]): string {
  // The longest name first, so "The Letter" can't claim a reference to "The Letter Thief".
  for (const { name } of [...threads].sort((a, b) => b.name.length - a.name.length)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    line = line.replace(new RegExp(`(?<!\\[)#Thread:\\s*${escaped}(?![\\p{L}\\p{N}])`, "giu"), () => `[#Thread:${name}]`);
  }
  return line;
}

function controlName(raw: string): string {
  const tag = /\[#?Thread:([^\]|]*)/i.exec(raw);
  return cleanTagText(tag ? tag[1] : raw.replace(/^[\s"'“”«»*`[]+|[\s"'“”«»*`\]]+$/g, ""));
}

/** Takes the control lines out of a model's answer, and makes sure its thread tags can only refer
 * to threads that are open: a tag for any other name is dropped, and a full tag, which would change
 * the state, becomes a reference. `streaming` also hides a control line still being written. */
export function readThreadOutput(
  text: string,
  threads: ThreadMemory[],
  body: string,
  streaming = false
): { text: string; proposals: ThreadProposal[] } {
  const proposals: ThreadProposal[] = [];
  const kept: string[] = [];
  const source = streaming ? text.replace(PARTIAL_CONTROL_LINE, "$1") : text;

  for (const line of source.split(/\r?\n/)) {
    const control = CONTROL_LINE.exec(line);
    if (!control) {
      const lone = LONE_REFERENCE.exec(line);
      // "Thread: …" with neither bracket nor # may be prose, so it only counts with one of them.
      if (lone && /[[#]/.test(line)) {
        // A reference on a line of its own belongs to the statement above it; alone it says nothing.
        const match = openThreadNamed(threads, lone[2]);
        let last = kept.length - 1;
        while (last >= 0 && kept[last].trim() === "") last--;
        const reference = match && `[#Thread:${match.name}]`;
        if (reference && last >= 0 && !kept[last].includes(reference)) kept[last] = `${kept[last].trimEnd()} ${reference}`;
        continue;
      }
      kept.push(
        bracketReferences(line, threads).replace(THREAD_TAG, (_tag, rawName: string) => {
          const match = openThreadNamed(threads, rawName);
          return match ? ` [#Thread:${match.name}]` : "";
        })
      );
      continue;
    }
    const action = control[1].toLowerCase() as ThreadProposal["action"];
    const name = controlName(control[2]);
    if (!name || name.length > MAX_NAME_LENGTH || /^(none|n\/a)$/i.test(name)) continue;
    // At most one of each: a small model that lists five new threads would bury the player.
    if (proposals.some((p) => p.action === action)) continue;
    const proposal = { action, name };
    if (proposalTag(proposal, body)) proposals.push(proposal);
  }
  return { text: kept.join("\n").trim(), proposals };
}

/** The tag that carries out a proposal on the log as it is now. Undefined when it no longer
 * applies: a thread to open that already exists, or one to close that isn't open. */
export function proposalTag(proposal: ThreadProposal, body: string): string | undefined {
  const existing = replayThreads(body).find((t) => t.name.toLowerCase() === proposal.name.toLowerCase());
  if (proposal.action === "open") return existing ? undefined : newElementTag("Thread", proposal.name);
  return existing && isOpen(existing.state) ? threadStateTag(existing.name, existing.state, "Closed") : undefined;
}
