import { applyTag, formatElement, scanTags, TagElement } from "./tags";
import { isAsideMetaNote, LINE_START_BEAT, SCENE_LINE, splitCompactBeats } from "./beats";
import { MAX_CONTEXT_THREADS, openThreads, ThreadMemory } from "./threads";

export interface LonelogContext {
  lastSceneId: string;
  lastSceneDesc: string;
  /** The current storyline's point-of-view character, who a bare `@` means (v1.7 §5.3.3). */
  pov: string;
  activeNPCs: string[];
  activeLocations: string[];
  /** Every open thread in the log, however old, with its latest facts. */
  openThreads: ThreadMemory[];
  activeClocks: string[];
  activeTracks: string[];
  activeTimers: string[];
  /** Every other tag mentioned, add-on types and events included: `[Deck:Main|×50|out:Qs]`. */
  otherTags: string[];
  pcState: string[];
  recentBeats: string[];
}

/** Elements that get their own line in the model's context, by tag type. */
const CONTEXT_TYPES = {
  N: "activeNPCs",
  L: "activeLocations",
  Clock: "activeClocks",
  Track: "activeTracks",
  Timer: "activeTimers",
  PC: "pcState"
} as const;

export { SCENE_LINE };

/** The most beats sent with a request. */
const MAX_RECENT_BEATS = 30;

/** Words of a name too common to stand for it ("The Guild", "La Volpe"). */
const NAME_STOPWORDS = new Set(["the", "and", "von", "van", "der", "die", "das", "del", "della", "delle", "dei", "degli", "gli", "les", "des", "las", "los", "una", "uno"]);

function hasWord(text: string, word: string, flags: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, `u${flags}`).test(text);
}

/** Whether the player's text names an element: its whole name in any case or, for a character or a
 * place, one capitalized word of it written the same way ("Oswin" for "Oswin Hale"). */
export function namesElement(text: string, type: string, name: string): boolean {
  if (hasWord(text, name, "i")) return true;
  if (type !== "N" && type !== "L") return false;
  return name
    .split(/[^\p{L}\p{N}]+/u)
    .some((word) => word.length >= 3 && /^\p{Lu}/u.test(word) && !NAME_STOPWORDS.has(word.toLowerCase()) && hasWord(text, word, ""));
}

/** Builds the Lonelog context sent with each request. Beats come from the last `depthLines` lines.
 * Tags accumulate (Lonelog v1.7 §4.1), so each element's state is replayed from the whole log, but
 * only elements mentioned in those last lines, or named in `playerText` (what the player just
 * wrote), are included. What the model must never lose is
 * included wherever it was logged: the current scene, the PCs and the open threads (threads.ts). */
