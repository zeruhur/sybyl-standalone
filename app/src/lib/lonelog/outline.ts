import { SCENE_LINE } from "./parser";

export interface OutlineEntry {
  kind: "session" | "scene";
  /** `Session 3`, `S12`, `T2-S1`. */
  label: string;
  /** A scene's `*description*`; empty for sessions. */
  description: string;
  /** 1-based line number in the note body (the text the editor holds). */
  line: number;
}

// Digital format: `## Session 3` (any heading level). Analog format: `=== Session 3 ===`.
const SESSION_HEADING = /^#{1,6}\s+(Session\b.*?)\s*#*$/i;
const SESSION_ANALOG = /^===\s*(Session\b.*?)\s*===$/i;

/** The note's sessions and scenes in order, for the scene index (Lonelog v1.7 §2: sessions are
 * level-2 headings, scenes `S#` lines with a `*description*`). */
export function extractOutline(body: string): OutlineEntry[] {
  const outline: OutlineEntry[] = [];
  body.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const scene = SCENE_LINE.exec(line);
    if (scene) {
      outline.push({ kind: "scene", label: `${scene[1] ?? ""}S${scene[2]}`, description: scene[3].trim(), line: i + 1 });
      return;
    }
    const session = SESSION_HEADING.exec(line) ?? SESSION_ANALOG.exec(line);
    if (session) outline.push({ kind: "session", label: session[1], description: "", line: i + 1 });
  });
  return outline;
}

/** The scene the given line belongs to: the last scene header at or before it. */
export function sceneAtLine(outline: OutlineEntry[], line: number): OutlineEntry | undefined {
  let current: OutlineEntry | undefined;
  for (const entry of outline) {
    if (entry.line > line) break;
    if (entry.kind === "scene") current = entry;
    // A new session starts outside any scene until its first scene header.
    else current = undefined;
  }
  return current;
}
