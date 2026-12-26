import { DIALOGUE_LINE, isAsideMetaNote, LINE_START_BEAT, META_NOTE_REGEX, splitCompactBeats } from "./beats";
import { SCENE_LINE } from "./parser";
import { NoteFrontMatter } from "../types";

/** A log turned into a readable journal: the shared model behind reading mode, the Markdown story
 * export and the PDF export. Two modes:
 * - "notation": everything the player logged, with beat symbols and tags kept (and styled by the
 *   renderers);
 * - "story": only the narrative: prose, actions and consequences, with symbols, rolls, oracle
 *   questions, table results and state tags left out.
 * Both drop code fences, meta notes and asides (Lonelog v1.7 §4.5). */
export type StoryMode = "notation" | "story";

export type StoryBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "scene"; label: string; description: string }
  | { kind: "paragraph"; text: string }
  /** A player action (`@`) in story mode. */
  | { kind: "action"; text: string }
  /** A beat line in notation mode: `@`, `?`, `d:`, `->`, `=>`, `tbl:`, with any indented detail
   * lines (a `tbl:` block's axes). */
  | { kind: "beat"; symbol: string; text: string; detail: string[] }
  /** A line of state tags in notation mode. */
  | { kind: "tags"; text: string }
  | { kind: "rule" };

export interface StoryDocument {
  title: string;
  /** Campaign facts for the title page (`Ruleset: Ironsworn`). */
  facts: string[];
  blocks: StoryBlock[];
}