export function parseLonelogContext(noteBody: string, depthLines = 60, playerText = ""): LonelogContext {
  const bodyWithoutFM = noteBody.replace(/^---[\s\S]*?---\r?\n/, "");
  const lines = bodyWithoutFM.split(/\r?\n/);
  const window = lines.slice(-depthLines);
  const ctx: LonelogContext = {
    lastSceneId: "",
    lastSceneDesc: "",
    pov: "",
    activeNPCs: [],
    activeLocations: [],
    openThreads: openThreads(bodyWithoutFM).slice(-MAX_CONTEXT_THREADS),
    activeClocks: [],
    activeTracks: [],
    activeTimers: [],
    otherTags: [],
    pcState: [],
    recentBeats: []
  };

  const sceneRe = SCENE_LINE;
  const beatRe = LINE_START_BEAT;
  // Tag-only lines, the continuation and closing lines of a multi-line tag (§4.1.8), code fences and
  // prose block marks.
  const skipRe = /^(#|```|~~~|\\?---|>\s*\[|\[#?[A-Z][A-Za-z]*:|\|)|^\]$/;

  for (const rawLine of lines) {
    const sceneMatch = rawLine.trim().match(sceneRe);
    if (sceneMatch) {
      ctx.lastSceneId = `${sceneMatch[1] ?? ""}S${sceneMatch[2]}`;
      ctx.lastSceneDesc = sceneMatch[3].trim();
    }
  }

  for (const rawLine of window) {
    const line = rawLine.trim();
    if (beatRe.test(line)) {
      ctx.recentBeats.push(...splitCompactBeats(line));
    } else if (line.length > 0 && !skipRe.test(line) && !sceneRe.test(line) && !isAsideMetaNote(line)) {
      ctx.recentBeats.push(line);
    }
  }

  // A storyline declares its POV once, at the end of its first scene line (`T2-S1 *City* @(Jordan)`),
  // which may be long before the window, so the whole log is searched.
  const storyline = /^(T\d+)-/.exec(ctx.lastSceneId)?.[1];
  if (storyline) {
    for (const rawLine of lines) {
      const m = /^(?:#+\s+)?(T\d+)-S\d+[\w.]*\s*\*[^*]*\*\s*@\(([^)]+)\)/.exec(rawLine.trim());
      if (m && m[1] === storyline) ctx.pov = m[2].trim();
    }
  }

  let windowStart = 0;
  for (let i = 0; i < lines.length - window.length; i++) {
    windowStart = bodyWithoutFM.indexOf("\n", windowStart) + 1;
  }
  const state = new Map<string, TagElement>();
  const mentioned = new Set<string>();
  for (const occ of scanTags(bodyWithoutFM)) {
    const key = applyTag(state, occ);
    if (key && (occ.type === "PC" || occ.index >= windowStart)) mentioned.add(key);
  }
  if (playerText) {
    for (const [key, el] of state) if (namesElement(playerText, el.type, el.name)) mentioned.add(key);
  }
  for (const key of mentioned) {
    const el = state.get(key);
    if (!el || el.type === "Thread") continue;
    if (el.type in CONTEXT_TYPES) ctx[CONTEXT_TYPES[el.type as keyof typeof CONTEXT_TYPES]].push(formatElement(el));
    else ctx.otherTags.push(`[${el.type}:${formatElement(el)}]`);
  }

  ctx.recentBeats = ctx.recentBeats.slice(-MAX_RECENT_BEATS);
  return ctx;
}

export function serializeContext(ctx: LonelogContext): string {
  const lines: string[] = [];
  if (ctx.lastSceneId) lines.push(`Current scene: ${ctx.lastSceneId} *${ctx.lastSceneDesc}*`);
  if (ctx.pov) lines.push(`Point of view in this storyline: ${ctx.pov} (a bare "@" action is ${ctx.pov}'s)`);
  if (ctx.pcState.length) lines.push(`PC: ${ctx.pcState.map((state) => `[PC:${state}]`).join(" ")}`);
  if (ctx.activeNPCs.length) lines.push(`NPCs: ${ctx.activeNPCs.map((state) => `[N:${state}]`).join(" ")}`);
  if (ctx.activeLocations.length) {
    lines.push(`Locations: ${ctx.activeLocations.map((state) => `[L:${state}]`).join(" ")}`);
  }
  if (ctx.openThreads.length) {
    lines.push("Open threads, with the latest facts known about each:");
    for (const thread of ctx.openThreads) {
      lines.push(`  [Thread:${thread.name}|${thread.state}]`);
      thread.facts.forEach((fact) => lines.push(`    ${fact}`));
    }
  }
  if (ctx.activeClocks.length) {
    lines.push(`Clocks: ${ctx.activeClocks.map((state) => `[Clock:${state}]`).join(" ")}`);
  }
  if (ctx.activeTracks.length) {
    lines.push(`Tracks: ${ctx.activeTracks.map((state) => `[Track:${state}]`).join(" ")}`);
  }
  if (ctx.activeTimers.length) {
    lines.push(`Timers: ${ctx.activeTimers.map((state) => `[Timer:${state}]`).join(" ")}`);
  }
  if (ctx.otherTags.length) lines.push(`Other tags: ${ctx.otherTags.join(" ")}`);
  if (ctx.recentBeats.length) {
    lines.push("Recent beats:");
    ctx.recentBeats.forEach((beat) => lines.push(`  ${beat}`));
  }
  return lines.join("\n");
}
