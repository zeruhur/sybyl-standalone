/** Builds the Lonelog v1.7 tags the Dashboard writes to the log. Each tag changes one element's
 * state under tags.ts's accumulation rules, so the log stays the only record of state. */

export type CounterType = "Clock" | "Track" | "Timer";

/** Strips what would break a tag: `]` ends it, `|` separates values, a newline makes it multi-line.
 * Collapses whitespace. */
export function cleanTagText(text: string): string {
  return text.replace(/[\]|[\r\n]/g, " ").replace(/\s+/g, " ").trim();
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

/** `[Clock:Alarm+1]`, `[Timer:Dawn-1]` (Lonelog v1.7 §4.2.3). */
export function counterStepTag(type: CounterType, name: string, delta: number): string {
  return `[${type}:${name}${signed(delta)}]`;
}

/** `[Thread:Escape the City|Open>Closed]`: a thread holds one state, replaced by the new one. */
export function threadStateTag(name: string, from: string, to: string): string {
  return `[Thread:${name}|${from}>${to}]`;
}

/** `[PC:Alex|HP-1]`: adjusts a stat, top-level or inside a category such as `stat:`. */
export function pcStatTag(pcName: string, label: string, delta: number): string {
  return `[PC:${pcName}|${label}${signed(delta)}]`;
}

/** A new element: `[Clock:Alarm 0/6]`, `[Track:Escape 0/8]`, `[Timer:Dawn 3]`, `[Thread:Name|Open]`.
 * Returns undefined if the name is empty or a clock/track has no positive size. */
export function newElementTag(type: CounterType | "Thread", rawName: string, size?: number): string | undefined {
  const name = cleanTagText(rawName);
  if (!name) return undefined;
  if (type === "Thread") return `[Thread:${name}|Open]`;
  if (size === undefined || !Number.isInteger(size) || size < 0) return undefined;
  if (type === "Timer") return `[Timer:${name} ${size}]`;
  if (size < 1) return undefined;
  return `[${type}:${name} 0/${size}]`;
}