const HEADING = /^(#{1,6})\s+(.*?)\s*#*$/;
const SESSION_ANALOG = /^===\s*(.*?)\s*===$/;
const FENCE = /^(```|~~~)/;
const RULE = /^(-{3,}|\*{3,}|_{3,})$/;
// Expand Scene's prose block markers (Lonelog's `\---` ... `---\`).
const PROSE_MARK = /^(\\---|---\\)$/;
const TAG_SOURCE = /\[#?([A-Z][A-Za-z]*):([^\]\n]*)\]/g;
const TAGS_ONLY = /^(\s*\[#?[A-Z][A-Za-z]*:[^\]\n]*\]\s*)+$/;
const MULTI_LINE_TAG_START = /^\[#?[A-Z][A-Za-z]*:[^\]|\n]*$/;
const BEAT_SYMBOL = /^(->|=>|@|\?|d:|tbl:)\s*/;
/** Tag types that name a character or place, kept as plain names in story mode. */
const NAMED_TYPES = new Set(["N", "L", "PC"]);

/** Removes meta notes written inside a line, such as `(note: check this)`. */
function stripMetaNotes(text: string): string {
  return text.replace(META_NOTE_REGEX, "").replace(/\s{2,}/g, " ").trim();
}

/** Story mode: a character or place tag becomes its name, other tags disappear. */
export function tagsToNames(text: string): string {
  return text
    .replace(TAG_SOURCE, (_m, type: string, body: string) => {
      if (!NAMED_TYPES.has(type)) return "";
      return body.split("|")[0].replace(/\s*×\s*\d+$/, "").trim();
    })
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function titlePage(fm: NoteFrontMatter, fallbackTitle: string): Pick<StoryDocument, "title" | "facts"> {
  const title = fm.title?.trim() || fm.pc_name?.trim() || fallbackTitle;
  const facts = [
    ["Character", fm.pc_name && fm.pc_name.trim() !== title ? fm.pc_name : undefined],
    ["Player", fm.player],
    ["Ruleset", fm.ruleset],
    ["Genre", fm.genre],
    ["Started", fm.start_date],
    ["Last played", fm.last_update]
  ]
    .filter(([, value]) => typeof value === "string" && value.trim())
    .map(([label, value]) => `${label}: ${(value as string).trim()}`);
  return { title, facts };
}

/** Builds the journal from a note body (without frontmatter). */
export function buildStory(body: string, fm: NoteFrontMatter, fallbackTitle: string, mode: StoryMode): StoryDocument {
  const blocks: StoryBlock[] = [];
  let paragraph: string[] = [];
  let tagBlock: string[] | null = null;

  function flushParagraph() {
    if (paragraph.length === 0) return;
    const text = paragraph.join(" ");
    paragraph = [];
    const clean = mode === "story" ? tagsToNames(text) : text;
    if (clean) blocks.push({ kind: "paragraph", text: clean });
  }

  function pushBeat(raw: string) {
    const [, symbol] = BEAT_SYMBOL.exec(raw) ?? [];
    if (!symbol) return;
    const text = raw.slice(raw.indexOf(symbol) + symbol.length).trim();
    if (mode === "notation") {
      blocks.push({ kind: "beat", symbol, text, detail: [] });
      return;
    }
    const clean = tagsToNames(text);
    if (!clean) return;
    if (symbol === "@") blocks.push({ kind: "action", text: clean });
    else if (symbol === "=>") blocks.push({ kind: "paragraph", text: clean });
    // `?`, `->`, `d:` and `tbl:` are mechanics: their meaning reaches the story through `=>`.
  }

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();

    // A multi-line tag (§4.1.8) runs until its closing `]` line.
    if (tagBlock) {
      tagBlock.push(line);
      if (line === "]") {
        if (mode === "notation") blocks.push({ kind: "tags", text: tagBlock.join(" ").replace(/\s*\|\s*/g, " | ") });
        tagBlock = null;
      }
      continue;
    }

    if (line === "" || FENCE.test(line) || PROSE_MARK.test(line)) {
      flushParagraph();
      continue;
    }
    if (isAsideMetaNote(line)) continue;

    const scene = SCENE_LINE.exec(line);
    if (scene) {
      flushParagraph();
      blocks.push({ kind: "scene", label: `${scene[1] ?? ""}S${scene[2]}`, description: scene[3].trim() });
      continue;
    }
    const heading = HEADING.exec(line);
    const analog = SESSION_ANALOG.exec(line);
    if (heading || analog) {
      flushParagraph();
      blocks.push({ kind: "heading", level: heading ? heading[1].length : 2, text: stripMetaNotes(heading ? heading[2] : analog![1]) });
      continue;
    }
    if (RULE.test(line)) {
      flushParagraph();
      blocks.push({ kind: "rule" });
      continue;
    }
    if (MULTI_LINE_TAG_START.test(line)) {
      flushParagraph();
      tagBlock = [line];
      continue;
    }

    const text = stripMetaNotes(line);
    if (!text) continue;

    if (TAGS_ONLY.test(text)) {
      flushParagraph();
      if (mode === "notation") blocks.push({ kind: "tags", text });
      continue;
    }
    if (LINE_START_BEAT.test(text)) {
      flushParagraph();
      for (const beat of splitCompactBeats(text)) pushBeat(beat);
      continue;
    }
    // Each line of dialogue (§4.4) stands alone, as in a script: `Marta: "Go."` in story mode.
    const dialogue = DIALOGUE_LINE.exec(text);
    if (dialogue) {
      flushParagraph();
      const speaker = dialogue[2]?.trim() || (dialogue[1] === "PC" ? fm.pc_name?.trim() : "");
      paragraph.push(mode === "story" ? `${speaker ? `${speaker}: ` : ""}${dialogue[3]}` : text);
      flushParagraph();
      continue;
    }
    // An indented line right after a beat is its detail (a `tbl:` block's axes).
    const last = blocks[blocks.length - 1];
    if (paragraph.length === 0 && /^\s/.test(rawLine) && last?.kind === "beat") {
      last.detail.push(text);
      continue;
    }
    if (paragraph.length === 0 && /^\s/.test(rawLine) && mode === "story" && /->/.test(text)) {
      continue; // a table axis under a dropped tbl: line
    }
    paragraph.push(text.replace(/^>\s?/, ""));
  }
  flushParagraph();

  return { ...titlePage(fm, fallbackTitle), blocks };
}

/** Inline runs for renderers: `**bold**`, `*italic*`/`_italic_`, `` `code` `` and, in notation
 * mode, tags. */
export interface StoryRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  tag?: boolean;
}

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[#?[A-Z][A-Za-z]*:[^\]\n]*\])/g;

export function parseInline(text: string): StoryRun[] {
  const runs: StoryRun[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > at) runs.push({ text: text.slice(at, m.index) });
    const token = m[0];
    if (token.startsWith("**") || token.startsWith("__")) runs.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith("`")) runs.push({ text: token.slice(1, -1), code: true });
    else if (token.startsWith("[")) runs.push({ text: token, tag: true });
    else runs.push({ text: token.slice(1, -1), italic: true });
    at = m.index! + token.length;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}

/** How a beat symbol reads for someone who doesn't know Lonelog. */
export const BEAT_LABELS: Record<string, string> = {
  "@": "Action",
  "?": "Question",
  "d:": "Roll",
  "->": "Outcome",
  "=>": "Consequence",
  "tbl:": "Table"
};
