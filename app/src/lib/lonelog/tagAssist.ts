import { accumulateTags, applyTag, scanTags, TagElement, threadState } from "./tags";

/** Editor help for Lonelog tags that doesn't depend on CodeMirror: what a hovered tag refers to,
 * and which names to suggest while one is being typed. The CM6 wiring is in lonelogAssist.ts. */

export interface HoveredTag {
  /** Offsets of the tag (`[` to `]`) within the line. */
  from: number;
  to: number;
  /** The element's current state, replayed from the whole log; undefined if it has none yet. */
  element: TagElement | undefined;
}

/** The single-line tag covering `offset` in `lineText`, with the current state of the element it
 * names. `docText` is the whole log, replayed with Lonelog v1.7's accumulation rules. */
export function tagAt(lineText: string, offset: number, docText: string): HoveredTag | undefined {
  const occ = scanTags(lineText).find((o) => !o.isBlock && o.index <= offset && offset < o.index + lineLength(lineText, o.index));
  if (!occ) return undefined;
  // Resolves the name the way the replay does (counters stripped, legacy forms mapped).
  const key = applyTag(new Map(), occ);
  if (!key) return undefined;
  return { from: occ.index, to: occ.index + lineLength(lineText, occ.index), element: accumulateTags(docText).get(key) };
}

/** Length of the single-line tag starting at `start` (up to and including its `]`). */
function lineLength(lineText: string, start: number): number {
  const end = lineText.indexOf("]", start);
  return end < 0 ? lineText.length - start : end - start + 1;
}

/** The tag's current state as display rows: a headline plus one row per value. */
export function describeElement(el: TagElement): { title: string; rows: string[] } {
  const title = `${el.type}: ${el.name}`;
  const rows: string[] = [];
  if (el.type === "Thread") {
    rows.push(threadState(el));
    return { title, rows };
  }
  if (el.counter?.current !== undefined) {
    rows.push(el.counter.total !== undefined ? `${el.counter.current}/${el.counter.total}` : `${el.counter.current}`);
  }
  for (const entry of el.entries.values()) {
    switch (entry.kind) {
      case "plain":
        rows.push(entry.text);
        break;
      case "number":
        if (entry.value !== undefined) rows.push(`${entry.label} ${entry.value}`);
        break;
      case "count":
        if (entry.value !== undefined) rows.push(`×${entry.value}`);
        break;
      case "category":
        rows.push(`${entry.name}: ${entry.items.length ? entry.items.join(", ") : "none"}`);
        break;
    }
  }
  return { title, rows };
}

/** An unfinished tag name right before the cursor: `[N:Jo`, `[#Thread:`. */
const TAG_NAME_BEFORE = /\[#?([A-Z][A-Za-z]*):([^\]|\n]*)$/;

export interface TagNameCompletion {
  /** Offset in `textBefore` where the name being typed starts. */
  from: number;
  /** Names of existing elements of that type, in order of first appearance. */
  names: string[];
}

/** Names to suggest when the text before the cursor ends inside a tag's name segment. Only elements
 * of the tag's type are offered, and not the exact name already typed. */
export function tagNameCompletions(textBefore: string, docText: string): TagNameCompletion | undefined {
  const m = TAG_NAME_BEFORE.exec(textBefore);
  if (!m) return undefined;
  const [, rawType, typed] = m;
  // Legacy `[E:Name X/Y]` counters are replayed as clocks, so suggest both for E.
  const types = rawType === "E" ? new Set(["E", "Clock"]) : new Set([rawType]);
  const names: string[] = [];
  for (const el of accumulateTags(docText).values()) {
    if (types.has(el.type) && el.name !== typed.trim()) names.push(el.name);
  }
  return { from: textBefore.length - typed.length, names };
}
